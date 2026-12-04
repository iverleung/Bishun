#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASELINE_PATH, readBaseline, root } from './lib.mjs';

const OUTPUT_PATH = path.join(root, '../docs/验收记录/trad-stroke-review-queue.json');

// 显式优先表就是繁体分类依据；不根据基线缺名情况反推“常用”或繁简类别。
export const COMMON_TRADITIONAL = Object.freeze([...new Set(Array.from(
    '愛語書門馬魚車東飛雲電龍龜鬱簡筆學體膽鳥長風國說時來會對學這們為過發後裡麼沒動開現當進點業將間問從實軍無與機應戰頭體見產製給兒原聲員論義幾認變總電結務場計資區隊馬聽達強難權設記類據邊規萬覺術領傳師觀讓識導爭運飛風聯濟親議證轉準遠臺單羅愛擊連調團價黨華級離請際復線滿視須寫稱歷醫專費盡較語僅選紅響雖參眾構節維劃敵陳態護興驗責營夠續講緊黃絕黃絕奇母項紀採舉殺蘇訴細願錢網熱屬職樂剛獨彈錯蘭試腦預陽繼驚傷藥險陸習勞環歡獲負雲龍樹層漢簡靜靈協佔勝階審堅媽劉讀壓銀買養懷執亂幫歲優鐵稅藝陣腳塊頓島戶評寶釋顧貨歐聞壞討麗監臨艦魚雜灣減測敗夢劍漸貴槍樓縣畫遺謝魯慮銷鐘詩趕劇損舊錄葉鄉歸飯額順輸搖脫補謂療澤滅筆鮮詞聖擇尋廠諾奧載宮陰園謀孫頂鎮練爺館礎寧紙諸訓莊絲戲'
))]);

const unicode = character => `U+${character.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
const localDate = () => {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
};

export function buildTradQueue(baseline, generatedAt = localDate()) {
    if (!baseline?.characters || typeof baseline.characters !== 'object' || Array.isArray(baseline.characters)) {
        throw new Error('候选队列需要包含 characters 的字符能力基线');
    }
    const queue = [];
    const notInGlyphBaseline = [];
    for (let priority = 0; priority < COMMON_TRADITIONAL.length; priority += 1) {
        const character = COMMON_TRADITIONAL[priority];
        const record = baseline.characters[character];
        if (!record) {
            notInGlyphBaseline.push(character);
            continue;
        }
        if (record.strokeAvailability !== 'unresolved' && record.strokeAvailability !== 'partial') continue;
        const missingStrokeIndices = record.strokeDetails
            .filter(detail => detail.name == null)
            .map(detail => detail.index);
        queue.push({
            character,
            unicode: unicode(character),
            priority: priority + 1,
            strokeCount: record.strokeCount,
            strokeAvailability: record.strokeAvailability,
            readingAvailability: record.readingState,
            missingStrokeIndices,
            review: 'pending',
            reviewScope: ['manual-stroke-source', 'glyph-medians-index-alignment'],
        });
    }
    return {
        schemaVersion: 1,
        generatedAt,
        source: {
            baseline: 'docs/验收记录/character-capabilities-baseline-20261124.json.gz',
            priorityList: 'built-in-common-traditional-v1',
            classification: 'explicit-built-in-traditional-list',
        },
        summary: {
            priorityCharacters: COMMON_TRADITIONAL.length,
            queued: queue.length,
            unresolved: queue.filter(item => item.strokeAvailability === 'unresolved').length,
            partial: queue.filter(item => item.strokeAvailability === 'partial').length,
            missingStrokeSlots: queue.reduce((total, item) => total + item.missingStrokeIndices.length, 0),
            readingResolved: queue.filter(item => item.readingAvailability === 'resolved').length,
            readingUnresolved: queue.filter(item => item.readingAvailability === 'unresolved').length,
            notInGlyphBaseline: notInGlyphBaseline.length,
        },
        notInGlyphBaseline,
        queue,
    };
}

export function writeTradQueue(result, destination = OUTPUT_PATH) {
    fs.writeFileSync(destination, `${JSON.stringify(result, null, 2)}\n`);
    return destination;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const result = buildTradQueue(readBaseline(BASELINE_PATH));
    writeTradQueue(result);
    console.log(`✅ 繁体笔画待复核候选队列：${result.summary.queued} 字（unresolved ${result.summary.unresolved} / partial ${result.summary.partial}），缺名 ${result.summary.missingStrokeSlots} 笔`);
    console.log(`输出：${path.relative(root, OUTPUT_PATH)}；未修改公开覆盖层`);
}
