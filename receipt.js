// Receipts are drawn from the exact displayed pairs, not regenerated for export.
// Keep type at a readable size even when a user edits a long Japanese or English line.
function saveReceipt({cat,pack,title,lines}) {
  const canvas=document.createElement('canvas');
  const width=1200, pad=72, inner=width-2*pad;
  const ctx=canvas.getContext('2d');
  const ja='bold 36px "Noto Serif CJK JP",serif', en='italic 32px Georgia,serif';
  const heading='bold 54px "Noto Serif CJK JP",serif';
  function wrap(text,font) {
    ctx.font=font; const rows=[]; let line='';
    // Prefer word boundaries for English; split an unspaced run by code point only if necessary.
    for (const word of String(text).split(/(\s+)/u)) {
      if (!word) continue;
      if (line && ctx.measureText(line+word).width>inner) { rows.push(line.trimEnd()); line=''; }
      if (!line && !word.trim()) continue;
      if (ctx.measureText(word).width<=inner) { line+=word; continue; }
      for (const ch of word) {
        if (line && ctx.measureText(line+ch).width>inner) { rows.push(line); line=''; }
        line+=ch;
      }
    }
    if (line) rows.push(line.trimEnd()); return rows;
  }
  const titles=wrap(title,heading);
  const text=lines.map(([a,b])=>[wrap(a,en),wrap('――'+b,ja)]);
  const fictional=!!cat.fictionLabel, extra=fictional?49:0;
  const top=153+titles.length*72+36+extra;
  canvas.width=width; canvas.height=top+text.reduce((n,[a,b])=>n+72+a.length*43+b.length*49,0)+120;
  ctx.fillStyle=cat.pngPaper; ctx.fillRect(0,0,width,canvas.height);
  const accent=fictional?'#235c5a':'#9c3120';
  if(fictional){
    ctx.fillStyle='#2d775f'; ctx.fillRect(0,0,width,20);ctx.fillRect(0,canvas.height-20,width,20);
  }
  const write=(t,y,font,col)=>{ctx.font=font;ctx.fillStyle=col;ctx.fillText(t,pad,y);};
  write(cat.pngHead,76,'24px sans-serif','#605c50');
  write(cat.receipt+'　/　'+pack[0],131,'bold 34px sans-serif','#383b31');
  if(fictional) write('【'+cat.fictionLabel+'】',174,'bold 28px sans-serif',accent);
  titles.forEach((t,i)=>write(t,201+i*72+extra,heading,accent));
  let y=top;
  text.forEach(([a,b],i)=>{
    ctx.fillStyle='#b0a591'; ctx.fillRect(pad,y,inner,2); y+=54;
    a.forEach(t=>{write(t,y,en,'#615a4d'); y+=43;});
    b.forEach(t=>{write(t,y,ja,i===7?accent:'#272720'); y+=49;});
    y+=18;
  });
  ctx.fillStyle='#36362e'; ctx.fillRect(pad,y,inner,4);
  write(cat.footer,y+69,'bold 29px sans-serif','#484b3c');
  const a=document.createElement('a'); a.download=pack[1]+'-Works.png'; a.href=canvas.toDataURL('image/png'); a.click();
}
