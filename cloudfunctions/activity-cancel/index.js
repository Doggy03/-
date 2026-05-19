const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const CANCELLABLE = ['recruiting', 'locked']

// 入参：{ id }
// 出参：{ code: 0 }
exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { id } = event || {}
  if (!id) return { code: 1, message: '缺少 id' }

  try {
    await db.runTransaction(async transaction => {
      const a = (await transaction.collection('activities').doc(id).get()).data
      if (!a) throw new Error('活动不存在')
      if (a._openid !== OPENID) throw new Error('只有发起人可以取消')
      if (!CANCELLABLE.includes(a.status)) throw new Error('当前阶段无法取消')
      await transaction.collection('activities').doc(id).remove()
    })
    return { code: 0 }
  } catch (e) {
    return { code: 1, message: e.message || '取消失败' }
  }
}
