# 游戏图标资源

放在这里的 PNG 文件命名必须严格对齐 `miniprogram/utils/constants.js` 里的 `GAME_TYPES[].key`：

| 文件名 | 游戏 | 建议来源 |
|---|---|---|
| `honor_of_kings.png` | 王者荣耀 | https://pvp.qq.com 官网下载 logo / 应用商店截图 |
| `peace_elite.png`    | 和平精英 | https://gp.qq.com |
| `delta_force.png`    | 三角洲行动 | https://df.qq.com |
| `lol.png`            | 英雄联盟 | https://lol.qq.com |
| `cs2.png`            | CS2      | https://www.counter-strike.net |
| `valorant.png`       | 无畏契约 | https://wmqy.qq.com |
| `other_game.png`     | 其他游戏 | 自定义占位（手柄/电竞素材）|
| `offline.png`        | 线下聚会 | 自定义占位（啤酒杯/桌椅素材）|

## 规格建议
- 正方形，边长 256px+（小程序会按 `aspectFit` 缩放）
- PNG 透明背景或圆角白底
- 单文件 < 30KB，控制小程序包体积

## 注意版权
游戏官方 logo 受版权保护。仅作内部测试 / 个人项目自用通常可接受，**对外发布请走官方授权或换成原创占位图**。
