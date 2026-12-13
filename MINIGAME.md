# 小游戏转换说明

已将 H5「色彩坠落」拆出微信 / 抖音小游戏工程，并**移除对战模式**。

## 目录

| 路径 | 用途 |
|------|------|
| `game/` | H5 网页版（GitHub Pages） |
| `minigame-wx/` | 微信小游戏工程 |
| `minigame-tt/` | 抖音小游戏工程 |
| `scripts/sync-minigame.sh` | 从 `game/` 同步资源与逻辑到两端 |

## 同步

每次改完 H5 逻辑后执行：

```bash
bash scripts/sync-minigame.sh
```

## 开发者工具

- 微信：导入 `minigame-wx`，编译类型「小游戏」
- 抖音：导入 `minigame-tt`，类型「小游戏 / microgame」

请把各自 `project.config.json` 里的 `appid` 换成你的正式 AppID。

## 架构差异

小游戏没有 DOM，因此：

- 玩法：复用 `js/game.js` / `render.js` / `levels.js` 等
- 界面：使用 `js/mg-ui.js` Canvas UI（主页 / 关卡 / 商店 / 对局操作）
- 存储：`js/platform.js` 自动走 `wx` / `tt` / `localStorage`
