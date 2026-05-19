const { GAME_MAP, STATUS_LABELS, RSVP_LABELS, TIME_WINDOWS } = require('../../utils/constants')
const { formatDateTime, formatCountdown } = require('../../utils/time')
const { callFunction } = require('../../utils/cloud')
const { requestSubscribe } = require('../../utils/subscribe')

const VERDICT_COLOR = {
  attended: 'attended',
  pigeon: 'pigeon'
}

const VERDICT_LABEL = {
  attended: '到场',
  pigeon: '鸽'
}

const endorseThreshold = (totalParticipants, accusedCount) =>
  Math.floor((totalParticipants - accusedCount) / 2) + 1

const decorateActivity = (raw, disputes, currentOpenid) => {
  const a = { ...raw }
  const g = GAME_MAP[a.gameType] || {}
  a.gameIcon = g.icon || ''
  a.gameLabel = g.label || ''
  a.statusLabel = STATUS_LABELS[a.status] || a.status
  a.timeFull = formatDateTime(a.scheduledTime)
  a.slotsLeft = Math.max(0, a.maxPlayers - a.participants.length)

  if (a.status === 'recruiting' || a.status === 'locked') {
    a.countdownLabel = '距离开局'
    a.countdownTime = formatCountdown(a.scheduledTime)
  } else if (a.status === 'gathering') {
    const checkInEnd = a.scheduledTime + TIME_WINDOWS.CHECKIN_AFTER
    a.countdownLabel = '签到剩余'
    a.countdownTime = formatCountdown(checkInEnd)
  } else if (a.status === 'disputing') {
    a.countdownLabel = '判定剩余'
    a.countdownTime = formatCountdown(a.disputeEndAt || Date.now())
  } else {
    a.countdownLabel = ''
    a.countdownTime = ''
  }

  // 谁被任何一条 pending 质疑指控了
  const accusedSet = new Set()
  ;(disputes || []).forEach(d => {
    if (d.status === 'pending') (d.targetOpenids || []).forEach(o => accusedSet.add(o))
  })

  a.participants = a.participants.map(p => {
    const lines = []
    if (p.rsvpStatus) lines.push(RSVP_LABELS[p.rsvpStatus])
    if (p.checkedIn) lines.push('已签到')
    if (!p.rsvpStatus && !p.checkedIn && a.status !== 'recruiting' && a.status !== 'finished') {
      lines.push('未表态')
    }
    return {
      ...p,
      statusLine: lines.join(' · ') || '已加入',
      verdictColor: p.verdict ? VERDICT_COLOR[p.verdict] : null,
      verdictLabel: p.verdict ? VERDICT_LABEL[p.verdict] : null,
      beingAccused: accusedSet.has(p.openid)
    }
  })

  // 当前用户是否已发起过质疑（一局每人最多一次）
  const myDispute = (disputes || []).find(d => d.raiserOpenid === currentOpenid)

  // 装饰 disputes 列表
  const total = a.participants.length
  a.disputes = (disputes || []).map(d => {
    const targets = d.targetOpenids.map(o => a.participants.find(p => p.openid === o)).filter(Boolean)
    const raiser = a.participants.find(p => p.openid === d.raiserOpenid)
    const threshold = endorseThreshold(total, d.targetOpenids.length)
    const endorseCount = (d.endorsements || []).length
    const myEndorsed = (d.endorsements || []).some(e => e.openid === currentOpenid)
    const isAccused = d.targetOpenids.includes(currentOpenid)
    const isMyDispute = d.raiserOpenid === currentOpenid
    return {
      _id: d._id,
      status: d.status,
      targets,
      targetNames: targets.map(t => t.nickname).join('、'),
      raiserNickname: raiser ? raiser.nickname : '?',
      threshold,
      endorseCount,
      myEndorsed,
      isAccused,
      isMyDispute,
      canEndorse: d.status === 'pending' && !myEndorsed && !isAccused,
      canWithdrawDispute: isMyDispute && d.status === 'pending',
      canWithdrawEndorse: !isMyDispute && myEndorsed && d.status === 'pending'
    }
  })
  a.hasMyDispute = !!myDispute
  a.isOwner = a._openid === currentOpenid

  if (a.status === 'finished') {
    a.pigeons = a.participants.filter(p => p.verdict === 'pigeon')
  }

  return a
}

Page({
  data: {
    activity: null,
    currentOpenid: '',
    isJoined: false,
    myRsvp: null,
    myCheckedIn: false
  },

  onLoad(options) {
    this.activityId = options.id
    this.loadActivity()
  },

  onShow() {
    if (this.activityId) this.loadActivity()
  },

  onPullDownRefresh() {
    this.loadActivity().finally(() => wx.stopPullDownRefresh())
  },

  async loadActivity() {
    try {
      await getApp().whenReady()
      const currentOpenid = getApp().globalData.openid
      const { activity: raw, disputes } = await callFunction('activity-detail', { id: this.activityId })
      const activity = decorateActivity(raw, disputes, currentOpenid)
      const me = activity.participants.find(p => p.openid === currentOpenid)
      this.setData({
        activity,
        currentOpenid,
        isJoined: !!me,
        myRsvp: me ? me.rsvpStatus : null,
        myCheckedIn: me ? !!me.checkedIn : false
      })
    } catch (e) {
      // callFunction 已 toast
    }
  },

  async joinActivity() {
    try {
      await callFunction('activity-join', { id: this.activityId })
      wx.showToast({ title: '已加入', icon: 'success' })
      requestSubscribe(['activityReminder', 'disputeStart'])
      this.loadActivity()
    } catch (e) {}
  },

  leaveActivity() {
    wx.showModal({
      title: '确认退出？',
      content: '招募阶段退出不会被记为鸽子',
      success: async (res) => {
        if (!res.confirm) return
        try {
          await callFunction('activity-leave', { id: this.activityId })
          wx.showToast({ title: '已退出', icon: 'success' })
          this.loadActivity()
        } catch (e) {}
      }
    })
  },

  cancelActivity() {
    wx.showModal({
      title: '取消活动？',
      content: '取消后无法恢复，所有参与者将看不到这一局',
      confirmText: '取消活动',
      confirmColor: '#E74C3C',
      success: async (res) => {
        if (!res.confirm) return
        try {
          await callFunction('activity-cancel', { id: this.activityId })
          wx.showToast({ title: '已取消', icon: 'success' })
          setTimeout(() => wx.navigateBack(), 500)
        } catch (e) {}
      }
    })
  },

  withdrawDispute(e) {
    const disputeId = e.currentTarget.dataset.id
    wx.showModal({
      title: '撤回质疑？',
      content: '撤回后该条质疑作废，可以重新发起。',
      success: async (res) => {
        if (!res.confirm) return
        try {
          await callFunction('dispute-withdraw', { disputeId })
          wx.showToast({ title: '已撤回', icon: 'success' })
          this.loadActivity()
        } catch (err) {}
      }
    })
  },

  async withdrawEndorse(e) {
    const disputeId = e.currentTarget.dataset.id
    try {
      await callFunction('endorse-withdraw', { disputeId })
      wx.showToast({ title: '已撤回附议', icon: 'success' })
      this.loadActivity()
    } catch (err) {}
  },

  async setRsvp(e) {
    const status = e.currentTarget.dataset.status
    try {
      await callFunction('activity-rsvp', { id: this.activityId, status })
      this.setData({ myRsvp: status })
      wx.showToast({ title: `已表态：${RSVP_LABELS[status]}`, icon: 'none' })
    } catch (err) {}
  },

  async checkIn() {
    try {
      await callFunction('activity-checkin', { id: this.activityId })
      this.setData({ myCheckedIn: true })
      wx.showToast({ title: '签到成功', icon: 'success' })
      this.loadActivity()
    } catch (e) {}
  },

  raiseDispute(e) {
    const targetOpenid = e.currentTarget.dataset.openid
    const target = this.data.activity.participants.find(p => p.openid === targetOpenid)
    wx.showModal({
      title: '发起质疑',
      content: `你确定 ${target ? target.nickname : '此人'} 鸽了吗？发起后由其他人附议。`,
      success: async (res) => {
        if (!res.confirm) return
        try {
          await callFunction('activity-dispute', {
            id: this.activityId,
            targetOpenids: [targetOpenid]
          })
          wx.showToast({ title: '已发起', icon: 'success' })
          this.loadActivity()
        } catch (err) {}
      }
    })
  },

  async endorseDispute(e) {
    const disputeId = e.currentTarget.dataset.id
    try {
      await callFunction('activity-endorse', { disputeId })
      wx.showToast({ title: '已附议', icon: 'success' })
      this.loadActivity()
    } catch (err) {}
  },

  generatePoster(e) {
    // TODO 生成分享卡片（canvas）并 wx.previewImage 预览，或走 wx.showShareMenu 直接分享
    wx.showToast({ title: '分享卡片待开发', icon: 'none' })
  },

  onShareAppMessage() {
    const a = this.data.activity
    return {
      title: a ? `[${a.gameLabel}] ${a.title}` : '鸽子王',
      path: `/pages/activity/activity?id=${this.activityId}`
    }
  }
})
