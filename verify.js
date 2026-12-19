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
check('店は全八騎（8件）', data.length === 8, `actual=${data.length}`);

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
  // 全バリアント組合せで八節すべてが英日そろって生成できること（混合基数で全数え上げ）
  const counts = shop.slice(3).map((p) => p.split('|').length);
  const total = counts.reduce((a, b) => a * b, 1);
  let bad = 0;
  for (let n = 0; n < total; n++) {
    let rest = n;
    const v = counts.map((c) => { const r = rest % c; rest = Math.floor(rest / c); return r; });
    const lines = poem(k, v);
    if (lines.length !== 8) bad++;
    for (const [en, ja] of lines) {
      if (!en || !ja || en.includes('undefined') || ja.includes('undefined')) bad++;
    }
  }
  check(`${label}: 全${total.toLocaleString()}通りの組合せで八節が生成できる（候補数 ${counts.join('/')}）`, bad === 0, bad ? `bad=${bad}` : '');
  // 重複候補の検出（同一フィールド内の完全重複は品質低下として落とす）
  let dup = 0;
  for (const part of shop.slice(3)) {
    const vars = part.split('|');
    if (new Set(vars).size !== vars.length) dup++;
  }
  check(`${label}: フィールド内に重複候補がない`, dup === 0, dup ? `dupFields=${dup}` : '');
});

// --- index.html の機能フック ---
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
check('index.html が data.js を読み込む', html.includes('<script src="data.js"></script>'));
for (const id of ['shops', 'roll', 'undo', 'reset', 'copy', 'png', 'lines', 'title', 'seal']) {
  check(`要素 #${id} がある`, html.includes(`id="${id}"`));
}
check('編集ダイアログがある', html.includes('<dialog>') && html.includes('id="en"') && html.includes('id="ja"'));
check('固定（鍵）ボタンが生成される', html.includes('を固定'));
check('行ごとの再抽選（↻）がある', html.includes('↻') && html.includes('を再抽選'));
check('Undo の履歴スタックがある', html.includes('historyStack'));
check('再抽選が候補数に応じて選ぶ（2候補前提の XOR でない）', html.includes("split('|').length") && !html.includes('^=1'));
check('コピーが Clipboard API を使う', html.includes('navigator.clipboard.writeText'));
check('PNG 保存が canvas で生成される', html.includes('toDataURL'));

console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
