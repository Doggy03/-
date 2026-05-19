const { formatRelative } = require('../../utils/time')
const { GAME_MAP, STATUS_LABELS, PROFILE_SYNC_TTL } = require('../../utils/constants')
const { callFunction } = require('../../utils/cloud')

const decorate = (a) => {
  const g = GAME_MAP[a.gameType] || {}
  return {
    ...a,
    gameIcon: g.icon || '',
    gameLabel: g.label || '',
    statusLabel: STATUS_LABELS[a.status] || a.status,
    timeLabel: formatRelative(a.scheduledTime),
    participantsCount: (a.participants || []).length
  }
}

Page({
  data: {
    currentTab: 'mine',
    activities: [],
    loading: false
  },

  onShow() {
    const cached = wx.getStorageSync('userInfo') || {}
    if (!cached.nickname || !cached.avatarUrl) {
      wx.switchTab({ url: '/pages/profile/profile' })
      return
    }
    this.loadActivities()
    this.checkProfileFreshness()
  },

  checkProfileFreshness() {
    const app = getApp()
    if (app.globalData.profileNudged) return
    const cached = wx.getStorageSync('userInfo') || {}
    if (!cached.nickname || !cached.avatarUrl) return
    if (Date.now() - (cached.lastSyncedAt || 0) <= PROFILE_SYNC_TTL) return
    app.globalData.profileNudged = true
    wx.showModal({
      title: '资料有点旧了',
      content: '你的昵称和头像超过一个月没同步过，建议更新一次，方便朋友在分享卡片里认出你',
      confirmText: '去同步',
      cancelText: '暂不',
      success: (res) => {
        if (res.confirm) wx.switchTab({ url: '/pages/profile/profile' })
      }
    })
  },

  onPullDownRefresh() {
    this.loadActivities().finally(() => wx.stopPullDownRefresh())
  },

  async loadActivities() {
    this.setData({ loading: true })
    try {
      await getApp().whenReady()
      const { list } = await callFunction('activity-list', { tab: this.data.currentTab })
      this.setData({ activities: list.map(decorate) })
    } catch (e) {
      // callFunction 已 toast
    } finally {
      this.setData({ loading: false })
    }
  },

  switchTab(e) {
    this.setData({ currentTab: e.currentTarget.dataset.tab })
    this.loadActivities()
  },

  openActivity(e) {
    wx.navigateTo({ url: `/pages/activity/activity?id=${e.currentTarget.dataset.id}` })
  },

  goCreate() {
    wx.navigateTo({ url: '/pages/create/create' })
  },

  onShareAppMessage() {
    return {
      title: '鸽子王 · 给"放鸽子"立个规矩',
      path: '/pages/index/index'
    }
  }
})
