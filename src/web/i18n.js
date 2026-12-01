const traditionalPattern = /^zh(?:-[a-z0-9]+)*-(?:hant|tw|hk|mo)\b/i;
const chinesePattern = /^zh(?:-|$)/i;

export function detectSystemLocale(nav = globalThis.navigator, intlLocale) {
    if (intlLocale === undefined) {
        try { intlLocale = Intl.DateTimeFormat().resolvedOptions().locale; }
        catch { intlLocale = ''; }
    }
    const languages = Array.isArray(nav?.languages) ? nav.languages : [];
    const preferredChinese = languages.find(locale => typeof locale === 'string' && chinesePattern.test(locale));
    const candidates = [preferredChinese, nav?.language, intlLocale];
    for (const locale of candidates) {
        if (typeof locale !== 'string' || !chinesePattern.test(locale)) continue;
        return traditionalPattern.test(locale) ? 'zh-Hant' : 'zh-Hans';
    }
    return 'zh-Hans';
}

export function resolveLocale(preference, nav) {
    if (preference === 'zh-Hans' || preference === 'zh-Hant') return preference;
    return detectSystemLocale(nav);
}

// Only UI copy is listed here. Query text, saved entries, textbook content, pinyin and
// stroke names are rendered separately and must never be passed through this table.
const traditionalTerms = {
    '恢复默认设置': '恢復預設設定',
    '复制链接': '複製連結',
    '跟随系统': '跟隨系統',
    '简体中文': '簡體中文',
    '淇淇笔顺': '淇淇筆順',
    '汉字笔顺查询': '漢字筆順查詢',
    '汉字笔顺': '漢字筆順',
    '汉字': '漢字',
    '笔顺': '筆順',
    '查询': '查詢',
    '打开菜单': '打開選單',
    '关闭菜单': '關閉選單',
    '菜单': '選單',
    '输入': '輸入',
    '词语': '詞語',
    '历史': '紀錄',
    '试试': '試試',
    '单字': '單字',
    '当前': '當前',
    '笔画数': '筆畫數',
    '笔画': '筆畫',
    '接下来': '接下來',
    '重试': '重試',
    '上一笔': '上一筆',
    '下一笔': '下一筆',
    '屏幕': '螢幕',
    '练习': '練習',
    '切换': '切換',
    '重写': '重寫',
    '描红': '描紅',
    '背临': '背臨',
    '书写': '書寫',
    '隐藏': '隱藏',
    '范字': '範字',
    '凭记忆': '憑記憶',
    '下一个字': '下一個字',
    '跳过': '跳過',
    '这个字': '這個字',
    '示范': '示範',
    '关闭': '關閉',
    '小学': '小學',
    '教材': '教材',
    '导出': '匯出',
    '导入': '匯入',
    '清单': '清單',
    '打印': '列印',
    '设置': '設定',
    '声音': '聲音',
    '连续': '連續',
    '默认': '預設',
    '语言': '語言',
    '选择': '選擇',
    '册次': '冊次',
    '统编版': '統編版',
    '单元': '單元',
    '课文': '課文',
    '语文园地': '語文園地',
    '内容': '內容',
    '类型': '類型',
    '会写': '會寫',
    '会认': '會認',
    '本课': '本課',
    '范围': '範圍',
    '这组字': '這組字',
    '链接': '連結',
    '编辑': '編輯',
    '名称': '名稱',
    '选填': '選填',
    '作业': '作業',
    '保存': '儲存',
    '字库': '字庫',
    '问题': '問題',
    '格线': '格線',
    '显示': '顯示',
    '来源': '來源',
    '许可': '授權',
    '候选': '候選',
    '语境': '語境',
    '选读': '選讀',
    '没有': '沒有',
    '暂缺': '暫缺',
    '来自': '來自',
    '数据': '資料',
    '随练习纸': '隨練習紙',
    '纵向': '直向',
    '支持': '支援',
    '系统': '系統',
    '界面': '介面',
    '建议': '建議',
    '页眉页脚': '頁首頁尾',
    '预览': '預覽',
    '尚未': '尚未',
    '准备': '準備',
    '检查': '檢查',
    '加载': '載入',
    '生成日期': '產生日期',
    '转换': '轉換',
    '源数据': '原始資料',
    '失败': '失敗',
    '网络': '網路',
    '连接': '連線',
    '文件': '檔案',
    '无效': '無效',
    '信息': '資訊',
    '离线': '離線',
    '录音': '錄音',
    '语音': '語音',
    '启用': '啟用',
    '点击': '點擊',
    '待核验': '待核驗',
    '暂时': '暫時',
    '暂未': '暫未',
    '无法': '無法',
    '播报': '播報',
    '收录': '收錄',
    '仅': '僅',
    '顺序': '順序',
    '删除': '刪除',
    '已满': '已滿',
    '还没有': '還沒有',
    '已有': '已有',
    '备份': '備份',
    '网站': '網站',
    '通过': '透過',
    '音频': '音訊',
    '开始': '開始',
    '写完': '寫完',
    '再练': '再練',
    '再写': '再寫',
    '继续': '繼續',
    '已写': '已寫',
    '打开': '開啟',
    '个字': '個字',
    '个汉字': '個漢字',
    '条': '條',
    '笔': '筆',
    '后': '後',
    '里': '裡',
    '这册': '這冊',
    '开放': '開放',
    '课次': '課次',
    '字项': '字項',
    '词项': '詞項',
    '发给': '發給',
    '交给': '交給',
    '复制': '複製',
    '上方': '上方',
    '过大': '過大',
    '以内': '以內',
    '重复': '重複',
    '超过': '超過',
};
const orderedTerms = Object.entries(traditionalTerms).sort(([left], [right]) => right.length - left.length);

export function t(text, locale) {
    if (locale !== 'zh-Hant' || typeof text !== 'string') return text;
    const namedRecording = text.match(/^(.*?)(?:笔画|原生音频暂未收录)“([^”]*)”(.*)$/u);
    if (namedRecording) {
        const [, prefix, name, suffix] = namedRecording;
        const label = text.includes('原生音频暂未收录') ? '原生音频暂未收录' : '笔画';
        return `${t(prefix + label, locale)}“${name}”${t(suffix, locale)}`;
    }
    let translated = text;
    for (const [source, target] of orderedTerms) translated = translated.replaceAll(source, target);
    return translated;
}

const translatedAttributes = ['aria-label', 'title', 'placeholder'];

export function applyStaticTranslations(root = globalThis.document, locale = 'zh-Hans') {
    if (!root) return;
    const doc = root.nodeType === 9 ? root : root.ownerDocument;
    if (doc?.documentElement) doc.documentElement.lang = locale === 'zh-Hant' ? 'zh-Hant' : 'zh-CN';
    for (const element of root.querySelectorAll('[data-i18n]')) {
        element.textContent = t(element.dataset.i18n, locale);
    }
    for (const attribute of translatedAttributes) {
        const dataKey = `i18n${attribute.split('-').map(part => part[0].toUpperCase() + part.slice(1)).join('')}`;
        for (const element of root.querySelectorAll(`[data-i18n-${attribute}]`)) {
            element.setAttribute(attribute, t(element.dataset[dataKey], locale));
        }
    }
}
