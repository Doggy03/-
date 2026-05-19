/**
 * 数据库 collection schema 参考（云数据库 schemaless，仅作开发约定）
 *
 * ────────────────────────────────────────────────────────────────
 * 权限规则（必须在「云开发控制台 → 数据库 → 权限设置」配置，否则会出问题）：
 *   users              → 所有用户可读，仅创建者可读写（pigeon-stats 需跨用户读 nickname）
 *   activities         → 所有用户可读，仅创建者可读写
 *                        （写入只能走云函数，因为云函数可绕过权限）
 *   disputes           → 所有用户可读，仅创建者可读写
 *   pigeon_records     → 仅创建者可读，仅管理端可写（普通用户不可直接写）
 *
 * 云存储 avatars/ 路径权限：所有用户可读，仅创建者可写
 *   不开放读 → 别人在活动列表/分享卡片里看不到头像
 *
 * ────────────────────────────────────────────────────────────────
 * users 用户
 *   _id          string
 *   _openid      string  云开发自动注入
 *   nickname     string
 *   avatarUrl    string  cloud://... 协议，由 profile 页上传得到
 *   createdAt    number
 *   lastLoginAt  number
 *
 * ────────────────────────────────────────────────────────────────
 * activities 开局
 *   _id            string
 *   _openid        string  创建者
 *   gameType       string  GAME_TYPES.key
 *   title          string
 *   scheduledTime  number  开局时间戳
 *   maxPlayers     number
 *   status         string  ACTIVITY_STATUS
 *   participants   [{
 *     openid, nickname, avatarUrl,
 *     joinedAt,
 *     rsvpStatus,    // RSVP_STATUS - 倒计时阶段表态
 *     rsvpAt,
 *     checkedIn,     // bool - 集合阶段手动签到
 *     checkInAt,
 *     verdict        // null | 'attended' | 'pigeon'
 *   }]
 *   gatherStartAt  number? 集合签到开始时间
 *   disputeEndAt   number? 异议截止
 *   createdAt      number
 *
 * ────────────────────────────────────────────────────────────────
 * pigeon_records 鸽账
 *   _id           string
 *   activityId    string
 *   pigeonOpenid  string   放鸽子的人
 *   victimOpenids string[] 被鸽的人
 *   confirmedAt   number
 *
 * ────────────────────────────────────────────────────────────────
 * disputes 异议
 *   _id            string
 *   activityId     string
 *   targetOpenids  string[] 被指控的人（一次可多选）
 *   raiserOpenid   string   发起者
 *   status         string   DISPUTE_STATUS
 *   endorsements   [{ openid, endorsedAt }] 附议名单
 *   createdAt      number
 */

module.exports = {}
