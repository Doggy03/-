const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const ACTIVE = ['recruiting', 'locked', 'gathering', 'disputing']

// 把 participants 里的 cloud:// 头像批量转成 https 临时 URL，
// 这样发起人 / 其他参与者都能看到彼此头像（绕开云存储默认 ACL）
const resolveAvatars = async (activities) => {
  const fileSet = new Set()
  activities.forEach(a => (a.participants || []).forEach(p => {
    if (p.avatarUrl && p.avatarUrl.startsWith('cloud://')) fileSet.add(p.avatarUrl)
  }))
  if (fileSet.size === 0) return
  const fileList = Array.from(fileSet)
  const map = new Map()
  // getTempFileURL 单次最多 50 个
  for (let i = 0; i < fileList.length; i += 50) {
    const res = await cloud.getTempFileURL({ fileList: fileList.slice(i, i + 50) })
    res.fileList.forEach(f => map.set(f.fileID, f.tempFileURL || ''))
  }
  activities.forEach(a => (a.participants || []).forEach(p => {
    if (map.has(p.avatarUrl)) p.avatarUrl = map.get(p.avatarUrl)
  }))
}

// 入参：{ tab: 'mine' | 'history', limit?, skip? }
// 出参：{ code: 0, data: { list } }
//   list 每项：{ _id, gameType, title, scheduledTime, maxPlayers, status, participants[] }
exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const tab = event.tab || 'mine'
  const limit = Math.min(event.limit || 20, 50)
  const skip = event.skip || 0

  const col = db.collection('activities')
  let query

  if (tab === 'mine') {
    query = col.where({
      status: _.in(ACTIVE),
      'participants.openid': OPENID
    }).orderBy('scheduledTime', 'asc')
  } else if (tab === 'history') {
    query = col.where({
      status: 'finished',
      'participants.openid': OPENID
    }).orderBy('scheduledTime', 'desc')
  } else {
    return { code: 1, message: '未知 tab' }
  }

  const res = await query.skip(skip).limit(limit).get()
  await resolveAvatars(res.data)
  return { code: 0, data: { list: res.data } }
}
