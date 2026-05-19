const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

// 入参：{ disputeId }
// 出参：{ code: 0 }
exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { disputeId } = event || {}
  if (!disputeId) return { code: 1, message: '缺少 disputeId' }

  const dRes = await db.collection('disputes').doc(disputeId).get().catch(() => null)
  if (!dRes || !dRes.data) return { code: 1, message: '质疑不存在' }
  const d = dRes.data
  if (d.raiserOpenid !== OPENID) return { code: 1, message: '只有发起人可以撤回' }
  if (d.status !== 'pending') return { code: 1, message: '该质疑已结束' }

  const actRes = await db.collection('activities').doc(d.activityId).get().catch(() => null)
  if (!actRes || !actRes.data) return { code: 1, message: '活动不存在' }
  if (actRes.data.status !== 'disputing') return { code: 1, message: '判定期已结束' }

  await db.collection('disputes').doc(disputeId).remove()
  return { code: 0 }
}
