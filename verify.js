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
const data = eval(dataCode + '\n; data');
check('data.js が読み込める', Array.isArray(data));
check('店が8件以上ある', data.length >= 8, `actual=${data.length}`);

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
    ['Have endured ' + h + ' to fill my cart.', '彼の者は常に独り　' + H],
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
        const e = createChantEngine(cartConfig(data, {}));
        if (!e.decodeShare('v1.' + k + '.' + v.join(','))) { bad++; continue; }
        total++;
        const lines = e.getLines();
        if (lines.length !== 8 || JSON.stringify(lines) !== JSON.stringify(poem(k, v))) bad++;
      }
    });
  });
  check(`エンジン経由の生成が現行 poem() と一致（全候補カバレッジ ${total}件）`, bad === 0, bad ? `bad=${bad}` : '');
} else {
  check('chant-engine submodule がある（結合検証のため要チェックアウト）', false, 'submodule 未取得');
}

console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
