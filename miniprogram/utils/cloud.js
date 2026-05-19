const callFunction = (name, data) => {
  return wx.cloud.callFunction({ name, data })
    .then(res => {
      const result = res.result || {}
      if (result.code !== undefined && result.code !== 0) {
        throw new Error(result.message || `${name} 失败`)
      }
      return result.data !== undefined ? result.data : result
    })
    .catch(err => {
      console.error(`[cloud] ${name} failed:`, err)
      wx.showToast({ title: err.message || '网络错误', icon: 'none' })
      throw err
    })
}

const db = () => wx.cloud.database()

const _ = () => wx.cloud.database().command

module.exports = { callFunction, db, _ }
