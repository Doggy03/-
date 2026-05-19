const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

// 入参：{ nickname?: string, avatarUrl?: string }
// 出参：{ code: 0, data: { openid, isNew } }
exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const now = Date.now()
  const users = db.collection('users')

  const existing = await users.where({ _openid: OPENID }).limit(1).get()

  if (existing.data.length === 0) {
    await users.add({
      data: {
        _openid: OPENID,
        nickname: event.nickname || '微信用户',
        avatarUrl: event.avatarUrl || '',
        createdAt: now,
        lastLoginAt: now
      }
    })
    return { code: 0, data: { openid: OPENID, isNew: true } }
  }

  const user = existing.data[0]
  const patch = { lastLoginAt: now }
  if (event.nickname && event.nickname !== user.nickname) patch.nickname = event.nickname
  if (event.avatarUrl && event.avatarUrl !== user.avatarUrl) patch.avatarUrl = event.avatarUrl

  await users.doc(user._id).update({ data: patch })
  return { code: 0, data: { openid: OPENID, isNew: false } }
}
