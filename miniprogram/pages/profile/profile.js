const { callFunction } = require('../../utils/cloud')
const { PROFILE_SYNC_TTL } = require('../../utils/constants')

const app = getApp()

const DEFAULT_AVATAR = 'https://mmbiz.qpic.cn/mmbiz/icTdbqWNOwNRna42FI242Lcia07jQodd2FJGIYQfG0LAJGFxM4FbnQP6yfMxBgJ0F3YRqJCJ1aPAK2dQagdusBZg/0'

const PERIOD_LABEL = { week: '周', month: '月', year: '年' }

const persistProfile = (userInfo) => {
  const next = { ...userInfo, lastSyncedAt: Date.now() }
  wx.setStorageSync('userInfo', next)
  app.globalData.userInfo = next
  app.globalData.profileNudged = true
  return wx.cloud.callFunction({
    name: 'login',
    data: { nickname: next.nickname, avatarUrl: next.avatarUrl }
  }).then(() => next)
}

Page({
  data: {
    defaultAvatar: DEFAULT_AVATAR,
    userInfo: { nickname: '', avatarUrl: '' },
    syncing: false,
    firstTime: false,
    draft: { nickname: '', avatarUrl: '' },
    canConfirm: false,
    stats: { totalActivities: 0, pigeonCount: 0, attendRate: 100 },
    period: 'month',
    periodLabel: '月',
    pigeonedByMe: [],
    iPigeoned: [],
    asVictim: { week: [], month: [], year: [] },
    asPigeon: { week: [], month: [], year: [] }
  },

  onShow() {
    const cached = wx.getStorageSync('userInfo') || {}
    this.setData({ userInfo: cached })
    const missing = !cached.nickname || !cached.avatarUrl
    const stale = !missing && Date.now() - (cached.lastSyncedAt || 0) > PROFILE_SYNC_TTL
    if (missing) {
      wx.hideTabBar({ animation: false }).catch(() => {})
      this._openSync(true)
    } else if (stale && !app.globalData.profileNudged) {
      app.globalData.profileNudged = true
      this._openSync(false)
    }
    this.loadStats()
  },

  async loadStats() {
    try {
      await getApp().whenReady()
      const { stats, asVictim, asPigeon } = await callFunction('pigeon-stats', {})
      this.setData({
        stats,
        asVictim,
        asPigeon,
        pigeonedByMe: asVictim[this.data.period],
        iPigeoned: asPigeon[this.data.period]
      })
    } catch (e) {}
  },

  openSyncSheet() {
    this._openSync(false)
  },

  _openSync(firstTime) {
    const draft = { ...this.data.userInfo }
    this.setData({
      syncing: true,
      firstTime,
      draft,
      canConfirm: !!draft.nickname && !!draft.avatarUrl
    })
  },

  closeSyncSheet() {
    if (this.data.firstTime) {
      wx.showToast({ title: '请先完成资料同步', icon: 'none' })
      return
    }
    this.setData({ syncing: false })
  },

  async onSyncAvatar(e) {
    const tempPath = e.detail.avatarUrl || ''
    if (!tempPath) return
    wx.showLoading({ title: '上传中...', mask: true })
    try {
      await getApp().whenReady()
      const openid = getApp().globalData.openid || 'anon'
      const ext = (tempPath.match(/\.(\w{1,5})(?:\?|$)/) || [null, 'jpg'])[1]
      const cloudPath = `avatars/${openid}/${Date.now()}.${ext}`
      const { fileID } = await wx.cloud.uploadFile({ cloudPath, filePath: tempPath })
      this._updateDraft({ avatarUrl: fileID })
    } catch (err) {
      console.error('[profile] upload avatar failed', err)
      wx.showToast({ title: '头像上传失败，请重试', icon: 'none' })
    } finally {
      wx.hideLoading()
    }
  },

  onSyncNickname(e) {
    this._updateDraft({ nickname: (e.detail.value || '').trim() })
  },

  _updateDraft(patch) {
    const draft = { ...this.data.draft, ...patch }
    this.setData({
      draft,
      canConfirm: !!draft.nickname && !!draft.avatarUrl
    })
  },

  async confirmSync() {
    if (!this.data.canConfirm) {
      wx.showToast({ title: '请完成头像和昵称', icon: 'none' })
      return
    }
    try {
      await getApp().whenReady()
      const next = await persistProfile(this.data.draft)
      this.setData({
        userInfo: next,
        syncing: false,
        firstTime: false
      })
      wx.showTabBar({ animation: false }).catch(() => {})
      wx.showToast({ title: '已同步微信资料', icon: 'success' })
    } catch (err) {
      console.error('[profile] sync failed', err)
      wx.showToast({ title: '同步失败，请重试', icon: 'none' })
    }
  },

  switchPeriod(e) {
    const period = e.currentTarget.dataset.p
    this.setData({
      period,
      periodLabel: PERIOD_LABEL[period],
      pigeonedByMe: this.data.asVictim[period],
      iPigeoned: this.data.asPigeon[period]
    })
  },

  openHistory() {
    wx.switchTab({ url: '/pages/index/index' })
  },

  openYearReport() {
    wx.showToast({ title: '年底解锁 🎊', icon: 'none' })
  },

  openSettings() {
    wx.showToast({ title: '待开发', icon: 'none' })
  },

  onShareAppMessage() {
    const s = this.data.stats || {}
    return {
      title: `我在鸽子王：到场率 ${s.attendRate}%、被鸽 ${s.pigeonCount} 次`,
      path: '/pages/index/index'
    }
  }
})
