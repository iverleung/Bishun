# 字符能力目标字数据源核验（2026-11-25）

任务：`T-0008` 阶段 2，目标字 `學` / `體`。

## 结论

| 目标字 | 笔画名来源 | 状态 | 说明 |
|---|---|---|---|
| `學` | `cnchar-trad@3.2.6`（MIT） | provisional | 16/16 位；索引 12/13 原始候选为 `横撇\|横钩`，按当前字形 medians 的长横折钩走向择定 `横钩`。 |
| `體` | 臺灣標準 23 畫（10 畫骨 + 13 畫豊） | provisional | `cnchar-trad` 只给 22 畫大陸標準，不能逐位對齊當前 23 畫字形；改以部件標準名稱逐位對齊 medians，未直接搬運任何筆順動畫或教材文字。 |
| `學` 讀音 | 教育部《重編國語辭典修訂本》2021 | provisional | `xué`，單值。 |
| `體` 讀音 | 教育部《重編國語辭典修訂本》2021 | provisional | `tǐ`，單值；該辭典條目同時標示「骨部-13畫-共23畫」。 |

## 为什么不能直接把 `cnchar-trad` 用于 `體`

- `cnchar-trad@3.2.6` 对 `體` 返回 22 位名稱，当前字形为 23 畫，逐位對齊會錯位。
- 22 畫是大陆规范字形；臺灣標準與教育部辭典均為 23 畫，當前 `hanzi-writer` 字形也是 23 畫。
- 因此 `體` 不能聲稱「直接來自數據集」，只能作為逐位人工/規則對齊的 provisional 覆蓋層，待獨立評審後才可考慮 verified。

## 授權與邊界

- `cnchar-trad` 與 `cnchar-order` 均為 MIT；只用於 `學` 的逐位名稱候選。
- 教育部《重編國語辭典修訂本》與《國字標準字體筆順學習網》只取事實性讀音、畫數與部件名稱，不複製筆順動畫、圖片或教材全文。
- 臺灣教育部筆順網的動畫/全筆順提示為 CC BY-NC-ND 3.0，本輪未批量搬運，也未作為覆蓋層數據源。
- 所有新增名稱與讀音維持 `provisional`，音頻維持 `pending-listening`；不宣稱教學審核或規範審核。

## 复核依据

- `cnchar-trad@3.2.6`：`npm view cnchar-trad version license`，`cnchar.stroke('學','order','name')`。
- `學` 字形：`public/characters/2.0.1/學.json`，16 畫，哈希 `ab2653b570880be03085a81bb599d9ee47b34d75821474c900bb93f7f5afd60a`。
- `體` 字形：`public/characters/2.0.1/體.json`，23 畫，哈希 `46a486c2d922bf9f417573b5d9b5b8a54f8fc85005b925e313851d416395ecb1`。
- `體` 讀音：教育部《重編國語辭典修訂本》2021，<https://dict.revised.moe.edu.tw/dictView.jsp?ID=2652&la=0&powerMode=0>。
- `學` 讀音：教育部《重編國語辭典修訂本》2021，<https://dict.revised.moe.edu.tw/dictView.jsp?ID=7352&la=0&powerMode=0>。
- 教育部《國字標準字體筆順學習網》版權說明：<https://stroke-order.learningweb.moe.edu.tw/page.jsp?ID=52&la=0>。
- `骨` 10 畫與第三畫豎、第四畫橫：漢典康熙筆畫 10，<https://www.zdic.net/hant/%E9%AA%A8>，並與 `體` 索引 0–9 medians 逐位核對。
- `豊` 13 畫逐位名稱：<https://bishun.hao86.com/4197__bishun.html>，並與 `體` 索引 10–22 medians 逐位核對。

## 遗留风险

- `體` 的 23 位名稱是部件標準組合，不是單一機器可讀數據集；獨立 Reviewer 必須逐位核對字形 medians 與名稱，不能只跑 schema。
- `學` 索引 12/13 的 `横钩` 是形狀判定，若後續有權威逐筆名稱數據集，應替換為直接來源並保留 diff。
- 兩字音頻均只完成可解析性與待聽審核，尚未做人工聽審。
