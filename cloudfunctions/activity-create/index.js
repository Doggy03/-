const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const VALID_GAMES = ['honor_of_kings', 'peace_elite', 'delta_force', 'lol', 'cs2', 'valorant', 'other_game', 'offline']
const ACTIVE_STATUS = ['recruiting', 'locked', 'gathering', 'disputing']
const CONFLICT_RADIUS = 2 * 60 * 60 * 1000  // 同时段 2h 内不能重复报名
const MAX_SCHEDULED_AHEAD = 90 * 24 * 60 * 60 * 1000  // 最远 90 天后

// 入参：{ gameType, title, scheduledTime, maxPlayers }
// 出参：{ code: 0, data: { _id } }
exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const { gameType, title, scheduledTime, maxPlayers } = event || {}

  if (!VALID_GAMES.includes(gameType)) return { code: 1, message: '游戏类型无效' }
  if (!title || typeof title !== 'string' || title.length > 20) return { code: 1, message: '标题不合法' }
  if (!Number.isFinite(scheduledTime) || scheduledTime <= Date.now()) return { code: 1, message: '开局时间必须在未来' }
  if (scheduledTime - Date.now() > MAX_SCHEDULED_AHEAD) return { code: 1, message: '开局时间太遥远（90 天内）' }
  if (!Number.isInteger(maxPlayers) || maxPlayers < 2 || maxPlayers > 50) return { code: 1, message: '人数 2-50' }

  // 查发起人资料
  const userRes = await db.collection('users').where({ _openid: OPENID }).limit(1).get()
  const me = userRes.data[0]
  if (!me) return { code: 1, message: '请先登录' }
  if (!me.nickname || !me.avatarUrl) return { code: 1, message: '请先在「我的」完成资料同步' }

  // 同时段冲突
  const conflictRes = await db.collection('activities').where({
    status: _.in(ACTIVE_STATUS),
    'participants.openid': OPENID,
    scheduledTime: _.and(
      _.gte(scheduledTime - CONFLICT_RADIUS),
      _.lte(scheduledTime + CONFLICT_RADIUS)
    )
  }).limit(1).get()
  if (conflictRes.data.length > 0) {
    return { code: 1, message: `2 小时内已有开局：${conflictRes.data[0].title}` }
  }

  const now = Date.now()
  const addRes = await db.collection('activities').add({
    data: {
      gameType,
      title,
      scheduledTime,
      maxPlayers,
      status: 'recruiting',
      participants: [{
        openid: OPENID,
        nickname: me.nickname,
        avatarUrl: me.avatarUrl,
        joinedAt: now,
        rsvpStatus: null,
        rsvpAt: null,
        checkedIn: false,
        checkInAt: null,
        verdict: null
      }],
      gatherStartAt: null,
      disputeEndAt: null,
      createdAt: now
    }
  })

  return { code: 0, data: { _id: addRes._id } }
}
