# App 图标

- 选定日期：2026-11-23
- 选定方案：候选 1「米字格 · 永」
- 母版：`docs/assets/app-icon-2026-11-23.png`（1024×1024，RGB，无透明通道）
- 理由：练字语义最直接，家长和孩子都能一眼认出；米字格与“永”字八法本身是汉字书写教学的通用符号。

## 落地规则

- iOS：`AppIcon-512@2x.png` 为 1024×1024 全出血方形，由系统裁圆角；不得带 alpha。
- Android：`ic_launcher*` 提供 48/72/96/144/192 五档；`ic_launcher_round` 预先裁圆；`ic_launcher_foreground` 提供 108/162/216/324/432，由 adaptive icon 遮罩裁切。
- Web：`public/icon.png` 为 1024 方形。
- 应用内：页头标志使用同一 `icon.png`（36×36，圆角 10px）；iOS/Android 启动图居中展示同一图标，底色 `#f6f7f3`。
- 纸底主色 `#F0ECE4` 用于 Android adaptive background，与图标纸面一致。

## 注意

- 图标由图像生成模型产出后人工选用，笔画可读性已在 60px 桌面尺寸检查；若后续改字或改配色，必须重新检查小尺寸可读性与 Android 圆形遮罩裁切。
- 不做圆角的 iOS 源图；圆角由系统完成，避免双重圆角。
