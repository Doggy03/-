const GAME_TYPES = [
  // 手机端
  { key: 'honor_of_kings', label: '王者荣耀', emoji: '👑', icon: '/images/games/honor_of_kings.png' },
  { key: 'peace_elite',    label: '和平精英', emoji: '🎯', icon: '/images/games/peace_elite.png' },
  { key: 'delta_force',    label: '三角洲行动', emoji: '🪖', icon: '/images/games/delta_force.png' },
  // PC 端
  { key: 'lol',            label: '英雄联盟', emoji: '🛡️', icon: '/images/games/lol.png' },
  { key: 'cs2',            label: 'CS2',      emoji: '🔫', icon: '/images/games/cs2.png' },
  { key: 'valorant',       label: '无畏契约', emoji: '💥', icon: '/images/games/valorant.png' },
  // 通用
  { key: 'other_game',     label: '其他游戏', emoji: '🎮', icon: '/images/games/other_game.png' },
  { key: 'offline',        label: '线下聚会', emoji: '🍻', icon: '/images/games/offline.png' }
]

const GAME_MAP = GAME_TYPES.reduce((acc, g) => { acc[g.key] = g; return acc }, {})

const ACTIVITY_STATUS = {
  RECRUITING: 'recruiting', // 招募中
  LOCKED:     'locked',     // 报名截止，等待开局
  GATHERING:  'gathering',  // 集合中（签到窗口内）
  DISPUTING:  'disputing',  // 异议 + 附议期
  FINISHED:   'finished'    // 已结算
}

const STATUS_LABELS = {
  recruiting: '招募中',
  locked:     '已锁席',
  gathering:  '集合中',
  disputing:  '判定中',
  finished:   '已结算'
}

const RSVP_STATUS = {
  COMING: 'coming', // 我马上上
  LATE:   'late',   // 可能晚一点
  PIGEON: 'pigeon'  // 我鸽了（主动退）
}

const RSVP_LABELS = {
  coming: '我马上上',
  late:   '可能晚一点',
  pigeon: '我鸽了'
}

const DISPUTE_STATUS = {
  PENDING:   'pending',   // 等待附议
  CONFIRMED: 'confirmed', // 附议过半 → 入鸽账
  REJECTED:  'rejected'   // 时间到未达阈值
}

// 时间窗口（毫秒）
const TIME_WINDOWS = {
  CHECKIN_BEFORE: 3 * 60 * 1000,   // 开局前 3 分钟开放签到
  CHECKIN_AFTER:  15 * 60 * 1000,  // 开局后 15 分钟止
  DISPUTE_RAISE:  30 * 60 * 1000   // 判定期总时长
}

// 同时段不能重复报名的时间冲突半径
const CONFLICT_RADIUS = 2 * 60 * 60 * 1000

// 资料同步周期：超过该时长未同步时提醒用户更新昵称头像
const PROFILE_SYNC_TTL = 30 * 24 * 60 * 60 * 1000

module.exports = {
  GAME_TYPES, GAME_MAP,
  ACTIVITY_STATUS, STATUS_LABELS,
  RSVP_STATUS, RSVP_LABELS,
  DISPUTE_STATUS,
  TIME_WINDOWS,
  CONFLICT_RADIUS,
  PROFILE_SYNC_TTL
}
