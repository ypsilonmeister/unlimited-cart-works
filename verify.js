// 聖買戦争 Unlimited Cart Works — 語彙データと機能フックの検証
// 使い方: node verify.js
const fs = require('fs');
const path = require('path');

let failures = 0;
function check(name, ok, detail = '') {
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + (detail ? ' — ' + detail : ''));
  if (!ok) failures++;
}

// --- data.js ---
const dataCode = fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8');
const {data, categories, packCat} = eval(dataCode + '\n; ({data, categories, packCat})');
const railNames=['JR東日本','JR東海','京急','東急','小田急','京王','京成','東京メトロ','JR西日本','阪急','京阪','近鉄','東武','西武','名鉄','南海'];
const catOf=i=>packCat[data[i][0]]||'shop';
const idsOf=c=>data.flatMap((_,i)=>catOf(i)===c?[String(i)]:[]);
check('data.js が読み込める', Array.isArray(data));
check('分類が店・麺・鉄',categories.map(c=>c.id).join('/')==='shop/men/rail');
check('店30・麺7・鉄16',idsOf('shop').length===30 && idsOf('men').length===7 && idsOf('rail').length===16);
check('鉄道のパック順序と旧37件の番号を維持',JSON.stringify(data.slice(37).map(row=>row[0]))===JSON.stringify(railNames));
// Legacy v1 links store positional IDs; preserve the original 37 names and their order. Any future data edit
// should intentionally review this baseline checksum rather than silently changing existing links.
check('旧37パックの語彙・順序を維持',require('node:crypto').createHash('sha256').update(JSON.stringify(data.slice(0,37))).digest('hex')==='b41ec394f44b1504d227e2225667fc3480ce9bc33bb37edcb3ccaf66f54756f7');

const SLOTS = [[0], [1, 2], [3], [4], [5], [6], [7], []];
// index.html の poem() と同じ組み立てを再現する
function poem(k, v) {
  const [n, e, t, ...parts] = data[k];
  const [[a], [b, B], [c, C], [d, D], [f, F], [g, G], [h, H], [i, I]] =
    parts.map((p, j) => p.split('|')[v[j]].split('/'));
  return [
    ['I am the bone of my ' + a + '.', '体は' + n + 'で出来ている'],
    [b + ' is my body, and ' + c + ' is my blood.', '血潮は' + B + 'で　心は' + C],
    ['I have seen over a thousand ' + d + '.', '幾たびの' + D + 'を越えて不敗'],
    ['Unknown to ' + f + ',', 'ただの一度も' + F],
    ['Nor known to ' + g + '.', 'ただの一度も' + G],
    ['Have endured ' + h + (catOf(k)==='rail'?' to reach my destination.':' to fill my cart.'), '彼の者は常に独り　' + H],
    ['Yet, these hands will never hold ' + i + '.', '故に、' + I],
    ['So as I pray, Unlimited ' + e + ' Works.', 'その体は、きっと' + n + 'で出来ていた'],
  ];
}

data.forEach((shop, k) => {
  const label = shop[0];
  check(`${label}: フィールド数 11（名前・英名・称号＋8節分）`, shop.length === 11, `actual=${shop.length}`);
  // 生成チェック: 組合せ総数が上限以下なら全数え上げ、それを超えたら
  // 「全候補を最低1回は使う生成」＋「決定的サンプリング」で代替する
  const counts = shop.slice(3).map((p) => p.split('|').length);
  if(catOf(k)==='rail') {
    check(`${label}: 各枠10候補（80候補）`,counts.every(c=>c===10),counts.join('/'));
    check(`${label}: 英日ペアが欠落していない`,shop.slice(3).every((p,j)=>p.split('|').every(v=>j===0?!v.includes('/')&&!!v.trim():v.split('/').length===2&&v.split('/').every(x=>!!x.trim()))));
  }
  const total = counts.reduce((a, b) => a * b, 1);
  const FULL_LIMIT = 2000000;
  let bad = 0;
  const checkV = (v) => {
    const lines = poem(k, v);
    if (lines.length !== 8) bad++;
    for (const [en, ja] of lines) {
      if (!en || !ja || en.includes('undefined') || ja.includes('undefined')) bad++;
    }
  };
  if (total <= FULL_LIMIT) {
    for (let n = 0; n < total; n++) {
      let rest = n;
      checkV(counts.map((c) => { const r = rest % c; rest = Math.floor(rest / c); return r; }));
    }
    check(`${label}: 全${total.toLocaleString()}通りの組合せで八節が生成できる（候補数 ${counts.join('/')}）`, bad === 0, bad ? `bad=${bad}` : '');
  } else {
    // 全候補カバレッジ: 各枠の各候補を最低1回使うベクトルで生成する
    counts.forEach((c, j) => {
      for (let idx = 0; idx < c; idx++) {
        const v = Array(8).fill(0); v[j] = idx; checkV(v);
      }
    });
    // 決定的サンプリング（mulberry32、種は店番号）で 2000 通り
    let seed = 1234567 + k * 99991;
    const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (let n = 0; n < 2000; n++) checkV(counts.map((c) => Math.floor(rnd() * c)));
    check(`${label}: 全候補カバレッジ＋サンプリング2,000通りで八節が生成できる（候補数 ${counts.join('/')}、組合せ総数 ${total.toLocaleString()}）`, bad === 0, bad ? `bad=${bad}` : '');
  }
  // 重複候補の検出（同一フィールド内の完全重複は品質低下として落とす）
  let dup = 0;
  for (const part of shop.slice(3)) {
    const vars = part.split('|');
    if (new Set(vars).size !== vars.length) dup++;
  }
  check(`${label}: フィールド内に重複候補がない`, dup === 0, dup ? `dupFields=${dup}` : '');
});

// --- index.html の機能フック ---
const html = ['index.html', 'app.js', 'receipt.js'].map(file => fs.readFileSync(path.join(__dirname, file), 'utf8')).join('\n');
check('index.html が data.js を読み込む', html.includes('<script src="data.js"></script>'));
for (const id of ['shops', 'roll', 'undo', 'reset', 'copy', 'png', 'share', 'roll2', 'lines', 'title', 'seal']) {
  check(`要素 #${id} がある`, html.includes(`id="${id}"`));
}
check('編集ダイアログがある', html.includes('<dialog ') && html.includes('id="en"') && html.includes('id="ja"'));
check('固定（鍵）ボタンが生成される', html.includes('を固定'));
check('行ごとの再抽選（↻）がある', html.includes('↻') && html.includes('を再抽選'));
check('chant-engine（submodule）を使う', html.includes('chant-engine/engine.js') && html.includes('chant-engine/adapters/cart.js') && html.includes('createChantEngine'));
check('共有URLがある', html.includes('encodeSnapshot') && html.includes('decodeShare'));
check('コピーが Clipboard API を使う', html.includes('navigator.clipboard.writeText'));
check('PNG 保存が canvas で生成される', html.includes('toDataURL'));

// --- chant-engine との結合（submodule がある場合のみ） ---
const enginePath = path.join(__dirname, 'chant-engine', 'engine.js');
const adapterPath = path.join(__dirname, 'chant-engine', 'adapters', 'cart.js');
if (fs.existsSync(enginePath) && fs.existsSync(adapterPath)) {
  const { createChantEngine } = require(enginePath);
  const { cartConfig } = require(adapterPath);
  check('エンジンの現在回避は厳密方式（現在を除く等確率）', fs.readFileSync(enginePath, 'utf8').includes('厳密に除いた'));
  let bad = 0, total = 0;
  data.forEach((shop, k) => {
    const counts = shop.slice(3).map((p) => p.split('|').length);
    counts.forEach((c, j) => {
      for (let idx = 0; idx < c; idx++) {
        const v = Array(8).fill(0); v[j] = idx;
        const e = createChantEngine(cartConfig(data, {railPackIds:idsOf('rail')}));
        if (!e.decodeShare('v1.' + k + '.' + v.join(','))) { bad++; continue; }
        total++;
        const lines = e.getLines();
        if (lines.length !== 8 || JSON.stringify(lines) !== JSON.stringify(poem(k, v))) bad++;
      }
    });
  });
  check(`エンジン経由の生成が現行 poem() と一致（全候補カバレッジ ${total}件）`, bad === 0, bad ? `bad=${bad}` : '');
  const options={mixedPackIds:categories.map(c=>c.mixId),railPackIds:idsOf('rail'),bowlPackIds:idsOf('men'),
    mixedPoolFor(base){return idsOf(catOf(Number(base||0)));}};
  const e=createChantEngine(cartConfig(data,options));
  let mixedBad=0, roundtrips=0;
  for(const cat of categories) {
    const allowed=idsOf(cat.id);
    for(const id of allowed) {
      e.setPack(id); e.setPack(cat.mixId);
      for(let n=0;n<40;n++){
        e.rollAll({full:true});
        const state=e.getState();
        if(state.picks.some(p=>!allowed.includes(p.pack))) mixedBad++;
        const token=e.encodeSnapshot(), e2=createChantEngine(cartConfig(data,options));
        if(!e2.decodeShare(token)||JSON.stringify(e2.getLines())!==JSON.stringify(e.getLines())) mixedBad++;
        roundtrips++;
      }
    }
  }
  check('全53召喚先の闇鍋抽選＋v2復元（'+roundtrips+'件）',mixedBad===0,'混合越境・復元不一致='+mixedBad);

} else {
  check('chant-engine submodule がある（結合検証のため要チェックアウト）', false, 'submodule 未取得');
}

console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
