const formatRelative = (timestamp) => {
  const now = Date.now()
  const diff = timestamp - now
  const absDiff = Math.abs(diff)

  if (absDiff < 60 * 1000) return diff > 0 ? '即将开始' : '刚刚'

  const minutes = Math.floor(absDiff / (60 * 1000))
  if (minutes < 60) return diff > 0 ? `${minutes} 分钟后` : `${minutes} 分钟前`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return diff > 0 ? `${hours} 小时后` : `${hours} 小时前`

  const days = Math.floor(hours / 24)
  if (days < 7) return diff > 0 ? `${days} 天后` : `${days} 天前`

  return formatDate(timestamp)
}

const formatDate = (timestamp) => {
  const d = new Date(timestamp)
  const Y = d.getFullYear()
  const M = String(d.getMonth() + 1).padStart(2, '0')
  const D = String(d.getDate()).padStart(2, '0')
  return `${Y}-${M}-${D}`
}

const formatDateTime = (timestamp) => {
  const d = new Date(timestamp)
  const M = String(d.getMonth() + 1).padStart(2, '0')
  const D = String(d.getDate()).padStart(2, '0')
  const h = String(d.getHours()).padStart(2, '0')
  const m = String(d.getMinutes()).padStart(2, '0')
  return `${M}-${D} ${h}:${m}`
}

const formatCountdown = (timestamp) => {
  const diff = timestamp - Date.now()
  if (diff <= 0) return '已开始'
  const minutes = Math.floor(diff / (60 * 1000))
  if (minutes < 60) return `还有 ${minutes} 分钟`
  const hours = Math.floor(minutes / 60)
  const remainMinutes = minutes % 60
  if (hours < 24) return `还有 ${hours} 小时 ${remainMinutes} 分`
  const days = Math.floor(hours / 24)
  return `还有 ${days} 天`
}

module.exports = { formatRelative, formatDate, formatDateTime, formatCountdown }
