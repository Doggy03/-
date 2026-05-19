App({
  globalData: {
    userInfo: null,
    openid: '',
    // 本次启动是否已经提示过资料同步，避免每次切 tab 都弹
    profileNudged: false,
    // TODO 把这里换成你的云开发环境 ID（开发者工具 -> 云开发 -> 设置 -> 环境 ID）
    cloudEnv: 'cloud1-d7gf104hibd7b25ac'
  },

  onLaunch() {
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力')
      return
    }

    wx.cloud.init({
      env: this.globalData.cloudEnv || undefined,
      traceUser: true
    })

    this.loginPromise = this._doLogin()
    this._enforceProfile()
  },

  _enforceProfile() {
    const cached = wx.getStorageSync('userInfo') || {}
    if (!cached.nickname || !cached.avatarUrl) {
      wx.switchTab({ url: '/pages/profile/profile' })
    }
  },

  _doLogin() {
    const cached = wx.getStorageSync('userInfo') || {}
    return wx.cloud.callFunction({
      name: 'login',
      data: {
        nickname: cached.nickname || undefined,
        avatarUrl: cached.avatarUrl || undefined
      }
    }).then(res => {
      const result = res.result || {}
      if (result.code !== 0 || !result.data) {
        throw new Error(result.message || '登录失败')
      }
      this.globalData.openid = result.data.openid
      this.globalData.userInfo = cached
      console.log('[login] openid:', result.data.openid, 'isNew:', result.data.isNew)
      return result.data
    }).catch(err => {
      console.error('[login] failed:', err)
      // 静默失败，避免冷启动就 toast；调用方需要 openid 时会再处理
    })
  },

  // 页面在使用 openid 前可以 await app.whenReady()
  whenReady() {
    return this.loginPromise || Promise.resolve()
  }
})
