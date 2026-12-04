import test from 'node:test';
import assert from 'node:assert/strict';
import { ReadingPlayer } from '../src/playback/reading-player.js';
import { readingRecording, indexReadings } from '../src/data/reading-audio.js';
import { PlaybackController } from '../src/playback/controller.js';

const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const tick = () => new Promise(resolve => setImmediate(resolve));
function setup() {
    const starts = [];
    const audio = { unlock: async () => {}, prepareRecording: async item => item, start: async item => { starts.push(item.reading); }, cancel() {} };
    const player = new ReadingPlayer({ audio, lookup: readingRecording });
    return { audio, player, starts };
}
test('sample lookup is NFC normalized, exact and preserves distinct polyphonic assets', () => {
    assert.equal(readingRecording('mu\u0300'), readingRecording('mù'));
    assert.equal(readingRecording('mu'), null);
    assert.equal(readingRecording('huang').reviewStatus, 'pending-listening');
    assert.notEqual(readingRecording('cháng').url, readingRecording('zhǎng').url);
    const one = readingRecording('mù');
    assert.throws(() => indexReadings({ schemaVersion:1,version:'v1',items:[one,one] }), /无效/);
    assert.throws(() => indexReadings({ schemaVersion:1,version:'v1',items:[{...one,url:'https://example.org/a.mp3'}] }), /无效/);
});
test('reading playback is opt-in, unlocks synchronously and finishes without auto-resume', async () => {
    const { player, audio, starts } = setup();
    let unlocked = false;
    audio.unlock = async () => { unlocked = true; };
    assert.deepEqual(starts, []);
    const pending = player.play('mù');
    assert.equal(unlocked, true);
    await pending;
    assert.deepEqual(starts, ['mù']);
    assert.equal(player.status, 'idle');
});
test('cancelling while unlocking prevents late audio preparation or playback', async () => {
    const { player, audio, starts } = setup();
    const unlock = deferred(); let prepared = false;
    audio.unlock = () => unlock.promise;
    audio.prepareRecording = async () => { prepared = true; };
    const pending = player.play('mù'); player.cancel(); unlock.resolve(); await pending;
    assert.equal(prepared, false); assert.deepEqual(starts, []); assert.equal(player.status, 'idle');
});
test('rapid reading replacement cannot play or publish a stale prepared sample', async () => {
    const { player, audio, starts } = setup(); const load = deferred();
    audio.prepareRecording = item => item.reading === 'cháng' ? load.promise : item;
    const old = player.play('cháng'); await tick();
    await player.play('zhǎng'); load.resolve(readingRecording('cháng')); await old;
    assert.deepEqual(starts, ['zhǎng']); assert.equal(player.status, 'idle');
});
test('stroke cancellation interrupts reading preparation even while strokes are paused', async () => {
    const { player, audio, starts } = setup(); const load = deferred();
    audio.prepareRecording = () => load.promise;
    const strokes = new PlaybackController({ audio, animation:{cancel(){}}, onInterrupt:()=>player.cancel(), onChange(){} });
    const pending = player.play('mù'); await tick(); strokes.cancel(); load.resolve(readingRecording('mù')); await pending;
    assert.deepEqual(starts, []); assert.equal(player.status, 'idle');
});
test('active voice cancellation stops audio and ignores its late completion', async () => {
    const { player, audio } = setup(); const voice = deferred(); let stopped = 0;
    audio.start = () => voice.promise; audio.cancel = () => { stopped++; };
    const pending = player.play('mù'); await tick(); assert.equal(player.status,'playing');
    player.cancel(); voice.resolve(); await pending;
    assert.equal(stopped,1); assert.equal(player.status,'idle'); assert.equal(player.reading,'');
});
test('audio errors are actionable, cleared on navigation and retry succeeds', async () => {
    const { player, audio, starts } = setup(); audio.unlock = async () => { throw new Error('blocked'); };
    await player.play('mù'); assert.equal(player.status,'error'); assert.match(player.message,/重试/);
    player.cancel(); assert.equal(player.message,'');
    audio.unlock = async () => {}; await player.play('mù'); assert.deepEqual(starts,['mù']);
});

test('expanded basic-character readings include the user-recorded neutral de', async () => {
    const { characterReadings } = await import('../src/web/character-info.js');
    const { default: plan } = await import('../../data/resources/reading-audio-plan.json', { with: { type:'json' } });
    const batch = plan.batches.find(batch => batch.id === 'basics');
    const covered = new Set();
    for (const char of batch.sampleQueries.join('')) {
        for (const reading of characterReadings(char)) {
            const item = readingRecording(reading);
            assert.ok(item, `${char}: ${reading}`);
            covered.add(reading);
        }
    }
    assert.equal(Object.keys(batch.items).length,34);
    assert.equal(covered.size,38); // Includes previously available mù, yuè, zhòng and new neutral de.
    assert.equal(readingRecording('dì').token,'di4');
    assert.equal(readingRecording('de').reviewStatus,'pending-listening');
});

test('listening confirmations remain bound to exact files while reported and new recordings await review', async () => {
    const { default: catalog } = await import('../../data/resources/reading-audio-catalog.json', { with: { type:'json' } });
    const approved = catalog.items.filter(item => item.reviewStatus === 'reviewed');
    const pending = catalog.items.filter(item => item.reviewStatus === 'pending-listening');
    assert.equal(approved.length,136);
    assert.deepEqual(pending.filter(item=>!item.batch.startsWith('grade1-')).map(item => item.reading),['tián','hé','pó','bǐng']);
    assert.equal(pending.filter(item=>item.batch==='grade1-1').length,0);
    assert.equal(pending.filter(item=>item.batch==='grade1-2').length,0);
    assert.equal(pending.filter(item=>item.batch==='grade1-3').length,0);
    assert.equal(pending.filter(item=>item.batch==='grade1-4').length,30);
    assert.equal(catalog.listeningReview.batchConfirmations['grade1-3'].date,'2026-11-11');
    assert.equal(catalog.listeningReview.batchConfirmations['grade1-2'].date,'2026-11-10');
    assert.equal(catalog.listeningReview.batchConfirmations['grade1-1'].date,'2026-11-10');
    assert.equal(approved.filter(item => item.batch === 'initial').length,13);
    assert.equal(approved.filter(item => item.batch === 'basics').length,33);
    assert.ok(approved.every(item => catalog.listeningReview.items[item.id] === item.sha256));
});

test('textbook 禾 has its own he2 recording without borrowing heng or another tone', async () => {
    const { characterReadings } = await import('../src/web/character-info.js');
    assert.deepEqual(characterReadings('禾'),['hé']);
    const item=readingRecording(characterReadings('禾')[0]);
    assert.equal(item.token,'he2');
    assert.equal(item.reviewStatus,'pending-listening');
    assert.notEqual(item.url,readingRecording('héng').url);
    assert.deepEqual(characterReadings('田'),['tián']);
    assert.equal(readingRecording('tián').token,'tian2');
});

test('traditional 膽 resolves to dǎn and reuses the existing dǎn recording', async () => {
    const { characterReadings } = await import('../src/web/character-info.js');
    assert.deepEqual(characterReadings('膽'),['dǎn']);
    const item=readingRecording('dǎn');
    assert.equal(item.id,'reading-b4e27726f93e');
    assert.equal(item.url,'/audio/readings/v2/reading-b4e27726f93e.mp3');
});

test('tián uses a content-bound user recording and requires new listening', async () => {
    const {createHash}=await import('node:crypto');
    const {default:catalog}=await import('../../data/resources/reading-audio-catalog.json',{with:{type:'json'}});
    const item=readingRecording('tián');
    const oldId='reading-16e6e7372e8f';
    assert.notEqual(item.id,oldId);
    assert.equal(item.id,'reading-'+createHash('sha256').update('tián:'+item.sha256).digest('hex').slice(0,12));
    assert.match(item.sourceSha256,/^[a-f0-9]{64}$/);
    assert.equal(item.synthesis,undefined);
    assert.equal(item.upstream,undefined);
    assert.equal(item.reviewStatus,'pending-listening');
    assert.notEqual(catalog.listeningReview?.items?.[item.id],item.sha256);
    assert.notEqual(item.sha256,'ec5a7c95487f089a2c6db4436e3ad25ca7c797fb33451a55608129c5fe0998d0');
});

test('first grade reading batch adds thirty exact syllables while preserving other polyphonic candidates', async () => {
    const {characterReadings}=await import('../src/web/character-info.js');
    const {default:plan}=await import('../../data/resources/reading-audio-plan.json',{with:{type:'json'}});
    const batch=plan.batches.find(item=>item.id==='grade1-1');
    const readings=new Set(Array.from(batch.sampleQueries.join('')).flatMap(char=>characterReadings(char)));
    assert.equal(Object.keys(batch.items).length,30);
    for(const [reading,token] of Object.entries(batch.items)){
        assert.ok(readings.has(reading),reading+' is missing from sample characters');
        const item=readingRecording(reading);
        assert.equal(item.token,token);assert.equal(item.batch,'grade1-1');
        assert.equal(item.reviewStatus,'pending-listening');
    }
    assert.equal(readingRecording('mā').token,'ma1');
    assert.equal(readingRecording('mǎ').token,'ma3');
    assert.notEqual(readingRecording('mā').url,readingRecording('mǎ').url);
    assert.deepEqual(characterReadings('校'),['xiào','jiào']);
    assert.equal(readingRecording('xiào').token,'xiao4');
    assert.equal(Object.hasOwn(batch.items,'jiào'),false);
    assert.equal(readingRecording('jiào').batch,'grade1-4');
    assert.deepEqual(characterReadings('雨'),['yù','yǔ']);
    assert.equal(readingRecording('yǔ').token,'yu3');
    assert.equal(readingRecording('yù').reviewStatus,'pending-listening');
});

test('second grade-one batch is bound to source writing entries and preserves nǚ and neutral-tone boundaries', async () => {
    const {default:plan}=await import('../../data/resources/reading-audio-plan.json',{with:{type:'json'}});
    const {default:book}=await import('../../data/resources/textbooks/pilot-v1/g1-first.json',{with:{type:'json'}});
    const {characterReadings}=await import('../src/web/character-info.js');
    const batch=plan.batches.find(item=>item.id==='grade1-2');
    assert.equal(Object.keys(batch.items).length,30);assert.equal(batch.sampleEntries.length,30);
    assert.equal(batch.sampleQueries.join(''),batch.sampleEntries.map(entry=>entry.character).join(''));
    for(const sample of batch.sampleEntries){
        assert.equal(sample.bookId,book.id);
        const task=book.units.flatMap(unit=>unit.tasks).find(task=>task.id===sample.taskId);
        const entry=task.write.find(entry=>entry.id===sample.rowId);
        assert.equal(entry.character,sample.character);assert.equal(entry.reading,sample.reading);
        assert.ok(characterReadings(sample.character).includes(sample.reading));
        const recording=readingRecording(sample.reading);
        assert.equal(recording.token,batch.items[sample.reading]);
        assert.equal(recording.batch,'grade1-2');assert.equal(recording.reviewStatus,'pending-listening');
    }
    assert.equal(readingRecording('nǚ').token,'nv3');
    assert.equal(readingRecording('nu\u0308\u030c'),readingRecording('nǚ'));
    assert.equal(readingRecording('nǔ').reviewStatus,'pending-listening');
    assert.equal(readingRecording('ér').token,'er2');
    assert.notEqual(readingRecording('ér').url,readingRecording('èr').url);
    assert.equal(readingRecording('le').reviewStatus,'pending-listening');
    assert.deepEqual(characterReadings('了'),['le','liǎo']);
});

test('third grade-one batch binds both textbook sources and keeps qing tones distinct without neutral me substitution', async () => {
    const {default:plan}=await import('../../data/resources/reading-audio-plan.json',{with:{type:'json'}});
    const {default:first}=await import('../../data/resources/textbooks/pilot-v1/g1-first.json',{with:{type:'json'}});
    const {default:second}=await import('../../data/resources/textbooks/pilot-v1/g1-second.json',{with:{type:'json'}});
    const {characterReadings}=await import('../src/web/character-info.js');
    const books=new Map([[first.id,first],[second.id,second]]);
    const batch=plan.batches.find(item=>item.id==='grade1-3');
    assert.equal(Object.keys(batch.items).length,30);assert.equal(batch.sampleEntries.length,30);
    assert.equal(batch.sampleQueries.join(''),batch.sampleEntries.map(entry=>entry.character).join(''));
    for(const sample of batch.sampleEntries){
        const task=books.get(sample.bookId).units.flatMap(unit=>unit.tasks).find(task=>task.id===sample.taskId);
        const entry=task.write.find(entry=>entry.id===sample.rowId);
        assert.equal(entry.character,sample.character);assert.equal(entry.reading,sample.reading);
        assert.ok(characterReadings(sample.character).includes(sample.reading));
        const recording=readingRecording(sample.reading);
        assert.equal(recording.token,batch.items[sample.reading]);
        assert.equal(recording.batch,'grade1-3');assert.equal(recording.reviewStatus,'pending-listening');
    }
    assert.deepEqual(['qīng','qíng','qǐng'].map(r=>readingRecording(r).token),['qing1','qing2','qing3']);
    assert.equal(new Set(['qīng','qíng','qǐng'].map(r=>readingRecording(r).sha256)).size,3);
    assert.equal(readingRecording('zhī').token,'zhi1');
    assert.equal(readingRecording('zhǐ').reviewStatus,'pending-listening');
    assert.deepEqual(characterReadings('么'),['me']);assert.equal(readingRecording('me').reviewStatus,'pending-listening');
    assert.equal(readingRecording('le').reviewStatus,'pending-listening');
});

test('hú/yán use content-bound user recordings that require fresh listening review', async () => {
    const {createHash}=await import('node:crypto');
    const {characterReadings}=await import('../src/web/character-info.js');
    for(const [character,reading,oldId] of [['胡','hú','reading-d75d96edcb37'],['言','yán','reading-fb916db93db6']]){
        assert.deepEqual(characterReadings(character),[reading]);
        const item=readingRecording(reading);
        assert.notEqual(item.id,oldId);
        assert.equal(item.id,'reading-'+createHash('sha256').update(reading+':'+item.sha256).digest('hex').slice(0,12));
        assert.match(item.sourceSha256,/^[a-f0-9]{64}$/);
        assert.equal(item.upstream,undefined);assert.equal(item.reviewStatus,'pending-listening');
    }
});

test('fourth grade-one batch binds writing sources and reuses jiào across 叫 and 校 without substituting neutral tones', async () => {
    const {default:plan}=await import('../../data/resources/reading-audio-plan.json',{with:{type:'json'}});
    const {default:book}=await import('../../data/resources/textbooks/pilot-v1/g1-second.json',{with:{type:'json'}});
    const {characterReadings}=await import('../src/web/character-info.js');
    const batch=plan.batches.find(item=>item.id==='grade1-4');
    assert.equal(Object.keys(batch.items).length,30);assert.equal(batch.sampleEntries.length,30);
    assert.equal(batch.sampleQueries.join(''),batch.sampleEntries.map(entry=>entry.character).join(''));
    for(const sample of batch.sampleEntries){
        assert.equal(sample.bookId,book.id);
        const task=book.units.flatMap(unit=>unit.tasks).find(task=>task.id===sample.taskId);
        const entry=task.write.find(entry=>entry.id===sample.rowId);
        assert.equal(entry.character,sample.character);assert.equal(entry.reading,sample.reading);
        assert.ok(characterReadings(sample.character).includes(sample.reading));
        const item=readingRecording(sample.reading);assert.equal(item.token,batch.items[sample.reading]);
        assert.equal(item.batch,'grade1-4');assert.equal(item.reviewStatus,'pending-listening');
    }
    assert.deepEqual(characterReadings('校'),['xiào','jiào']);
    assert.equal(readingRecording('jiào').token,'jiao4');
    assert.notEqual(readingRecording('jiào').url,readingRecording('xiào').url);
    assert.equal(readingRecording('gòng').token,'gong4');
    assert.notEqual(readingRecording('gòng').url,readingRecording('gōng').url);
    assert.equal(readingRecording('zhǔ').token,'zhu3');assert.equal(readingRecording('zhù').token,'zhu4');
    for(const reading of ['le','me','de','men'])assert.equal(readingRecording(reading).reviewStatus,'pending-listening');
});


test('reported 婆 and 饼 have distinct exact-tone assets pending listening',async()=>{
    const plan=JSON.parse(await (await import('node:fs/promises')).readFile('../data/resources/reading-audio-plan.json','utf8'));
    assert.deepEqual(plan.batches.find(batch=>batch.id==='reported-missing-1').items,{'pó':'po2','bǐng':'bing3'});
    for(const [reading,token] of [['pó','po2'],['bǐng','bing3']]){
        const item=readingRecording(reading);assert.equal(item.token,token);
        assert.equal(item.batch,'reported-missing-1');assert.equal(item.reviewStatus,'pending-listening');
    }
    assert.notEqual(readingRecording('pó').url,readingRecording('bǐng').url);
});
test('textbook reading coverage snapshot is reproducible and bound to current resources',async()=>{
    const fs=await import('node:fs/promises');
    const {execFileSync}=await import('node:child_process');
    const snapshot=JSON.parse(await fs.readFile('../docs/读音资源覆盖检查-2026-11-11.json','utf8'));
    const actual=JSON.parse(execFileSync(process.execPath,['tools/check-reading-coverage.mjs'],{encoding:'utf8'}));
    assert.deepEqual(actual,snapshot);assert.equal(actual.books.length,12);assert.equal(actual.totals.characters,2983);
    assert.ok(actual.totals.noAudioCount>0);assert.ok(actual.totals.missingReadings>0);
    assert.ok(actual.missingReadings.every(item=>!['pó','bǐng'].includes(item.reading)));
});
