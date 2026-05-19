const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

// 入参：{ id, targetOpenids: string[] }
// 出参：{ code: 0, data: { disputeId } }
exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { id, targetOpenids } = event || {}
  if (!id) return { code: 1, message: '缺少 id' }
  if (!Array.isArray(targetOpenids) || targetOpenids.length === 0) {
    return { code: 1, message: '请选择被指控人' }
  }

  const actRes = await db.collection('activities').doc(id).get().catch(() => null)
  if (!actRes || !actRes.data) return { code: 1, message: '活动不存在' }
  const a = actRes.data

  if (a.status !== 'disputing') return { code: 1, message: '当前阶段不能发起质疑' }
  if (!a.participants.some(p => p.openid === OPENID)) return { code: 1, message: '你不在这一局' }
  if (targetOpenids.includes(OPENID)) return { code: 1, message: '不能指控自己' }

  const participantOpenids = new Set(a.participants.map(p => p.openid))
  if (!targetOpenids.every(o => participantOpenids.has(o))) {
    return { code: 1, message: '存在不在局内的人' }
  }

  // 同一发起人对同一组合不重复
  const dupRes = await db.collection('disputes').where({
    activityId: id,
    raiserOpenid: OPENID
  }).get()
  if (dupRes.data.length > 0) return { code: 1, message: '你已发起过质疑' }

  const addRes = await db.collection('disputes').add({
    data: {
      activityId: id,
      targetOpenids,
      raiserOpenid: OPENID,
      status: 'pending',
      endorsements: [{ openid: OPENID, endorsedAt: Date.now() }],
      createdAt: Date.now()
    }
  })
  return { code: 0, data: { disputeId: addRes._id } }
}
