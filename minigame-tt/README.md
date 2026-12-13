# 色彩坠落 · 抖音小游戏

由 H5 版同步而来（**不含对战模式**）。

## 打开方式

1. 安装 [抖音开发者工具](https://developer.open-douyin.com/docs/resource/zh-CN/mini-app/develop/dev-tools/developer-instrument/download/developer-instrument-update-and-download)
2. 在仓库根目录执行：`bash scripts/sync-minigame.sh`
3. 导入本目录 `minigame-tt`（类型选 **小游戏**）
4. 填入抖音小游戏 AppID

## 说明

- 入口：`game.js` → `js/mg-boot.js`
- UI 为 Canvas 轻量壳，核心玩法与微信小游戏共用同一套逻辑
- 可用 `douyinide open-project-window --path <本目录绝对路径> --type microgame -c Cursor` 打开
