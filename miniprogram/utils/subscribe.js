// 微信订阅消息封装
//
// 使用前请在「微信公众平台 → 订阅消息」后台开通能力，添加以下模板，
// 然后把模板 ID 填到 NOTIFY_TEMPLATES。模板 ID 为空时所有发送/请求都会静默跳过。
//
// 后端（cloudfunctions/cron-advance/index.js）也维护了一份模板 ID，记得同步。
const NOTIFY_TEMPLATES = {
  // 开局前提醒：进入 locked 阶段时发给所有参与者
  activityReminder: '',
  // 判定开始：进入 disputing 阶段时发给所有参与者
  disputeStart: ''
}

// 一次性订阅授权请求 —— 静默失败（用户拒绝、未开通、未配置模板）
const requestSubscribe = (keys) => {
  const tmplIds = keys.map(k => NOTIFY_TEMPLATES[k]).filter(Boolean)
  if (tmplIds.length === 0) return Promise.resolve()
  return new Promise((resolve) => {
    wx.requestSubscribeMessage({
      tmplIds,
      success: () => resolve(),
      fail: () => resolve()
    })
  })
}

module.exports = { NOTIFY_TEMPLATES, requestSubscribe }
