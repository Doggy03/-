const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

// 把 participants 里的 cloud:// 头像换成 https 临时 URL，绕开云存储默认 ACL
const resolveParticipantAvatars = async (participants) => {
  const fileList = [...new Set((participants || [])
    .map(p => p.avatarUrl)
    .filter(u => u && u.startsWith('cloud://')))]
  if (fileList.length === 0) return
  const map = new Map()
  for (let i = 0; i < fileList.length; i += 50) {
    const res = await cloud.getTempFileURL({ fileList: fileList.slice(i, i + 50) })
    res.fileList.forEach(f => map.set(f.fileID, f.tempFileURL || ''))
  }
  participants.forEach(p => {
    if (map.has(p.avatarUrl)) p.avatarUrl = map.get(p.avatarUrl)
  })
}

// 与 miniprogram/utils/constants.js TIME_WINDOWS 一致
const LOCK_BEFORE_OPEN = 10 * 60 * 1000  // 开局前 10min 锁席
const CHECKIN_BEFORE   = 3 * 60 * 1000   // 开局前 3min 开放签到
const CHECKIN_AFTER    = 15 * 60 * 1000  // 开局后 15min 止
const DISPUTE_RAISE    = 30 * 60 * 1000

// 附议阈值：(总参与者 − 被指控者) 过半
const endorseThreshold = (totalParticipants, accusedCount) =>
  Math.floor((totalParticipants - accusedCount) / 2) + 1

// 按时间推进状态 + 必要时结算。返回更新后的 activity。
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
  }

  if (status === 'gathering' && now >= scheduledTime + CHECKIN_AFTER) {
    status = 'disputing'
    disputeEndAt = scheduledTime + CHECKIN_AFTER + DISPUTE_RAISE
    patch.status = status
    patch.disputeEndAt = disputeEndAt
  }

  if (status === 'disputing' && now >= disputeEndAt) {
    // 结算
    const settled = await settleActivity(activity._id, participants)
    Object.assign(patch, settled)
    status = 'finished'
  }

  if (Object.keys(patch).length > 0) {
    await db.collection('activities').doc(activity._id).update({ data: patch })
    Object.assign(activity, patch)
  }
  return activity
}

// 结算：读 disputes，判定 pigeon/attended，写 pigeon_records
// 返回需要 patch 到 activity 的字段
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

  // 标记 verdict
  const newParticipants = participants.map(p => ({
    ...p,
    verdict: pigeonSet.has(p.openid) ? 'pigeon' : 'attended'
  }))

  // 写鸽账：每个 pigeon 一条，victims = 所有 attended
  const victims = newParticipants.filter(p => p.verdict === 'attended').map(p => p.openid)
  const now = Date.now()
  for (const pigeonOpenid of pigeonSet) {
    await db.collection('pigeon_records').add({
      data: {
        activityId,
        pigeonOpenid,
        victimOpenids: victims,
        confirmedAt: now
      }
    })
  }

  return {
    status: 'finished',
    participants: newParticipants
  }
}

// 入参：{ id }
// 出参：{ code: 0, data: { activity, disputes } }
exports.main = async (event) => {
  const { id } = event || {}
  if (!id) return { code: 1, message: '缺少 id' }

  const actRes = await db.collection('activities').doc(id).get().catch(() => null)
  if (!actRes || !actRes.data) return { code: 1, message: '活动不存在' }

  const activity = await advance(actRes.data)

  // 拉对应 disputes（仅 disputing/finished 阶段有意义）
  let disputes = []
  if (activity.status === 'disputing' || activity.status === 'finished') {
    const dRes = await db.collection('disputes').where({ activityId: id }).get()
    disputes = dRes.data
  }

  await resolveParticipantAvatars(activity.participants)
  return { code: 0, data: { activity, disputes } }
}
