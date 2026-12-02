# ADR-0001：Capacitor 本地壳与原生加密音频

- 状态：已采纳
- 日期：2026-11-19
- 提出者：Claude Code/ark-code-latest
- 批准：用户明确确认按推荐范围开始实施

## 背景与问题陈述

现有 Web 可复用，但明文音频随 Capacitor public 资源打包会被直接解压。用户要求 App 不含录音、完全离线，并把内置音频防提取作为发布阻断条件。

## 备选方案权衡

### 方案 A：WebView 中解密

- 优点：改动小。
- 缺点：JS 和调试器可导出明文 ArrayBuffer，不满足硬边界。
- 证据等级：E2，当前 StrokeAudio 解码链路。

### 方案 B：Capacitor 原生插件解密播放

- 优点：安装包无明文音频，JS 不接触解密字节，可复用现有播放控制。
- 缺点：需要 iOS／Android 原生适配；不能防止专业内存逆向。
- 证据等级：E2，平台能力边界；E4，实际端性能待 Pilot。

### 方案 C：服务端下钥

- 优点：授权与吊销能力更强。
- 缺点：违反当前无账号、完全离线约束。
- 证据等级：E3。

## 决策结论

采用方案 B。每段资源使用 AES-256-GCM 随机 nonce 加密；原生读取、认证、内存解密和播放。iOS 优先验证 AVAudioPlayer(data:)，Android使用内存数据源。JS 仅传资源 ID 和会话指令，不提供明文 URL、临时文件或字节接口。原生插件不可用时音频明确失败，禁止 Web Audio 明文回退。

离线设备最终仍需可恢复内容密钥。密钥仅在原生侧分段保护，并在可用时使用 Keychain／Keystore；不把该措施描述为绝对安全。内容密钥不得以明文写入 JS、JSON、日志或仓库。

## 影响评估与后续任务

- T-0003 建立壳、少量加密资源和原生 Pilot。
- 后续全量音频、录音不在范围内；现有 Web record/ 独立保留。
- 原生安全变更须经独立 Reviewer 评审后提交。

## 实现勘误／后续修订（2026-12-02）

原正文关于“在可用时使用 Keychain／Keystore”的描述未在当前离线实现中落地。当前两端均使用随构建生成、仅保存在原生侧且被 Git 忽略的分段混淆材料；iOS 在 Swift 中重组，Android 在 T-0020 中移至 `libnative_audio_key.so` 重组。Android Release 同时启用 R8 与资源压缩，固定 NDK／CMake 和 ABI，并使用显式 `RegisterNatives` 绑定；这些措施只提高静态提取成本，不是硬件密钥托管，也不承诺抵御专业逆向、动态 Hook 或内存 dump。

两端在播放器停止并释放后，对仍由插件持有的明文播放缓冲区做非阻断 best-effort 清零，并清理临时密钥／密文数组。Java 密码提供者、`SecretKeySpec`、`Cipher`、Swift／CryptoKit 内部副本与 GC 生命周期不受插件完全控制，因此不宣称清除所有副本。全库仍共用同一 AES-256-GCM 内容密钥与 `nonce(12) || tag(16) || ciphertext` 封装，未实施 per-file 密钥派生；JS 桥接仍只传资源 ID，失败时不回退 Web Audio 明文播放。

构建门禁现覆盖 `dist-app`、两端同步后的 `public`、生成密钥源 ignore 状态，以及最终 APK／IPA 的排除目录、明文音频、catalog ID／数量／长度；Android APK 还检查预期 ABI 的 stripped 密钥库。工作区构建与归档检查不等同于真机播放验收。
