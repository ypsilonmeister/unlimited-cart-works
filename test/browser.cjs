// Optional end-to-end regression test. No runtime dependencies; see README.
const {chromium}=require('playwright'), A=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {createServer}=require('node:http'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),dir=process.env.QA_DIR;
const legacy=require('./legacy-v2.json');
if(dir) fs.mkdirSync(dir,{recursive:true});
const files=['index.html','style.css','app.js','receipt.js','data.js','chant-engine/engine.js','chant-engine/adapters/cart.js'];
const server=createServer((req,res)=>{
  const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(!files.includes(file)){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',({js:'text/javascript',css:'text/css',html:'text/html'})[file.split('.').pop()]+'; charset=utf-8');
  res.end(fs.readFileSync(path.join(root,file)));
});
const shot=(p,name)=>dir?p.screenshot({path:path.join(dir,name+'.png')}):Promise.resolve();
const texts=p=>p.locator('.line').evaluateAll(els=>els.map(el=>[el.querySelector('.en').textContent,el.querySelector('.ja').textContent]));
const locks=p=>p.locator('.tool[aria-pressed]').evaluateAll(els=>els.map(el=>el.getAttribute('aria-pressed')));
async function run(b,url,w,h,tag){
 const ctx=await b.newContext({viewport:{width:w,height:h},acceptDownloads:true});
 const p=await ctx.newPage(),errors=[]; p.on('pageerror',e=>errors.push(e.message)); await p.goto(url);
 A.equal(await p.locator('.line').count(),8); A.equal(await p.locator('#shops option').count(),30); A.ok(await p.locator('#undo').isDisabled());
 const m=await p.evaluate(()=>Object.fromEntries(['#roll','.row'].map(s=>[s,Math.round(document.querySelector(s).getBoundingClientRect().top)])));
 A.ok(m['.row']+60<h && m['#roll']+42<h,'first verse and primary action visible');
 A.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)); await shot(p,'receipt-'+tag);
 const row=p.locator('.row').nth(1), lock=row.locator('[aria-pressed]');
 await lock.click(); A.equal(await lock.getAttribute('aria-pressed'),'true'); A.ok(await lock.evaluate(el=>document.activeElement===el));
 const fixed=(await texts(p))[1]; await p.locator('#roll').click(); A.deepEqual((await texts(p))[1],fixed);
 await lock.click(); await row.getByRole('button',{name:'第2節を再抽選'}).click(); A.notDeepEqual((await texts(p))[1],fixed);
 await p.getByRole('button',{name:'麺',exact:true}).click(); A.equal(await p.locator('#shops option').count(),7);
 await p.locator('#shops').selectOption({label:'蒙古タンメン中本'}); A.ok((await texts(p))[5][0].endsWith('to fill my bowl.'));
 const edit=async(i,en,ja)=>{await p.locator('.line').nth(i).click(); await p.locator('#en').fill(en); await p.locator('#ja').fill(ja); await p.getByRole('button',{name:'反映して固定'}).click();};
 await edit(3,'Salt & steam '+'fall '.repeat(15)+'again.','湯気の向こうにある一杯。'.repeat(4));
 const preMix=await texts(p),preLocks=await locks(p); A.equal(preLocks[3],'true');
 A.ok(await p.locator('.line').nth(3).evaluate(el=>document.activeElement===el));
 await p.locator('#mix').click(); A.equal(await p.locator('#mix').getAttribute('aria-checked'),'true');
 const menu=await p.locator('#shops option').allTextContents();
 for(const s of (await p.locator('.source').allTextContents()).filter(v=>v.startsWith('語彙：')))
   for(const store of s.slice(3).split('・')) A.ok(menu.includes(store),'only noodles in the noodle mix');
 await p.locator('#undo').click(); A.equal(await p.locator('#mix').getAttribute('aria-checked'),'false');
 A.deepEqual(await texts(p),preMix); A.deepEqual(await locks(p),preLocks);
 await p.locator('#mix').click(); await edit(1,'Tomorrow & <img alt="yesterday"> are two bowls.','辛さは五、替玉はふたつ。🍜');
 A.equal(await p.locator('#seal').textContent(),'蒙古タンメン中本');
 const keeper=await texts(p), savedLocks=await locks(p),sources=await p.locator('.source').allTextContents();
 await p.evaluate(()=>scrollTo(0,0)); await shot(p,'noodle-'+tag);
 // Capture the actual button's clipboard payload. Real clipboard permission is not assumed on file://.
 await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__written=text;}}}));
 await p.locator('#copy').click(); const written=await p.evaluate(()=>window.__written); A.ok(written.includes('辛さは五')&&written.includes('Tomorrow & <img alt="yesterday">'));
 await p.locator('#share').click(); const shared=new URL(await p.evaluate(()=>window.__written)); A.match(shared.hash,/^#s=v2\./);
 if(url.startsWith('file:')) A.equal(shared.origin,'https://ypsilonmeister.github.io');
 const other=await ctx.newPage(); other.on('pageerror',e=>errors.push(e.message)); await other.goto(url+shared.hash);
 A.deepEqual(await texts(other),keeper); A.equal(await other.locator('#lines img').count(),0,'HTML-like input is printed as text'); A.deepEqual(await locks(other),savedLocks); A.deepEqual(await other.locator('.source').allTextContents(),sources);
 A.equal(await other.locator('#mix').getAttribute('aria-checked'),'true');
 const dl=other.waitForEvent('download'); await other.locator('#png').click(); const d=await dl; A.match(d.suggestedFilename(),/^NAKAMOTO-Works\.png$/);
 const png=fs.readFileSync(await d.path()); A.equal(png.toString('ascii',1,4),'PNG'); A.equal(png.readUInt32BE(16),1200); A.ok(png.readUInt32BE(20)>1100);
 if(dir) await d.saveAs(path.join(dir,'ticket-'+tag+'.png'));
 await other.evaluate(()=>location.hash='s=v2.invalid'); await other.waitForFunction(()=>document.querySelector('#msg').textContent.includes('読み込めません'));
 A.deepEqual(await texts(other),keeper); A.deepEqual(await locks(other),savedLocks);
 await other.evaluate(()=>location.hash='s=v1.0.0,0,0,0,0,0,0,0'); await other.waitForFunction(()=>document.querySelector('#seal').textContent==='ドンキ');
 A.equal(await other.locator('#mix').getAttribute('aria-checked'),'false'); A.ok((await texts(other))[5][0].endsWith('to fill my cart.'));
 for(const l of await other.locator('.tool[aria-pressed]').all()) await l.click();
 A.ok(await other.locator('#roll').isDisabled()); A.ok(await other.locator('#roll2').isDisabled());
 await other.locator('summary').click(); await other.locator('#reset').click(); A.ok(await other.locator('#roll').isEnabled());
 if(w<760){const before=await texts(other); await other.locator('#roll2').click(); A.notDeepEqual(await texts(other),before);}
 await other.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined});document.execCommand=()=>false;});
 await other.locator('#copy').click(); A.ok(await other.locator('#manual').isVisible());
 A.ok((await other.locator('#manual-text').inputValue()).includes('Unlimited Donki Works.'));
 await other.locator('#manual-close').click(); A.ok(await other.locator('#manual').isHidden());
 await other.goto(url+'#s='+legacy.token);
 await other.waitForFunction(()=>document.querySelector('#seal').textContent==='蒙古タンメン中本');
 A.deepEqual(await texts(other),legacy.lines.map(([en,ja])=>[en,'――'+ja]),'pre-rail v2 token restores unchanged');
 A.deepEqual(await locks(other),legacy.locks.map(String));
 A.equal(await other.locator('#seal').textContent(),legacy.seal);
 await other.goto(url+'#s='+legacy.legacyV1.token);
 await other.waitForFunction(()=>document.querySelector('#lines .row:nth-child(3) .ja').textContent!=='――旧共有の編集済みの節');
 A.deepEqual(await texts(other),legacy.legacyV1.lines.map(([en,ja])=>[en,'――'+ja]),'pre-rail mixed v1 token restores unchanged');
 await other.getByRole('button',{name:'鉄',exact:true}).click();
 A.equal(await other.locator('#brand').textContent(),'聖鉄戦争');
 A.equal(await other.locator('#ticket-en').textContent(),'IMAGINARY RAIL TICKET');
 A.match(await other.locator('#fiction-label').textContent(),/架空.*使用不可/);
 if(await other.locator('details').getAttribute('open')!==null)await other.locator('summary').click();
 await other.evaluate(()=>scrollTo(0,0));await other.locator('#msg').waitFor({state:'hidden'});await shot(other,'rail-initial-'+tag);
 const railOptions=await other.locator('#shops option').allTextContents();
 A.equal(railOptions.length,16);
 for(const name of railOptions) {
   await other.locator('#shops').selectOption({label:name});
   A.equal(await other.locator('#seal').textContent(),name);
   A.ok((await texts(other))[5][0].endsWith('to reach my destination.'));
   A.equal((await texts(other)).length,8);
   A.ok(await other.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'rail ticket does not overflow');
   if(name==='阪急'){
     A.equal(await other.locator('#title').textContent(),'無限のマルーン');
     const checkMaroon=async()=>{
       const lines=await texts(other);
       A.equal(lines[0][1],'――体はマルーンで出来ている');
       A.match(lines[7][1],/^――その体は、きっとマルーンで出来ていた/);
       A.equal(await other.locator('#seal').textContent(),'阪急');
     };
     await checkMaroon();
     await other.locator('#roll').click();await checkMaroon();
     await other.getByRole('button',{name:'第8節を再抽選'}).click();await checkMaroon();
     const firstClosing=(await texts(other))[7][1];
     await other.getByRole('button',{name:'第8節を再抽選'}).click();await checkMaroon();
     const secondClosing=(await texts(other))[7][1];
     A.notEqual(firstClosing,secondClosing);
     A.match(firstClosing+' '+secondClosing,/無限のマルーン/);
     await other.locator('#mix').click();await checkMaroon();
     await other.locator('#mix').click();await checkMaroon();
     await other.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__written=text;}}}));
     await other.locator('#share').click();
     const hankyuShare=new URL(await other.evaluate(()=>window.__written));
     const restored=await ctx.newPage();restored.on('pageerror',e=>errors.push(e.message));await restored.goto(url+hankyuShare.hash);
     A.deepEqual(await texts(restored),await texts(other));A.equal(await restored.locator('#seal').textContent(),'阪急');
     await restored.close();
   }
 }
 await other.locator('.line').nth(2).click();
 await other.locator('#en').fill('This voyage will be remembered.');await other.locator('#ja').fill('旅の記憶は消えない。');await other.getByRole('button',{name:'反映して固定'}).click();
 const beforeRailMix=await texts(other),beforeRailLocks=await locks(other);
 await other.locator('#mix').click();
 for(let i=0;i<6;i++){
   await other.locator('#roll').click();
   for(const s of (await other.locator('.source').allTextContents()).filter(v=>v.startsWith('語彙：')))
     for(const name of s.slice(3).split('・')) A.ok(railOptions.includes(name),'rail vocabulary remains in rail');
 }
 await other.locator('#mix').click();await other.locator('#undo').click();
 A.equal(await other.locator('#mix').getAttribute('aria-checked'),'true');
 // Category switching clears locks; Undo restores the previous fictional ticket including all its picks.
 const mixedRail=await texts(other);
 await other.getByRole('button',{name:'店',exact:true}).click(); A.equal(await other.locator('#shops option').count(),30); A.ok(await other.locator('#fiction-label').isHidden());
 await other.locator('#undo').click();A.deepEqual(await texts(other),mixedRail);
 await other.locator('.line').nth(1).click(); await other.locator('#en').fill('Arrive at <img alt="station">.'); await other.locator('#ja').fill('次の駅へ。🚃'); await other.getByRole('button',{name:'反映して固定'}).click();
 const railLines=await texts(other),railLocks=await locks(other),railSources=await other.locator('.source').allTextContents();
 await other.evaluate(()=>scrollTo(0,0));await other.locator('#msg').waitFor({state:'hidden'});await shot(other,'rail-'+tag);
 await other.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__written=text;}}}));
 await other.locator('#share').click();const railURL=new URL(await other.evaluate(()=>window.__written));
 const railRestored=await ctx.newPage();railRestored.on('pageerror',e=>errors.push(e.message));await railRestored.goto(url+railURL.hash);
 A.deepEqual(await texts(railRestored),railLines);A.deepEqual(await locks(railRestored),railLocks);A.deepEqual(await railRestored.locator('.source').allTextContents(),railSources); A.equal(await railRestored.locator('#lines img').count(),0);
 const railUndo=await railRestored.locator('#undo').isEnabled();
 await railRestored.evaluate(()=>location.hash='s=v1.yaminabe-rail~0.0:0,0:0,0:0,0:0,0:0,0:0,0:0,0:0');
 await railRestored.waitForFunction(()=>document.querySelector('#msg').textContent.includes('読み込めません'));
 A.deepEqual(await texts(railRestored),railLines); A.equal(await railRestored.locator('#undo').isEnabled(),railUndo);
 await railRestored.evaluate(()=>{window.__painted=[];const native=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(t,...args){window.__painted.push(t);return native.call(this,t,...args);};});
 const rd=railRestored.waitForEvent('download');await railRestored.locator('#png').click();const railDownload=await rd;const railPng=fs.readFileSync(await railDownload.path());
 const painted=await railRestored.evaluate(()=>window.__painted.join(' '));A.match(painted,/架空の詠唱券・使用不可/);A.match(painted,/次の駅へ。🚃/);
 A.equal(railPng.toString('ascii',1,4),'PNG');A.equal(railPng.readUInt32BE(16),1200);
 if(dir) await railDownload.saveAs(path.join(dir,'rail-ticket-'+tag+'.png'));
 // A single Undo of the switch into a mix returns to the complete original edited rail ticket.
 await other.locator('#mix').click();await other.locator('.line').nth(2).click();await other.locator('#en').fill(beforeRailMix[2][0]);await other.locator('#ja').fill(beforeRailMix[2][1].slice(2));await other.getByRole('button',{name:'反映して固定'}).click();
 await other.locator('#mix').click();await other.locator('#undo').click();A.deepEqual(await texts(other),beforeRailMix);A.deepEqual(await locks(other),beforeRailLocks);
 A.deepEqual(errors,[]); console.log('PASS',tag,m,'PNG',png.readUInt32BE(16)+'×'+png.readUInt32BE(20),'rail PNG',railPng.readUInt32BE(16)+'×'+railPng.readUInt32BE(20),'rail16, legacy v2, mixed URL'); await ctx.close();
}
(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{const url='http://127.0.0.1:'+server.address().port+'/'; await run(b,url,360,740,'360'); await run(b,url,1363,936,'1363'); await run(b,pathToFileURL(path.join(root,'index.html')).href,390,844,'390-file');}
 finally{await b.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
