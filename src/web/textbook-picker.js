import { TextbookStore,textbookBooks,textbookSelection } from '../data/textbooks.js';
import { createDrawer } from './drawer.js';
import { t } from './i18n.js';

const preferenceKey = 'bishun-textbook-last-v1';
export function createTextbookPicker({dom,storage,onOpen,onChoose,store = new TextbookStore(),getLocale = () => 'zh-Hans'}) {
    let book = null, unit = null, task = null, mode = 'write', request = null, current = null, last = null;
    const tr = text => t(text, getLocale());
    try { last = JSON.parse(storage?.getItem(preferenceKey) || 'null'); } catch { /* Optional browsing preference. */ }
    dom.textbookBook.replaceChildren(...textbookBooks.map(entry => {
        const option = document.createElement('option');option.value = entry.id;option.textContent = entry.title;return option;
    }));
    const panel = createDrawer({ dialog:dom.textbookDialog,trigger:dom.openTextbookBtn,closeButton:dom.closeTextbookBtn,returnFocus:dom.menuBtn,
        onOpen() { onOpen(); void load(current?.bookId || last?.bookId || textbookBooks[0].id); }, onClose() { request?.abort(); request = null; } });

    function localizedSelectionName(selection) {
        if (!selection) return '';
        const category = selection.mode === 'write' ? '会写' : selection.mode === 'read' ? '会认' : '词语';
        const suffix = ` · ${category}`;
        return selection.name.endsWith(suffix) ? `${selection.name.slice(0, -suffix.length)} · ${tr(category)}` : selection.name;
    }
    function setMessage(message) {
        dom.textbookMessage.dataset.message = message;
        dom.textbookMessage.textContent = tr(message);
    }
    function setCurrent(selection) {
        current = selection;
        dom.textbookCurrent.textContent = localizedSelectionName(selection);
        dom.textbookCurrent.hidden = !selection;
    }
    function selectTask(id, requestedMode = mode === 'words' ? 'words' : 'write') {
        task = unit.tasks.find(item => item.id === id) || unit.tasks[0];
        mode = task[requestedMode]?.length ? requestedMode : task.write.length ? 'write' : 'read';
        render();
    }
    function render() {
        setMessage(dom.textbookMessage.dataset.message || '');
        dom.textbookCurrent.textContent = localizedSelectionName(current);
        dom.textbookBody.hidden = !book;
        dom.openTextbookTaskBtn.disabled = !book || !task;
        dom.openTextbookTaskBtn.parentElement.hidden = !book || mode === 'words';
        if (!book) return;
        dom.textbookEdition.textContent = tr(book.edition);
        if (dom.textbookUnit.dataset.book !== book.id) {
            dom.textbookUnit.replaceChildren(...book.units.map(item => {
                const option = document.createElement('option');option.value = item.id;option.textContent = item.title;return option;
            }));
            dom.textbookUnit.dataset.book = book.id;
        }
        if (dom.textbookUnit.value !== unit.id) dom.textbookUnit.value = unit.id;
        const focusedTask = dom.textbookLessons.contains(document.activeElement);
        dom.textbookLessons.replaceChildren(...unit.tasks.map(item => {
            const button = document.createElement('button');button.type = 'button';button.dataset.task = item.id;
            button.textContent = `${item.label ? item.label+' · ' : ''}${item.title}`;
            button.setAttribute('aria-pressed',String(item === task));
            button.addEventListener('click',()=>selectTask(item.id));return button;
        }));
        const selectedButton = Array.from(dom.textbookLessons.children).find(button => button.dataset.task === task.id);
        if (focusedTask) selectedButton?.focus({preventScroll:true});
        selectedButton?.scrollIntoView({block:'nearest',inline:'nearest'});
        dom.textbookTaskTitle.textContent = task.title;
        for (const [button,kind] of [[dom.textbookWriteBtn,'write'],[dom.textbookReadBtn,'read'],[dom.textbookWordsBtn,'words']]) {
            button.disabled = !task[kind]?.length;
            button.setAttribute('aria-pressed',String(mode === kind));
        }
        dom.textbookCharacters.classList.toggle('is-words',mode === 'words');
        dom.textbookCharacters.replaceChildren(...task[mode].map((entry,index) => {
            const button = document.createElement('button');button.type = 'button';button.dataset.entry = entry.id;
            button.className = mode === 'words' ? 'textbook-character textbook-word' : 'textbook-character';button.classList.toggle('is-polyphonic',entry.polyphonic);
            const character = document.createElement('strong');character.textContent = mode === 'words' ? entry.text : entry.character;
            button.append(character);
            if (entry.reading) {
                const reading = document.createElement('span');reading.textContent = entry.reading;reading.title = tr('教材注音');
                button.append(reading);
            }
            button.setAttribute('aria-label',mode === 'words' ? `${tr('打开词语')}${entry.text}${tr('，共 ')}${Array.from(entry.text).length}${tr(' 个字')}` : `${entry.character}${entry.reading ? tr('，教材注音 ')+entry.reading : ''}${tr('，打开第 ')}${index+1}${tr(' 个字')}`);
            button.addEventListener('click',()=>choose(index));return button;
        }));
        dom.openTextbookTaskBtn.textContent = `${tr('打开本课')} · ${task[mode].length} ${tr('字')}`;
    }
    async function load(id = dom.textbookBook.value) {
        const requested = textbookBooks.find(entry => entry.id === id) || textbookBooks[0];
        if (dom.textbookBook.value !== requested.id) dom.textbookBook.value = requested.id;
        request?.abort();const pending = new AbortController();request = pending;
        book = unit = task = null;render();
        dom.textbookEdition.textContent = tr(requested.edition);
        setMessage('正在加载教材…');dom.retryTextbookBtn.hidden = true;
        try {
            const loaded = await store.load(requested.id,{signal:pending.signal});
            if (request !== pending || pending.signal.aborted || !dom.textbookDialog.open) return;
            book = loaded;
            const preference = current?.bookId === loaded.id ? current : last?.bookId === loaded.id ? last : null;
            unit = book.units.find(item => item.id === preference?.unitId) || book.units[0];
            setMessage('');
            selectTask(preference?.taskId,['read','words'].includes(preference?.mode) ? preference.mode : 'write');
        } catch (error) {
            if (request !== pending || pending.signal.aborted || !dom.textbookDialog.open) return;
            setMessage(error.message);
            dom.retryTextbookBtn.hidden = false;
        }
    }
    function choose(index = 0) {
        if (!book || !task) return;
        const selection = textbookSelection(book,task.id,mode,index);
        last = {bookId:selection.bookId,unitId:selection.unitId,taskId:selection.taskId,mode:selection.mode};
        try { storage?.setItem(preferenceKey,JSON.stringify(last)); } catch { /* Does not prevent learning. */ }
        panel.close({restore:false});
        onChoose(selection);
    }
    dom.textbookBook.addEventListener('change',()=>void load(dom.textbookBook.value));
    dom.textbookUnit.addEventListener('change',()=>{
        unit = book.units.find(item => item.id === dom.textbookUnit.value);selectTask(unit.tasks[0].id);
    });
    dom.textbookWriteBtn.addEventListener('click',()=>{mode='write';render();});
    dom.textbookReadBtn.addEventListener('click',()=>{mode='read';render();});
    dom.textbookWordsBtn.addEventListener('click',()=>{mode='words';render();});
    dom.openTextbookTaskBtn.addEventListener('click',()=>choose());
    dom.retryTextbookBtn.addEventListener('click',()=>void load());
    return { setCurrent, getCurrent:()=>current, render };
}
