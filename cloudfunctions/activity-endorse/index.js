const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

// 入参：{ disputeId }
// 出参：{ code: 0 }
exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { disputeId } = event || {}
  if (!disputeId) return { code: 1, message: '缺少 disputeId' }

  const dRes = await db.collection('disputes').doc(disputeId).get().catch(() => null)
  if (!dRes || !dRes.data) return { code: 1, message: '质疑不存在' }
  const d = dRes.data

  if (d.status !== 'pending') return { code: 1, message: '该质疑已结束' }
  if ((d.targetOpenids || []).includes(OPENID)) return { code: 1, message: '不能给自己被指控的事附议' }
  if ((d.endorsements || []).some(e => e.openid === OPENID)) return { code: 0 }

  const actRes = await db.collection('activities').doc(d.activityId).get().catch(() => null)
  if (!actRes || !actRes.data) return { code: 1, message: '活动不存在' }
  if (actRes.data.status !== 'disputing') return { code: 1, message: '判定期已结束' }
  if (!actRes.data.participants.some(p => p.openid === OPENID)) {
    return { code: 1, message: '你不在这一局' }
  }

  await db.collection('disputes').doc(disputeId).update({
    data: {
      endorsements: _.push([{ openid: OPENID, endorsedAt: Date.now() }])
    }
  })
  return { code: 0 }
}
