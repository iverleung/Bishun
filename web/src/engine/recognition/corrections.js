// Reviewed against GF 0023-2020 glyph sequences and GF 2001-2001 stroke tables.
// Keys are zero-based stroke indexes. Evidence is recorded in docs/Web资源与内容核验.md.
import textbookCorrections from '../../../../data/resources/textbooks/textbook-stroke-corrections.json' with { type: 'json' };
import grade1Review from '../../../../data/resources/textbooks/grade1-stroke-review.json' with { type: 'json' };

export const corrections = {
    '山': { 1: '竖折' },
    '水': { 1: '横撇' },
    '了': { 0: '横撇' },
    '子': { 0: '横撇' },
    '字': { 2: '横钩', 3: '横撇' },
    '我': { 4: '斜钩' },
    '线': { 5: '斜钩' },
    '吃': { 5: '横折弯钩' },
    '心': { 1: '卧钩' },
    '家': { 2: '横钩' },
    '游': { 9: '横撇' },
    // 膽 is absent from cnchar's stroke-name table. The 17-stroke sequence follows
    // 51hanyu/漢典 (U+81BD); stroke 6 is normalized from 横撇/横钩 to 横撇.
    // Pending classroom review; paths and counts still come from the verified glyph data.
    '膽': {
        0: '撇', 1: '横折钩', 2: '横', 3: '横', 4: '撇', 5: '横撇', 6: '横',
        7: '撇', 8: '撇', 9: '点', 10: '点', 11: '横', 12: '横', 13: '横',
        14: '竖', 15: '横折', 16: '横',
    },
    // Reviewed exact positions: docs/婆饼笔画播报修复.md.
    '婆': { 3: '横钩', 6: '横撇' },
    '饼': { 1: '横钩' },
    ...Object.fromEntries(grade1Review.characters.map(entry => [entry.character,
        Object.fromEntries(entry.strokes.map(stroke => [stroke.index, stroke.name]))])),
    ...textbookCorrections.characters
};
