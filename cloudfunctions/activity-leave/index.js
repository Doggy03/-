const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

// 入参：{ id }
// 出参：{ code: 0 }
exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { id } = event || {}
  if (!id) return { code: 1, message: '缺少 id' }

  try {
    await db.runTransaction(async transaction => {
      const actRes = await transaction.collection('activities').doc(id).get()
      const a = actRes.data
      if (!a) throw new Error('活动不存在')
      if (a.status !== 'recruiting') throw new Error('已锁席，无法退出')
      const me = a.participants.find(p => p.openid === OPENID)
      if (!me) throw new Error('你不在这一局')
      if (a._openid === OPENID) throw new Error('发起人不能退出，请取消活动')

      const newParticipants = a.participants.filter(p => p.openid !== OPENID)
      await transaction.collection('activities').doc(id).update({
        data: { participants: newParticipants }
      })
    })
    return { code: 0 }
  } catch (e) {
    return { code: 1, message: e.message || '退出失败' }
  }
}
