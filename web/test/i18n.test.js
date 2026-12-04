import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import cnchar from 'cnchar';
import 'cnchar-trad';
import { applyStaticTranslations, detectSystemLocale, resolveLocale, t } from '../src/web/i18n.js';
import { defaultPreferences, loadPreferences, savePreferences } from '../src/web/preferences.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

function assertTraditionalCoverage(source) {
    const original = Array.from(new Set(Array.from(source)));
    const actual = t(source, 'zh-Hant');
    for (const character of original) {
        const expected = cnchar.convert.simpleToTrad(character);
        if (expected && expected !== character) {
            assert.ok(actual.includes(expected) || !actual.includes(character), `untranslated simplified character ${character} in ${source}; expected ${expected}, actual ${actual}`);
        }
    }
}

function chineseLiterals(source) {
    const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    return Array.from(withoutComments.matchAll(/(["'`])([^"'`\n]*\p{Script=Han}[^"'`\n]*)\1/gu), match => match[2]);
}

test('system locale detects traditional regions and script tags', () => {
    for (const language of ['zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant', 'zh-Hant-TW']) {
        assert.equal(detectSystemLocale({ languages: [language], language }, ''), 'zh-Hant');
    }
    for (const language of ['zh-CN', 'zh-SG', 'zh-Hans', 'en-US', '']) {
        assert.equal(detectSystemLocale({ languages: [language], language }, ''), 'zh-Hans');
    }
});

test('navigator.languages uses its first Chinese entry before language and Intl fallback', () => {
    assert.equal(detectSystemLocale({ languages: ['en-US', 'zh-HK', 'zh-CN'], language: 'zh-CN' }, ''), 'zh-Hant');
    assert.equal(detectSystemLocale({ languages: ['zh-CN', 'zh-TW'], language: 'zh-TW' }, ''), 'zh-Hans');
    assert.equal(detectSystemLocale({ languages: ['en-US'], language: 'zh-MO' }, ''), 'zh-Hant');
    assert.equal(detectSystemLocale({ languages: [], language: 'en-US' }, 'zh-HK'), 'zh-Hant');
    assert.equal(detectSystemLocale(null, 'en-US'), 'zh-Hans');
});

test('explicit locale preference overrides the system and auto resolves it', () => {
    const traditionalNavigator = { languages: ['zh-TW'], language: 'zh-TW' };
    assert.equal(resolveLocale('zh-Hans', traditionalNavigator), 'zh-Hans');
    assert.equal(resolveLocale('zh-Hant', { languages: ['zh-CN'] }), 'zh-Hant');
    assert.equal(resolveLocale('auto', traditionalNavigator), 'zh-Hant');
    assert.equal(resolveLocale('invalid', traditionalNavigator), 'zh-Hant');
});

test('locale preference validates, persists and resets to auto', () => {
    assert.equal(defaultPreferences.locale, 'auto');
    const values = new Map();
    const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
    for (const locale of ['auto', 'zh-Hans', 'zh-Hant']) {
        savePreferences(storage, { ...defaultPreferences, locale });
        assert.equal(loadPreferences(storage).locale, locale);
        assert.equal(JSON.parse(values.get('bishun-web-preferences-v1')).locale, locale);
    }
    for (const locale of ['zh', 'zh-hant', '', null, 1, {}]) {
        savePreferences(storage, { ...defaultPreferences, locale });
        assert.equal(loadPreferences(storage).locale, 'auto');
    }
    savePreferences(storage, { ...defaultPreferences, locale: 'zh-Hant' });
    savePreferences(storage, defaultPreferences);
    assert.deepEqual(loadPreferences(storage), defaultPreferences);
});

test('idiomatic traditional UI terms use the agreed vocabulary', () => {
    const expected = {
        '默认': '預設', '设置': '設定', '屏幕': '螢幕', '打印': '列印', '菜单': '選單',
        '信息': '資訊', '保存': '儲存', '导入': '匯入', '导出': '匯出',
        '复制链接': '複製連結', '恢复默认设置': '恢復預設設定', '声音': '聲音',
        '连续播放': '連續播放', '小学教材': '小學教材', '我的生字本': '我的生字本',
        '跟随系统': '跟隨系統', '界面语言': '介面語言', '许可': '授權', '纵向': '直向',
    };
    for (const [source, translated] of Object.entries(expected)) assert.equal(t(source, 'zh-Hant'), translated);
    assert.equal(t('恢复默认设置', 'zh-Hans'), '恢复默认设置');
});

test('main and print HTML annotate every translatable static text and attribute', () => {
    for (const path of ['../index.html', '../print/index.html']) {
        const html = read(path);
        const keys = Array.from(html.matchAll(/data-i18n(?:-aria-label|-title|-placeholder)?="([^"]*)"/g), match => match[1]);
        assert.ok(keys.length > 10, path);
        for (const key of new Set(keys)) assertTraditionalCoverage(key);
        for (const match of html.matchAll(/<([a-z0-9]+)\b([^>]*)>([^<]*\p{Script=Han}[^<]*)</giu)) {
            const [, tag, attributes, text] = match;
            if (cnchar.convert.simpleToTrad(text) !== text) {
                assert.match(attributes, /data-i18n="/, `${path}: unannotated ${tag} text ${text}`);
            }
        }
        for (const tag of html.matchAll(/<[^>]+>/g)) {
            for (const attribute of ['aria-label', 'title', 'placeholder']) {
                const match = tag[0].match(new RegExp(`(?:^|\\s)${attribute}="([^"]*\\p{Script=Han}[^"]*)"`, 'u'));
                if (match && cnchar.convert.simpleToTrad(match[1]) !== match[1]) {
                    assert.ok(tag[0].includes(`data-i18n-${attribute}="${match[1]}"`), `${path}: unannotated ${attribute} ${match[1]}`);
                }
            }
        }
    }
});

test('all Chinese UI source literals have complete traditional coverage', () => {
    for (const path of [
        '../src/web/app.js', '../src/web/saved-library.js', '../src/web/textbook-picker.js',
        '../src/web/share.js', '../src/web/print.js', '../src/web/saved-queries.js',
        '../src/data/character-store.js', '../src/data/textbooks.js', '../src/data/capability-overlays.js',
        '../src/playback/controller.js', '../src/playback/reading-player.js', '../src/playback/stroke-audio.js',
        '../src/playback/hanzi-animation.js', '../src/practice/controller.js', '../src/platform/audio/native-audio.js',
    ]) {
        const literals = chineseLiterals(read(path));
        assert.ok(literals.length > 0, path);
        for (const literal of literals) assertTraditionalCoverage(literal);
    }
});

test('static DOM application translates text, accessibility attributes, title and lang in both directions', () => {
    const text = { dataset: { i18n: '恢复默认设置' }, textContent: '' };
    const label = {
        dataset: { i18nAriaLabel: '打开菜单' }, attributes: {},
        setAttribute(name, value) { this.attributes[name] = value; },
    };
    const placeholder = {
        dataset: { i18nPlaceholder: '输入汉字或词语' }, attributes: {},
        setAttribute(name, value) { this.attributes[name] = value; },
    };
    const title = { dataset: { i18n: '淇淇笔顺 · 汉字笔顺查询' }, textContent: '' };
    const root = {
        nodeType: 9, documentElement: { lang: 'zh-CN' },
        querySelectorAll(selector) {
            return {
                '[data-i18n]': [text, title],
                '[data-i18n-aria-label]': [label],
                '[data-i18n-title]': [],
                '[data-i18n-placeholder]': [placeholder],
            }[selector] || [];
        },
    };
    applyStaticTranslations(root, 'zh-Hant');
    assert.equal(root.documentElement.lang, 'zh-Hant');
    assert.equal(text.textContent, '恢復預設設定');
    assert.equal(label.attributes['aria-label'], '打開選單');
    assert.equal(placeholder.attributes.placeholder, '輸入漢字或詞語');
    assert.equal(title.textContent, '淇淇筆順 · 漢字筆順查詢');
    applyStaticTranslations(root, 'zh-Hans');
    assert.equal(root.documentElement.lang, 'zh-CN');
    assert.equal(text.textContent, '恢复默认设置');
    assert.equal(label.attributes['aria-label'], '打开菜单');
});

test('UI translation preserves stroke names, quoted character names, pinyin and raw query composition', () => {
    for (const strokeName of ['横', '竖', '竖钩', '横折折折钩', '撇', '点', '提', '捺']) {
        assert.equal(t(strokeName, 'zh-Hant'), strokeName);
    }
    assert.equal(t('mù / cháng / zhǎng', 'zh-Hant'), 'mù / cháng / zhǎng');
    assert.equal(t('第 1 笔：笔画“竖钩”的录音暂缺', 'zh-Hant'), '第 1 筆：筆畫“竖钩”的錄音暫缺');
    assert.equal(t('原生音频暂未收录“后”', 'zh-Hant'), '原生音訊暫未收錄“后”');
    const character = '后';
    const query = '后学习';
    const status = `${t('正在播放', 'zh-Hant')}${query}${t('，第', 'zh-Hant')} 2 ${t('笔', 'zh-Hant')}`;
    assert.equal(status, '正在播放后学习，第 2 筆');
    const practiceLabel = `${t('正在练习', 'zh-Hant')}${character}${t('，已写 ', 'zh-Hant')}3 ${t('笔', 'zh-Hant')}`;
    assert.equal(practiceLabel, '正在練習后，已寫 3 筆');
});
