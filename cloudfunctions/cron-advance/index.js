// 定时推进所有 active 活动：locked → gathering → disputing → finished，必要时结算
// 与 cloudfunctions/activity-detail/index.js 的 advance/settleActivity 逻辑保持一致，
// 修改业务规则时记得同步两边
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const LOCK_BEFORE_OPEN = 10 * 60 * 1000
const CHECKIN_BEFORE   = 3 * 60 * 1000
const CHECKIN_AFTER    = 15 * 60 * 1000
const DISPUTE_RAISE    = 30 * 60 * 1000

const ACTIVE = ['recruiting', 'locked', 'gathering', 'disputing']

// 订阅消息模板 ID。在「微信公众平台 → 订阅消息」配好模板后填这里。
// 留空 → 跳过发送，保留所有状态推进逻辑不受影响。
// 与 miniprogram/utils/subscribe.js NOTIFY_TEMPLATES 对应。
const NOTIFY_TEMPLATES = {
  activityReminder: '',
  disputeStart: ''
}

const notifyParticipants = async (activity, templateKey, dataBuilder) => {
  const templateId = NOTIFY_TEMPLATES[templateKey]
  if (!templateId) return
  for (const p of activity.participants) {
    try {
      await cloud.openapi.subscribeMessage.send({
        touser: p.openid,
        templateId,
        page: `pages/activity/activity?id=${activity._id}`,
        data: dataBuilder(activity, p)
      })
    } catch (e) {
      console.warn('[notify]', templateKey, p.openid, e.errMsg || e)
    }
  }
}

const endorseThreshold = (totalParticipants, accusedCount) =>
  Math.floor((totalParticipants - accusedCount) / 2) + 1

const advance = async (activity) => {
  const now = Date.now()
  let { status, scheduledTime, gatherStartAt, disputeEndAt, participants } = activity
  const patch = {}

  if (status === 'recruiting' && now >= scheduledTime - LOCK_BEFORE_OPEN) {
    status = 'locked'
    patch.status = status
  }

  if (status === 'locked' && now >= scheduledTime - CHECKIN_BEFORE) {
    status = 'gathering'
    gatherStartAt = scheduledTime - CHECKIN_BEFORE
    patch.status = status
    patch.gatherStartAt = gatherStartAt
    // 进入集合期 → 提醒所有参与者
    await notifyParticipants(activity, 'activityReminder', (a) => ({
      thing1: { value: a.title.slice(0, 20) },
      time2:  { value: new Date(a.scheduledTime).toLocaleString('zh-CN') }
    }))
  }

  if (status === 'gathering' && now >= scheduledTime + CHECKIN_AFTER) {
    status = 'disputing'
    disputeEndAt = scheduledTime + CHECKIN_AFTER + DISPUTE_RAISE
    patch.status = status
    patch.disputeEndAt = disputeEndAt
    await notifyParticipants(activity, 'disputeStart', (a) => ({
      thing1: { value: a.title.slice(0, 20) },
      thing2: { value: '判定期开始，请确认出席情况' }
    }))
  }

  if (status === 'disputing' && now >= disputeEndAt) {
    const settled = await settleActivity(activity._id, participants)
    Object.assign(patch, settled)
    status = 'finished'
  }

  if (Object.keys(patch).length > 0) {
    await db.collection('activities').doc(activity._id).update({ data: patch })
  }
  return { id: activity._id, fromStatus: activity.status, toStatus: status }
}

const settleActivity = async (activityId, participants) => {
  const disputesRes = await db.collection('disputes').where({
    activityId,
    status: 'pending'
  }).get()
  const disputes = disputesRes.data
  const total = participants.length
  const pigeonSet = new Set()

  for (const d of disputes) {
    const threshold = endorseThreshold(total, (d.targetOpenids || []).length)
    const endorseCount = (d.endorsements || []).length
    const confirmed = endorseCount >= threshold
    await db.collection('disputes').doc(d._id).update({
      data: { status: confirmed ? 'confirmed' : 'rejected' }
    })
    if (confirmed) {
      (d.targetOpenids || []).forEach(o => pigeonSet.add(o))
    }
  }

  const newParticipants = participants.map(p => ({
    ...p,
    verdict: pigeonSet.has(p.openid) ? 'pigeon' : 'attended'
  }))

  const victims = newParticipants.filter(p => p.verdict === 'attended').map(p => p.openid)
  const now = Date.now()
  for (const pigeonOpenid of pigeonSet) {
    await db.collection('pigeon_records').add({
      data: { activityId, pigeonOpenid, victimOpenids: victims, confirmedAt: now }
    })
  }
  return { status: 'finished', participants: newParticipants }
}

exports.main = async () => {
  const now = Date.now()
  // 只取已经到达某个推进窗口的活动
  const candidates = await db.collection('activities').where({
    status: _.in(ACTIVE),
    scheduledTime: _.lt(now + LOCK_BEFORE_OPEN)
  }).limit(100).get()

  const results = []
  for (const a of candidates.data) {
    try {
      const r = await advance(a)
      if (r.fromStatus !== r.toStatus) results.push(r)
    } catch (e) {
      console.error('[cron-advance] failed', a._id, e)
    }
  }
  return { code: 0, data: { scanned: candidates.data.length, transitioned: results } }
}
