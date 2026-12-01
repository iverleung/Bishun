---
id: T-0006
title: 落地“米字格·永”App 图标与应用内视觉
status: done
owner: "Doubao/doubao"
reviewer: "Claude Code/ark-code-latest（非 Owner，提交前复核）"
depends: [T-0003]
scope:
  - docs/assets/app-icon-2026-11-23.png
  - docs/design/app-icon.md
  - ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png
  - public/icon.png
  - index.html
  - src/web/style.css
  - ios/App/App/Assets.xcassets/Splash.imageset/
  - android/app/src/main/res/drawable*/splash.png
  - android/app/src/main/res/mipmap-*/ic_launcher*.png
  - android/app/src/main/res/values/ic_launcher_background.xml
---

## 目标

将用户选定的候选 1「米字格·永」落地为 iOS、Android 与 Web 图标，并重新安装到 iPhone 供真机查看。

## 验收标准

- [x] iOS 1024×1024、无 alpha，由系统裁圆角。
- [x] Android legacy／round／adaptive foreground 全档生成，圆形图标预裁。
- [x] Web `public/icon.png` 同步替换，构建后 `dist/icon.png` 一致。
- [x] 应用页头标志改为同一图标；iOS/Android 启动图由默认 Capacitor 标识替换为图标。
- [x] XCUITest 5/5、单测 130/130、Android 构建通过。
- [x] 新图标 iPhone 真机构建成功、安装成功、启动成功。
- [x] 独立 Reviewer 复核后关闭。

## 验证

```bash
npm run build
npm test
cd android && ./gradlew assembleDebug
sips -g hasAlpha ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png
```

真机构建使用团队 `8R969W4JUL`；安装后需在桌面确认图标缓存已刷新。
