import test from 'node:test';
import assert from 'node:assert/strict';
import { characterReadingCandidates, fallbackReadingCandidates } from '../src/web/character-info.js';
import { validateReadingCatalog } from '../tools/character-capabilities/check-readings.mjs';

test('readings fallback upgrades to v1.8.0 while retaining every existing character', () => {
    const { catalog, count } = validateReadingCatalog();
    assert.equal(count, 919);
    assert.equal(catalog.schemaVersion, 1);
    assert.equal(catalog.version, '1.8.0');
    assert.equal(catalog.source, 'canonical-example');
    assert.equal(catalog.review, 'provisional');
    assert.equal(catalog.entries['膽'], 'dǎn');
    assert.equal(catalog.entries['侷'], 'jú');
    assert.equal(catalog.entries['學'], 'xué');
    assert.equal(catalog.entries['體'], 'tǐ');
    assert.deepEqual(catalog.entries['鳥'], ['niǎo', 'diǎo']);
    assert.deepEqual(catalog.entries['長'], ['cháng', 'zhǎng']);
    assert.deepEqual(catalog.entries['風'], ['fēng', 'fěng', 'fèng']);
});

test('readings fallback preserves candidate order and per-candidate sources', () => {
    assert.deepEqual(characterReadingCandidates('膽'), [{ value: 'dǎn', source: 'canonical-example' }]);
    assert.deepEqual(characterReadingCandidates('侷'), [{ value: 'jú', source: 'canonical-example' }]);
    assert.deepEqual(characterReadingCandidates('學'), [{ value: 'xué', source: 'moe-2021' }]);
    assert.deepEqual(characterReadingCandidates('體'), [{ value: 'tǐ', source: 'moe-2021' }]);
    assert.deepEqual(characterReadingCandidates('鳥'), [
        { value: 'niǎo', source: 'moe-2021' },
        { value: 'diǎo', source: 'canonical-example' },
    ]);
    assert.deepEqual(characterReadingCandidates('長'), [
        { value: 'cháng', source: 'moe-2021' },
        { value: 'zhǎng', source: 'canonical-example' },
    ]);
    assert.deepEqual(characterReadingCandidates('風'), [
        { value: 'fēng', source: 'moe-2021' },
        { value: 'fěng', source: 'canonical-example' },
        { value: 'fèng', source: 'moe-2021' },
    ]);
});

test('new common traditional readings are single values with a verifiable provisional source', () => {
    const { catalog } = validateReadingCatalog();
    const additions = {
        '愛': 'ài', '語': 'yǔ', '書': 'shū', '門': 'mén',
        '馬': 'mǎ', '魚': 'yú', '車': 'chē', '東': 'dōng',
        '飛': 'fēi', '雲': 'yún', '電': 'diàn', '龍': 'lóng',
        '龜': 'guī', '鬱': 'yù', '簡': 'jiǎn', '筆': 'bǐ',
    };
    for (const [character, reading] of Object.entries(additions)) {
        assert.equal(catalog.entries[character], reading);
        assert.equal(catalog.entrySources[character], 'moe-2021');
        assert.deepEqual(characterReadingCandidates(character), [{ value: reading, source: 'moe-2021' }]);
    }
});

test('T-0014 resolves exactly the 18 previously unresolved batch 2 readings with complete common polyphones', () => {
    const { catalog } = validateReadingCatalog();
    const additions = {
        '時': ['shí'], '來': ['lái'], '會': ['huì', 'kuài'], '裡': ['lǐ'],
        '現': ['xiàn'], '進': ['jìn'], '點': ['diǎn'], '業': ['yè'],
        '將': ['jiāng', 'jiàng', 'qiāng'], '間': ['jiān', 'jiàn'],
        '從': ['cóng', 'zòng'], '實': ['shí'], '軍': ['jūn'],
        '無': ['wú', 'mó'], '與': ['yǔ', 'yù', 'yú'], '機': ['jī'],
        '應': ['yīng', 'yìng'], '戰': ['zhàn'],
    };
    for (const [character, readings] of Object.entries(additions)) {
        const stored = catalog.entries[character];
        assert.deepEqual(Array.isArray(stored) ? stored : [stored], readings, character);
        assert.equal(catalog.entrySources[character], 'moe-2021', character);
        assert.deepEqual(characterReadingCandidates(character), readings.map(value => ({ value, source: 'moe-2021' })), character);
    }
    for (const character of Array.from('說時來會對這們發後裡麼沒動開現當進點業將間問從實軍無與機應戰')) {
        assert.ok(characterReadingCandidates(character).length > 0, `${character} 必须有读音`);
    }
});

test('T-0015 resolves exactly the 33 previously unresolved batch 3 readings with complete common polyphones', () => {
    const { catalog } = validateReadingCatalog();
    const additions = {
        '頭': ['tóu'], '見': ['jiàn', 'xiàn'], '兒': ['ér'], '聲': ['shēng'],
        '員': ['yuán', 'yún', 'yùn'], '義': ['yì'], '幾': ['jī', 'jǐ'], '認': ['rèn'],
        '變': ['biàn'], '總': ['zǒng'], '結': ['jié', 'jiē'], '場': ['chǎng', 'cháng'],
        '計': ['jì'], '資': ['zī'], '區': ['qū', 'ōu'], '隊': ['duì', 'zhuì'],
        '聽': ['tīng', 'tìng'], '達': ['dá', 'tà'], '強': ['qiáng', 'qiǎng', 'jiàng'],
        '設': ['shè'], '記': ['jì'], '類': ['lèi'], '據': ['jù', 'jū'], '規': ['guī'],
        '覺': ['jué', 'jiào'], '術': ['shù', 'zhú'], '師': ['shī'], '識': ['shí', 'zhì'],
        '導': ['dǎo'], '爭': ['zhēng'], '運': ['yùn'], '聯': ['lián'], '濟': ['jì', 'jǐ'],
    };
    assert.equal(Object.keys(additions).length, 33);
    assert.equal(Object.values(additions).flat().length, 50);
    for (const [character, readings] of Object.entries(additions)) {
        const stored = catalog.entries[character];
        assert.deepEqual(Array.isArray(stored) ? stored : [stored], readings, character);
        assert.equal(catalog.entrySources[character], 'moe-2021', character);
        assert.deepEqual(characterReadingCandidates(character), readings.map(value => ({ value, source: 'moe-2021' })), character);
    }
    for (const character of Array.from('頭見給兒聲員論義幾認變總結場計資區隊聽達強難設記類據邊規覺術領傳師讓識導爭運聯濟')) {
        assert.ok(characterReadingCandidates(character).length > 0, `${character} 必须有读音`);
    }
});

test('T-0016 resolves exactly the 38 previously unresolved batch 4 readings with complete common polyphones', () => {
    const { catalog } = validateReadingCatalog();
    const additions = {
        '親': ['qīn', 'qìng'], '議': ['yì'], '證': ['zhèng'],
        '轉': ['zhuǎn', 'zhuàn', 'zhuǎi'], '單': ['dān', 'shàn', 'chán'],
        '羅': ['luó'], '擊': ['jī'], '連': ['lián'], '調': ['tiáo', 'diào'],
        '團': ['tuán'], '價': ['jià', 'jie'], '級': ['jí'], '離': ['lí'],
        '請': ['qǐng'], '際': ['jì'], '線': ['xiàn'], '滿': ['mǎn'],
        '視': ['shì'], '須': ['xū'], '醫': ['yī'], '費': ['fèi'],
        '盡': ['jìn', 'jǐn'], '較': ['jiào'], '僅': ['jǐn', 'jìn'],
        '選': ['xuǎn'], '紅': ['hóng', 'gōng'], '雖': ['suī'], '眾': ['zhòng'],
        '構': ['gòu'], '節': ['jié', 'jiē'], '維': ['wéi'], '敵': ['dí'],
        '陳': ['chén'], '興': ['xīng', 'xìng'], '驗': ['yàn'],
        '責': ['zé', 'zhài'], '營': ['yíng'], '續': ['xù'],
    };
    assert.equal(Object.keys(additions).length, 38);
    assert.equal(Object.values(additions).flat().length, 51);
    for (const [character, readings] of Object.entries(additions)) {
        const stored = catalog.entries[character];
        assert.deepEqual(Array.isArray(stored) ? stored : [stored], readings, character);
        assert.equal(catalog.entrySources[character], 'moe-2021', character);
        assert.deepEqual(characterReadingCandidates(character), readings.map(value => ({ value, source: 'moe-2021' })), character);
    }
    for (const character of Array.from('親議證轉準遠單羅擊連調團價黨級離請際復線滿視須寫稱醫專費盡較僅選紅響雖參眾構節維劃敵陳態興驗責營夠續')) {
        assert.ok(characterReadingCandidates(character).length > 0, `${character} 必须有读音`);
    }
});

test('T-0017 resolves exactly the 42 previously unresolved batch 5 readings with complete common polyphones', () => {
    const { catalog } = validateReadingCatalog();
    const additions = {
        '講': ['jiǎng'], '緊': ['jǐn'], '黃': ['huáng'], '絕': ['jué'],
        '項': ['xiàng'], '紀': ['jì', 'jǐ'], '舉': ['jǔ'], '訴': ['sù'],
        '細': ['xì'], '願': ['yuàn'], '錢': ['qián'], '屬': ['shǔ', 'zhǔ'],
        '職': ['zhí'], '樂': ['lè', 'yuè', 'yào', 'lào'], '獨': ['dú'],
        '彈': ['dàn', 'tán'], '錯': ['cuò'], '試': ['shì'], '預': ['yù'],
        '陽': ['yáng'], '繼': ['jì'], '險': ['xiǎn'], '陸': ['lù', 'liù'],
        '習': ['xí'], '勞': ['láo', 'lào'], '環': ['huán'], '負': ['fù'],
        '樹': ['shù'], '漢': ['hàn'], '靜': ['jìng'], '靈': ['líng'],
        '階': ['jiē'], '審': ['shěn'], '堅': ['jiān'], '讀': ['dú', 'dòu'],
        '壓': ['yā', 'yà'], '銀': ['yín'], '執': ['zhí'], '鐵': ['tiě'],
        '陣': ['zhèn'], '腳': ['jiǎo', 'jué'], '頓': ['dùn', 'dú'],
    };
    assert.equal(Object.keys(additions).length, 42);
    assert.equal(Object.values(additions).flat().length, 54);
    for (const [character, readings] of Object.entries(additions)) {
        const stored = catalog.entries[character];
        assert.deepEqual(Array.isArray(stored) ? stored : [stored], readings, character);
        assert.equal(catalog.entrySources[character], 'moe-2021', character);
        assert.deepEqual(characterReadingCandidates(character), readings.map(value => ({ value, source: 'moe-2021' })), character);
    }
    for (const character of Array.from('講緊黃絕項紀舉殺訴細願錢網熱屬職樂剛獨彈錯試腦預陽繼傷險陸習勞環負樹層漢靜靈協勝階審堅媽劉讀壓銀買懷執亂幫歲優鐵稅陣腳頓')) {
        assert.ok(characterReadingCandidates(character).length > 0, `${character} 必须有读音`);
    }
});

test('T-0018 resolves exactly the 56 previously unresolved batch 6 readings with complete common polyphones', () => {
    const { catalog } = validateReadingCatalog();
    const additions = {
        '戶': ['hù'], '評': ['píng'], '寶': ['bǎo'], '釋': ['shì'],
        '顧': ['gù'], '貨': ['huò'], '歐': ['ōu'], '聞': ['wén'],
        '麗': ['lì', 'lí'], '監': ['jiān', 'jiàn'], '臨': ['lín'],
        '艦': ['jiàn'], '灣': ['wān'], '減': ['jiǎn'], '測': ['cè'],
        '劍': ['jiàn'], '漸': ['jiàn', 'jiān'], '貴': ['guì'],
        '槍': ['qiāng'], '樓': ['lóu'], '縣': ['xiàn', 'xuán'],
        '畫': ['huà'], '謝': ['xiè'], '魯': ['lǔ'], '慮': ['lǜ'],
        '銷': ['xiāo'], '鐘': ['zhōng'], '詩': ['shī'], '趕': ['gǎn'],
        '劇': ['jù'], '錄': ['lù'], '鄉': ['xiāng'], '歸': ['guī'],
        '飯': ['fàn'], '額': ['é'], '輸': ['shū'], '搖': ['yáo'],
        '脫': ['tuō'], '謂': ['wèi'], '療': ['liáo'],
        '澤': ['zé', 'shì'], '鮮': ['xiān', 'xiǎn'], '詞': ['cí'],
        '聖': ['shèng'], '宮': ['gōng'], '陰': ['yīn'], '園': ['yuán'],
        '孫': ['sūn', 'xùn'], '鎮': ['zhèn'], '練': ['liàn'],
        '礎': ['chǔ'], '紙': ['zhǐ'], '諸': ['zhū'], '訓': ['xùn'],
        '絲': ['sī'], '戲': ['xì', 'hū'],
    };
    assert.equal(Object.keys(additions).length, 56);
    assert.equal(Object.values(additions).flat().length, 64);
    for (const [character, readings] of Object.entries(additions)) {
        const stored = catalog.entries[character];
        assert.deepEqual(Array.isArray(stored) ? stored : [stored], readings, character);
        assert.equal(catalog.entrySources[character], 'moe-2021', character);
        assert.deepEqual(characterReadingCandidates(character), readings.map(value => ({ value, source: 'moe-2021' })), character);
    }
    for (const character of Array.from('島戶評寶釋顧貨歐聞壞討麗監臨艦雜灣減測敗劍漸貴槍樓縣畫遺謝魯慮銷鐘詩趕劇損錄鄉歸飯額順輸搖脫補謂療澤滅鮮詞聖擇尋廠奧載宮陰園謀孫頂鎮練爺館礎寧紙諸訓絲戲')) {
        assert.ok(characterReadingCandidates(character).length > 0, `${character} 必须有读音`);
    }
});

test('T-0019 resolves exactly the 19 previously unresolved batch 7 readings with complete common polyphones', () => {
    const { catalog } = validateReadingCatalog();
    const additions = {
        '為': ['wéi', 'wèi'], '過': ['guò', 'guō', 'guo'], '務': ['wù'],
        '權': ['quán'], '觀': ['guān', 'guàn'], '臺': ['tái'],
        '歷': ['lì'], '護': ['hù'], '蘇': ['sū'], '蘭': ['lán'],
        '驚': ['jīng'], '藥': ['yào'], '獲': ['huò'], '養': ['yǎng'],
        '藝': ['yì'], '舊': ['jiù'], '葉': ['yè', 'xié', 'shè'],
        '諾': ['nuò'], '莊': ['zhuāng'],
    };
    assert.equal(Object.keys(additions).length, 19);
    assert.equal(Object.values(additions).flat().length, 25);
    for (const [character, readings] of Object.entries(additions)) {
        const stored = catalog.entries[character];
        assert.deepEqual(Array.isArray(stored) ? stored : [stored], readings, character);
        assert.equal(catalog.entrySources[character], 'moe-2021', character);
        assert.deepEqual(characterReadingCandidates(character), readings.map(value => ({ value, source: 'moe-2021' })), character);
    }
    for (const character of Array.from('為過務權萬觀臺華歷護蘇蘭驚藥歡獲養藝塊夢舊葉諾莊')) {
        assert.ok(characterReadingCandidates(character).length > 0, `${character} 必须有读音`);
    }
});

test('fallback normalizes strings and arrays, broadcasts a shared source and stably deduplicates', () => {
    const catalog = {
        source: 'canonical-example',
        entries: { '龘': ['lǜ', 'lǜ', 'mù'], '愛': 'ài' },
        entrySources: { '龘': ['moe-2021', 'canonical-example', 'moe-2021'] },
    };
    assert.deepEqual(fallbackReadingCandidates('龘', catalog), [
        { value: 'lǜ', source: 'moe-2021' },
        { value: 'mù', source: 'moe-2021' },
    ]);
    assert.deepEqual(fallbackReadingCandidates('愛', catalog), [{ value: 'ài', source: 'canonical-example' }]);
    assert.deepEqual(fallbackReadingCandidates('愛', {
        ...catalog,
        entries: { '愛': ['ài', 'à'] },
        entrySources: { '愛': 'moe-2021' },
    }), [{ value: 'ài', source: 'moe-2021' }, { value: 'à', source: 'moe-2021' }]);
});

test('readings catalog rejects malformed arrays, pinyin, source alignment and unknown sources', () => {
    const { catalog } = validateReadingCatalog();
    const rejected = [
        { ...catalog, review: 'verified' },
        { ...catalog, entries: { ...catalog.entries, '膽': 'dǎn!' } },
        { ...catalog, entries: { ...catalog.entries, '膽': [] } },
        { ...catalog, entries: { ...catalog.entries, '膽': ['dǎn', null] } },
        { ...catalog, entries: { ...catalog.entries, '膽': ['dǎn', 3] } },
        { ...catalog, entrySources: { ...catalog.entrySources, '龘': 'moe-2021' } },
        { ...catalog, entrySources: { ...catalog.entrySources, '膽': 'unknown-source' } },
        { ...catalog, entrySources: { ...catalog.entrySources, '膽': ['moe-2021', 'moe-2021'] } },
        { ...catalog, entrySources: { ...catalog.entrySources, '鳥': ['moe-2021'] } },
    ];
    for (const candidate of rejected) {
        assert.throws(() => validateReadingCatalog(candidate), error => error.code === 'READING_CATALOG');
    }
});

test('runtime rejects an entire malformed fallback row without throwing', () => {
    const malformed = [
        [],
        ['niǎo', ''],
        ['niǎo', '鳥'],
        'niǎo!',
        3,
    ];
    for (const entry of malformed) {
        assert.deepEqual(fallbackReadingCandidates('鳥', {
            source: 'canonical-example', entries: { '鳥': entry },
        }), []);
    }
    for (const entrySources of [
        { '鳥': ['moe-2021'] },
        { '鳥': ['moe-2021', 'unknown-source'] },
        { '鳥': '' },
        { '鳥': null },
    ]) {
        assert.deepEqual(fallbackReadingCandidates('鳥', {
            source: 'canonical-example',
            entries: { '鳥': ['niǎo', 'diǎo'] },
            entrySources,
        }), []);
    }
});
