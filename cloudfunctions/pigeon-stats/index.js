const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const startOfWeek = (now) => {
  const d = new Date(now + 8 * 3600 * 1000)
  const day = d.getUTCDay() || 7
  d.setUTCHours(0, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() - (day - 1))
  return d.getTime() - 8 * 3600 * 1000
}
const startOfMonth = (now) => {
  const d = new Date(now + 8 * 3600 * 1000)
  d.setUTCDate(1)
  d.setUTCHours(0, 0, 0, 0)
  return d.getTime() - 8 * 3600 * 1000
}
const startOfYear = (now) => {
  const d = new Date(now + 8 * 3600 * 1000)
  d.setUTCMonth(0, 1)
  d.setUTCHours(0, 0, 0, 0)
  return d.getTime() - 8 * 3600 * 1000
}

// 把记录按对手 openid 计数，再按 since 切窗口
const bucketByOpponent = (records, opponentKey, since) => {
  const counter = new Map()
  records.forEach(r => {
    if (r.confirmedAt < since) return
    const k = r[opponentKey]
    counter.set(k, (counter.get(k) || 0) + 1)
  })
  return Array.from(counter.entries())
    .map(([openid, count]) => ({ openid, count }))
    .sort((a, b) => b.count - a.count)
}

// 入参：{}
// 出参：{
//   code: 0,
//   data: {
//     stats:    { totalActivities, pigeonCount, attendRate },
//     asVictim: { week, month, year },  // 谁鸽了我
//     asPigeon: { week, month, year }   // 我鸽了谁
//   }
// }
exports.main = async () => {
  const { OPENID } = cloud.getWXContext()
  const now = Date.now()
  const yearStart = startOfYear(now)
  const monthStart = startOfMonth(now)
  const weekStart = startOfWeek(now)

  // 本年内：谁鸽我 + 我鸽谁
  const [victimRes, pigeonRes] = await Promise.all([
    db.collection('pigeon_records')
      .where({ victimOpenids: OPENID, confirmedAt: _.gte(yearStart) })
      .limit(1000).get(),
    db.collection('pigeon_records')
      .where({ pigeonOpenid: OPENID, confirmedAt: _.gte(yearStart) })
      .limit(1000).get()
  ])

  // 全量参与统计（只看 finished）
  const myActsRes = await db.collection('activities')
    .where({ status: 'finished', 'participants.openid': OPENID })
    .limit(1000).get()
  const totalActivities = myActsRes.data.length
  const pigeonCount = myActsRes.data.reduce((acc, a) => {
    const me = (a.participants || []).find(p => p.openid === OPENID)
    return acc + (me && me.verdict === 'pigeon' ? 1 : 0)
  }, 0)
  const attendRate = totalActivities === 0 ? 100
    : Math.round((1 - pigeonCount / totalActivities) * 100)

  const asVictim = {
    week:  bucketByOpponent(victimRes.data, 'pigeonOpenid', weekStart),
    month: bucketByOpponent(victimRes.data, 'pigeonOpenid', monthStart),
    year:  bucketByOpponent(victimRes.data, 'pigeonOpenid', yearStart)
  }
  // 我鸽别人时，"对手"是 victimOpenids 数组中每一个人 —— 展开
  const flattenedPigeonRecords = []
  pigeonRes.data.forEach(r => {
    ;(r.victimOpenids || []).forEach(v => {
      flattenedPigeonRecords.push({ confirmedAt: r.confirmedAt, victimOpenid: v })
    })
  })
  const asPigeon = {
    week:  bucketByOpponent(flattenedPigeonRecords, 'victimOpenid', weekStart),
    month: bucketByOpponent(flattenedPigeonRecords, 'victimOpenid', monthStart),
    year:  bucketByOpponent(flattenedPigeonRecords, 'victimOpenid', yearStart)
  }

  // 补 nickname / avatarUrl
  const allOpenids = Array.from(new Set([
    ...['week', 'month', 'year'].flatMap(k => asVictim[k].map(x => x.openid)),
    ...['week', 'month', 'year'].flatMap(k => asPigeon[k].map(x => x.openid))
  ]))
  let userMap = new Map()
  if (allOpenids.length > 0) {
    const usersRes = await db.collection('users')
      .where({ _openid: _.in(allOpenids) }).get()
    userMap = new Map(usersRes.data.map(u => [u._openid, u]))
  }
  const decorate = (arr) => arr.map(x => {
    const u = userMap.get(x.openid) || {}
    return { ...x, nickname: u.nickname || '陌生人', avatarUrl: u.avatarUrl || '' }
  })
  for (const k of ['week', 'month', 'year']) {
    asVictim[k] = decorate(asVictim[k])
    asPigeon[k] = decorate(asPigeon[k])
  }

  // cloud:// 头像换成 https 临时 URL（绕开云存储默认 ACL）
  const allRows = ['week', 'month', 'year'].flatMap(k => [...asVictim[k], ...asPigeon[k]])
  const fileList = [...new Set(allRows
    .map(r => r.avatarUrl)
    .filter(u => u && u.startsWith('cloud://')))]
  if (fileList.length > 0) {
    const urlMap = new Map()
    for (let i = 0; i < fileList.length; i += 50) {
      const r = await cloud.getTempFileURL({ fileList: fileList.slice(i, i + 50) })
      r.fileList.forEach(f => urlMap.set(f.fileID, f.tempFileURL || ''))
    }
    allRows.forEach(r => {
      if (urlMap.has(r.avatarUrl)) r.avatarUrl = urlMap.get(r.avatarUrl)
    })
  }

  return {
    code: 0,
    data: {
      stats: { totalActivities, pigeonCount, attendRate },
      asVictim,
      asPigeon
    }
  }
}
