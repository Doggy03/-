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
      if (a.status !== 'gathering') throw new Error('签到窗口已过')
      const idx = a.participants.findIndex(p => p.openid === OPENID)
      if (idx === -1) throw new Error('你不在这一局')
      if (a.participants[idx].checkedIn) return

      const now = Date.now()
      const newParticipants = a.participants.map((p, i) =>
        i === idx ? { ...p, checkedIn: true, checkInAt: now } : p
      )
      await transaction.collection('activities').doc(id).update({
        data: { participants: newParticipants }
      })
    })
    return { code: 0 }
  } catch (e) {
    return { code: 1, message: e.message || '签到失败' }
  }
}
