
// 状態管理・抽選は chant-engine（submodule）に委譲し、このファイルは画面操作を持つ
const $=s=>document.querySelector(s)
const MIXIDS=categories.map(c=>c.mixId)
const catIdOf=k=>packCat[data[k][0]]||'shop'
const packIdsFor=cat=>data.flatMap((_,k)=>catIdOf(k)===cat?[String(k)]:[]);
const engine=ChantEngine.createChantEngine(CartAdapter.cartConfig(data,{
mixedPackIds:MIXIDS.filter(id=>id!=='yaminabe'),
bowlPackIds:packIdsFor('men'),
railPackIds:packIdsFor('rail'),
shortNames:{'ラーメン二郎':'二郎','天下一品':'天一','蒙古タンメン中本':'中本','セブン-イレブン':'セブン','マツモトキヨシ':'マツキヨ','ヴィレッジヴァンガード':'ビレバン','紀伊國屋書店':'紀伊國屋','業務スーパー':'業スー','東急ハンズ':'ハンズ','ヨドバシカメラ':'ヨドバシ','阪急':'マルーン'},
mixedPoolFor(baseId){return packIdsFor(catIdOf(Number(baseId||'0')))}
}))
const categoryById = Object.fromEntries(categories.map(c => [c.id, c]));
const packsByCat = Object.fromEntries(categories.map(c => [c.id, data.flatMap(([name], i) =>
  catIdOf(i) === c.id ? [{id:String(i), name}] : [])]));
const categoryButtons = new Map();
let currentList, editing, noticeTimer;

function makeButton(parent, text, click) {
  const button=document.createElement('button');
  button.type='button'; button.textContent=text; button.addEventListener('click', click); parent.append(button);
  return button;
}
function notice(text) {
  clearTimeout(noticeTimer); $('#msg').textContent=text;
  noticeTimer=setTimeout(()=>{ $('#msg').textContent=''; }, 3200);
}
function presentation() {
  const s=engine.getState(), mixed=MIXIDS.includes(s.packId), base=mixed?(s.basePackId||'0'):s.packId;
  const cat=categories.find(c=>c.mixId===s.packId)||categoryById[catIdOf(Number(base))];
  return {s,cat,mixed,base,pack:data[Number(base)]};
}

categories.forEach(c => {
  const b=makeButton($('#cats'), c.label, () => {
    if (presentation().cat.id===c.id) return;
    engine.setPack(packsByCat[c.id][0].id); render();
  });
  categoryButtons.set(c.id,b);
});
$('#shops').onchange=ev=>{ engine.setPack(ev.target.value); render(); };

const rows=Array.from({length:8}, (_,i) => {
  const row=document.createElement('div'); row.className='row'; $('#lines').append(row);
  const line=makeButton(row,'',()=>{
    const [e,j]=engine.getLines()[i]; editing=i;
    $('#en').value=e; $('#ja').value=j;
    $('#edit-title').textContent='第'+(i+1)+'節を編集'; $('#editor').showModal();
  });
  line.className='line';
  const source=document.createElement('span'), en=document.createElement('i'), ja=document.createElement('span');
  source.className='source'; en.className='en'; en.lang='en'; ja.className='ja'; line.append(source,en,ja);
  const lock=makeButton(row,'',()=>{engine.toggleLock(i); render();}); lock.className='tool';
  lock.setAttribute('aria-label','第'+(i+1)+'節を固定');
  lock.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="2"/><path/><path d="M12 14v3"/></svg>';
  const redo=makeButton(row,'↻',()=>{engine.rollUnit(i); render();}); redo.className='tool';
  redo.setAttribute('aria-label','第'+(i+1)+'節を再抽選');
  return {line,source,en,ja,lock,redo};
});

function render() {
  const {s,mixed,base,pack,cat}=presentation();
  const menu=packsByCat[cat.id];
  document.body.dataset.cat=cat.id; document.title=cat.title+' ｜ '+cat.sub;
  $('#brand').textContent=cat.title; $('#sub').textContent=cat.sub;
  $('#tagline').textContent=cat.tagline;
  $('#pack-label').textContent=cat.picker+'（'+menu.length+'）';
  $('#mixlabel').textContent=cat.mixLabel;
  $('#mix').setAttribute('aria-checked',String(mixed));
  categoryButtons.forEach((b,id)=>b.setAttribute('aria-pressed',String(id===cat.id)));
  if (currentList!==cat.id) {
    $('#shops').replaceChildren(...menu.map(({id,name})=>new Option(name,id))); currentList=cat.id;
  }
  $('#shops').value=base;
  $('#ticket-en').textContent=cat.ticketEn;
  $('#receipt-head').textContent=cat.title+'　/　'+cat.receipt;
  $('#receipt-foot').textContent=cat.footer; $('#seal').textContent=pack[0];
  $('#fiction-label').textContent=cat.fictionLabel||''; $('#fiction-label').hidden=!cat.fictionLabel;
  $('#title').textContent=mixed?cat.mixName:pack[2]; $('#undo').disabled=!engine.historyLength();
  engine.getLines().forEach(([e,j],i)=>{
    const ui=rows[i], locked=!!s.locks[i];
    ui.en.textContent=e; ui.ja.textContent='――'+j;
    ui.lock.setAttribute('aria-pressed',String(locked));
    ui.lock.querySelector('path').setAttribute('d',locked?'M8 10V7a4 4 0 0 1 8 0v3':'M8 10V7a4 4 0 0 1 8 0');
    ui.redo.disabled=locked;
    ui.source.hidden=!mixed;
    if (mixed) {
      // The adapter maps verses to slots (the second borrows two); the closing verse is always the base.
      const slots=CartAdapter.LINE_SLOTS[i];
      const origins=[...new Set(slots.map(slot=>data[Number(s.picks[slot].pack)][0]))];
      // A line override may be typed by a person OR a generated closing variant. Do not claim its provenance.
      ui.source.textContent=s.edits[i]!==undefined||slots.some(slot=>Object.hasOwn(s.overrides,slot))?'個別の節':
        i===7?'結句：'+pack[0]:'語彙：'+origins.join('・');
    }
  });
  $('#roll').disabled=s.locks.every(Boolean); $('#roll2').disabled=$('#roll').disabled;
}

function roll() {
  if (presentation().mixed) engine.rollAll({full:true}); else engine.rollAll();
  render(); notice('新しい八節を発券しました');
}
$('#roll').onclick=roll; $('#roll2').onclick=roll;
$('#mix').onclick=()=>{
  const {mixed,cat,base}=presentation();
  if(mixed) engine.setPack(base);
  else engine.batch(()=>{ engine.setPack(cat.mixId); engine.rollAll({full:true}); });
  render();
};
$('#undo').onclick=()=>{engine.undo(); render(); notice('ひとつ前の詠唱に戻しました');};
$('#reset').onclick=()=>{engine.reset(); render(); notice('初期詠唱に戻しました');};
$('#cancel').onclick=()=>$('#editor').close();
$('#editor form').onsubmit=ev=>{
  ev.preventDefault();
  const fields=[$('#en'),$('#ja')], pair=fields.map(f=>f.value.trim());
  const blank=fields.find(f=>!f.value.trim());
  if(blank){blank.setCustomValidity('空白だけでは登録できません。'); blank.reportValidity(); blank.setCustomValidity(''); return;}
  engine.setEdit(editing,pair); $('#editor').close(); render(); notice('第'+(editing+1)+'節を編集して固定しました');
};

async function copy(text, okText) {
  try {
    await navigator.clipboard.writeText(text); notice(okText); return;
  } catch { /* Browsers without clipboard permission have a visible fallback. */ }
  const area=$('#manual-text'); area.value=text;
  $('#manual').showModal(); area.focus(); area.select();
  try { if(document.execCommand('copy')) { $('#manual').close(); notice(okText); } } catch {}
}
$('#manual-close').onclick=()=>$('#manual').close();
$('#copy').onclick=()=>copy(engine.getCopyText(),'八節をコピーしました');
$('#share').onclick=()=>{
  const url=new URL(location.protocol==='file:'?'https://ypsilonmeister.github.io/unlimited-cart-works/':location.href);
  try {url.hash='s='+engine.encodeSnapshot();} catch {notice('共有URLに収まりません。全文コピーまたはPNGで保存してください。'); return;}
  copy(url.href,'編集・固定を含む共有URLをコピーしました');
};
$('#png').onclick=()=>{
  const {cat,pack,mixed}=presentation();
  saveReceipt({cat,pack,title:mixed?cat.mixName:pack[2],lines:engine.getLines()});
};
function restore() {
  const match=location.hash.match(/^#s=([^&]*)/);
  if(!match) return;
  let ok=false;
  try {
    ok=engine.batch(()=>{
      if(!engine.decodeShare(match[1])) return false;
      const {s,cat,mixed,base}=presentation();
      // The app's categories are disjoint; a malformed token cannot pair a
      // category's virtual pack with an unrelated carrier or vocabulary.
      const allowed=mixed?packIdsFor(cat.id):[base];
      if (catIdOf(Number(base))!==cat.id || s.picks.some(p=>!allowed.includes(p.pack)))
        throw new Error('Share contains incompatible packs');
      return true;
    });
  } catch { /* batch restores the previous poem and Undo on a mismatch */ }
  if (!ok) { notice('共有URLを読み込めません。今の詠唱は変えていません。'); return; }
  notice('共有された詠唱を復元しました');
}
window.addEventListener('hashchange',()=>{restore(); render();});
restore(); render();
