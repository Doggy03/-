const { GAME_TYPES } = require('../../utils/constants')
const { formatDate } = require('../../utils/time')
const { callFunction } = require('../../utils/cloud')
const { requestSubscribe } = require('../../utils/subscribe')

Page({
  data: {
    games: GAME_TYPES,
    today: formatDate(Date.now()),
    playerOptions: [2, 3, 4, 5, 6, 8, 10],
    form: {
      gameType: '',
      title: '',
      dateStr: '',
      timeStr: '',
      maxPlayers: 5
    },
    canSubmit: false,
    submitting: false
  },

  selectGame(e) {
    this.updateForm({ gameType: e.currentTarget.dataset.key })
  },

  updateTitle(e) {
    this.updateForm({ title: e.detail.value })
  },

  onDateChange(e) {
    this.updateForm({ dateStr: e.detail.value })
  },

  onTimeChange(e) {
    this.updateForm({ timeStr: e.detail.value })
  },

  selectPlayers(e) {
    this.updateForm({ maxPlayers: Number(e.currentTarget.dataset.n) })
  },

  updateForm(patch) {
    const form = { ...this.data.form, ...patch }
    const canSubmit = !!form.gameType && !!form.title && !!form.dateStr && !!form.timeStr
    this.setData({ form, canSubmit })
  },

  async submit() {
    if (!this.data.canSubmit || this.data.submitting) return

    const { gameType, title, dateStr, timeStr, maxPlayers } = this.data.form
    const scheduledTime = new Date(`${dateStr} ${timeStr}`).getTime()

    if (scheduledTime <= Date.now()) {
      wx.showToast({ title: '开局时间必须在未来', icon: 'none' })
      return
    }

    this.setData({ submitting: true })
    try {
      await getApp().whenReady()
      const { _id } = await callFunction('activity-create', {
        gameType, title, scheduledTime, maxPlayers
      })
      wx.showToast({ title: '已创建', icon: 'success' })
      await requestSubscribe(['activityReminder', 'disputeStart'])
      wx.redirectTo({ url: `/pages/activity/activity?id=${_id}` })
    } catch (e) {
      this.setData({ submitting: false })
    }
  }
})
