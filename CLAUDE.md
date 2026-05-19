# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概览

微信小程序 **鸽子王 (pigeon-king)** —— 基于微信云开发的组局 / 防"放鸽子"应用。AppID 见 `project.config.json` (`wxa29009a2c3c44ad4`)，基础库 3.5.0。

- `miniprogram/` —— 小程序前端（`miniprogramRoot`）
- `cloudfunctions/` —— 云函数（`cloudfunctionRoot`），每个子目录是一个独立函数，含 `package.json` 与 `wx-server-sdk` 依赖

## 开发流程

本项目**没有 npm script、构建器或测试框架**，全部依赖微信开发者工具：

- **运行 / 调试**：用微信开发者工具打开仓库根目录（自动识别 `project.config.json`）。
- **云函数部署**：在开发者工具中右键 `cloudfunctions/<name>` → "上传并部署：云端安装依赖"。本地 `node_modules/` 不会提交（`.gitignore` 已排除）。
- **首次运行必须配置云环境 ID**：编辑 `miniprogram/app.js` 中 `globalData.cloudEnv`（开发者工具 → 云开发 → 设置 → 环境 ID）。否则 `wx.cloud.init` 使用默认环境会导致云函数调用失败。
- `project.private.config.json` 是个人配置，不入库。

## 架构要点

### 启动 & 登录
`app.js` 在 `onLaunch` 调用 `login` 云函数（基于 `cloud.getWXContext().OPENID` upsert `users` 集合），并把 Promise 暴露为 `app.whenReady()`。**任何依赖 `openid` 的页面 / 操作必须 `await getApp().whenReady()`**，否则可能拿到空字符串。

### 云调用封装
统一通过 `miniprogram/utils/cloud.js` 的 `callFunction(name, data)`：
- 约定云函数返回 `{ code, data, message }`，`code !== 0` 抛错并 `wx.showToast`。
- 直接返回 `result.data`，调用方拿到的就是业务数据，不需要再解 `res.result`。
- 新写云函数时遵循同一返回结构，否则封装的错误处理会失效。

### 云函数清单

| 函数 | 入参 | 说明 |
|---|---|---|
| `login` | `{ nickname?, avatarUrl? }` | upsert users，首次写入 |
| `activity-create` | `{ gameType, title, scheduledTime, maxPlayers }` | 创建开局，发起人自动加入 |
| `activity-list` | `{ tab: 'active'\|'history'\|'mine' }` | 列表，按 tab 过滤 |
| `activity-detail` | `{ id }` | **状态推进入口**：每次调用都按时间推进 status，必要时触发结算 |
| `activity-join` | `{ id }` | 招募阶段加入 |
| `activity-leave` | `{ id }` | 招募阶段退出（发起人除外） |
| `activity-rsvp` | `{ id, status }` | locked / gathering 阶段表态 |
| `activity-checkin` | `{ id }` | gathering 阶段签到 |
| `activity-dispute` | `{ id, targetOpenids[] }` | disputing 阶段发起质疑（发起人自动算 1 票附议） |
| `activity-endorse` | `{ disputeId }` | disputing 阶段附议他人质疑 |
| `pigeon-stats` | `{}` | 本周/本月/本年"谁鸽了我"聚合 |

**没有定时器**：状态机推进 + 结算都搭在 `activity-detail` 里 lazy 执行（每次拉详情时跑一遍 `advance()`）。意味着如果一个活动从来没人打开过详情，它的状态就不会前进；列表页只展示静态 status 字段。如果后期需要后台主动结算，再加 `cloud.scheduledTrigger` 定时调用即可。

**结算逻辑**：`disputes` 集合里每条 pending dispute，按 **(总参与者 − 该 dispute 被指控人数) 过半** 判定 confirmed / rejected。confirmed 的 target 全部写入 `pigeon_records`（每人一条，victims = 所有非鸽参与者）。

### 业务状态机（核心）
`miniprogram/utils/constants.js` 定义了**活动生命周期**，所有页面逻辑围绕它展开：

```
recruiting → locked → gathering → disputing → finished
  招募中     已锁席    集合中     判定中      已结算
```

并附带：
- `RSVP_STATUS`（coming / late / pigeon）—— 倒计时阶段表态
- `DISPUTE_STATUS`（pending / confirmed / rejected）—— 异议流程
- `TIME_WINDOWS` —— 签到窗口：开局前 3min + 开局后 3min（共 6min）；判定期 5min

**判鸽机制（核心差异点）**：`disputing` 阶段，发起人勾选"谁鸽了"（可多选），其他参与者附议；当附议人数达到 **(总参与者 − 被指控者) 的过半数** 时坐实，写入 `pigeon_records`。没有独立"申诉/投票"环节；没有"半鸽"。如果 `gathering` 结束时全员签到且无人发起异议 → 直接 `finished` + 趣味文案。

修改业务逻辑前先读这个文件；新增状态 / 阶段需同步更新 `STATUS_LABELS`、相关页面渲染、以及云函数中的状态校验。

### 数据库约定
云数据库 schemaless，但 `miniprogram/utils/schema.js` 是**所有 collection 字段的事实文档**。当前 collections：`users`、`activities`、`pigeon_records`、`disputes`。改动数据结构时同步更新此文件。

`activities.participants` 是内嵌数组（每人含 `rsvpStatus`、`checkedIn`、`verdict` 等），不是独立 collection —— 这是有意为之以减少 join，写云函数时直接操作数组。

`disputes.targetOpenids` 是字符串数组（一次质疑可指控多人），`disputes.endorsements` 是附议名单（不是投票，没有反对票）。

### 游戏类型 & 图标
`GAME_TYPES` 一共 8 项：3 个手游（王者/和平/三角洲）+ 3 个 PC 游戏（LOL/CS2/无畏契约）+ 其他 + 线下。每项含 `key`、`label`、`emoji`（fallback）和 `icon`（指向 `/images/games/<key>.png`）。新增游戏时：1）改 `constants.js`，2）改 `cloudfunctions/activity-create/index.js` 的 `VALID_GAMES` 白名单，3）放对应 PNG 到 `miniprogram/images/games/`（命名见该目录 README）。

### 页面结构
`miniprogram/app.json` 注册了 4 个页面，2 个进 tabBar：
- tabBar：`index`（开局列表）、`profile`（我的，含鸽账 + 分享卡片）
- 详情页：`create`（创建开局）、`activity`（开局详情，状态机主舞台）

**没有"车队"概念**：用户自己拉群，发起人通过分享链接邀请，不需要平台预设固定圈子。

## 约定

- 业务文案（toast、label、注释）使用中文；标识符 / 函数名英文。
- 时间一律存毫秒时间戳（`Date.now()`），展示时走 `utils/time.js`。
- 缩进 2 空格（见 `project.config.json.editorSetting`）。
