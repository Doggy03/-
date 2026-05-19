const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const ACTIVE_STATUS = ['recruiting', 'locked', 'gathering', 'disputing']
const CONFLICT_RADIUS = 2 * 60 * 60 * 1000

// 入参：{ id }
// 出参：{ code: 0 }
exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { id } = event || {}
  if (!id) return { code: 1, message: '缺少 id' }

  const userRes = await db.collection('users').where({ _openid: OPENID }).limit(1).get()
  const me = userRes.data[0]
  if (!me) return { code: 1, message: '请先登录' }
  if (!me.nickname || !me.avatarUrl) return { code: 1, message: '请先在「我的」完成资料同步' }

  // 先取目标 scheduledTime 用于冲突校验
  const targetRes = await db.collection('activities').doc(id).get().catch(() => null)
  if (!targetRes || !targetRes.data) return { code: 1, message: '活动不存在' }
  const target = targetRes.data
  const conflictRes = await db.collection('activities').where({
    _id: _.neq(id),
    status: _.in(ACTIVE_STATUS),
    'participants.openid': OPENID,
    scheduledTime: _.and(
      _.gte(target.scheduledTime - CONFLICT_RADIUS),
      _.lte(target.scheduledTime + CONFLICT_RADIUS)
    )
  }).limit(1).get()
  if (conflictRes.data.length > 0) {
    return { code: 1, message: `2 小时内已有开局：${conflictRes.data[0].title}` }
  }

  try {
    await db.runTransaction(async transaction => {
      const actRes = await transaction.collection('activities').doc(id).get()
      const a = actRes.data
      if (!a) throw new Error('活动不存在')
      if (a.status !== 'recruiting') throw new Error('已截止报名')
      if (a.participants.some(p => p.openid === OPENID)) throw new Error('你已加入')
      if (a.participants.length >= a.maxPlayers) throw new Error('人数已满')

      const newParticipants = a.participants.concat([{
        openid: OPENID,
        nickname: me.nickname,
        avatarUrl: me.avatarUrl,
        joinedAt: Date.now(),
        rsvpStatus: null,
        rsvpAt: null,
        checkedIn: false,
        checkInAt: null,
        verdict: null
      }])
      await transaction.collection('activities').doc(id).update({
        data: { participants: newParticipants }
      })
    })
    return { code: 0 }
  } catch (e) {
    return { code: 1, message: e.message || '加入失败' }
  }
}
