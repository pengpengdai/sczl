# 色彩坠落 · 微信小游戏

由 H5 版同步而来（**不含对战模式**）。

## 打开方式

1. 安装 [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)
2. 在仓库根目录执行：`bash scripts/sync-minigame.sh`
3. 导入本目录 `minigame-wx`
4. 编译类型选择 **小游戏**，填入你的 AppID（或继续用测试号）

## 说明

- 入口：`game.js` → `js/mg-boot.js`
- UI 为 Canvas 轻量壳（`js/mg-ui.js`），玩法逻辑复用 `js/game.js`
- 发布前请在微信公众平台配置合法域名、类目与资质
