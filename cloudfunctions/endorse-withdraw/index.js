const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

// 入参：{ disputeId }
// 出参：{ code: 0 }
exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { disputeId } = event || {}
  if (!disputeId) return { code: 1, message: '缺少 disputeId' }

  try {
    await db.runTransaction(async transaction => {
      const d = (await transaction.collection('disputes').doc(disputeId).get()).data
      if (!d) throw new Error('质疑不存在')
      if (d.status !== 'pending') throw new Error('该质疑已结束')
      if (d.raiserOpenid === OPENID) throw new Error('发起人请直接撤回质疑')
      if (!(d.endorsements || []).some(e => e.openid === OPENID)) {
        throw new Error('你没附议过')
      }
      const newEndorsements = (d.endorsements || []).filter(e => e.openid !== OPENID)
      await transaction.collection('disputes').doc(disputeId).update({
        data: { endorsements: newEndorsements }
      })
    })
    return { code: 0 }
  } catch (e) {
    return { code: 1, message: e.message || '撤回失败' }
  }
}
