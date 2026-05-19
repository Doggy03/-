const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const VALID_RSVP = ['coming', 'late', 'pigeon']
const ALLOWED_STATUS = ['locked', 'gathering']

// 入参：{ id, status }
// 出参：{ code: 0 }
exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { id, status } = event || {}
  if (!id) return { code: 1, message: '缺少 id' }
  if (!VALID_RSVP.includes(status)) return { code: 1, message: '无效表态' }

  try {
    await db.runTransaction(async transaction => {
      const actRes = await transaction.collection('activities').doc(id).get()
      const a = actRes.data
      if (!a) throw new Error('活动不存在')
      if (!ALLOWED_STATUS.includes(a.status)) throw new Error('当前阶段不能表态')
      const idx = a.participants.findIndex(p => p.openid === OPENID)
      if (idx === -1) throw new Error('你不在这一局')

      const now = Date.now()
      const newParticipants = a.participants.map((p, i) =>
        i === idx ? { ...p, rsvpStatus: status, rsvpAt: now } : p
      )
      await transaction.collection('activities').doc(id).update({
        data: { participants: newParticipants }
      })
    })
    return { code: 0 }
  } catch (e) {
    return { code: 1, message: e.message || '表态失败' }
  }
}
