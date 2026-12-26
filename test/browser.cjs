// Optional end-to-end regression test. No runtime dependencies; see README.
const {chromium}=require('playwright'), A=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {createServer}=require('node:http'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),dir=process.env.QA_DIR;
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
 await other.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:undefined});document.execCommand=()=>false;});
 await other.locator('#copy').click(); A.ok(await other.locator('#manual').isVisible());
 A.ok((await other.locator('#manual-text').inputValue()).includes('Unlimited Donki Works.'));
 await other.locator('#manual-close').click(); A.ok(await other.locator('#manual').isHidden());
 A.deepEqual(errors,[]); console.log('PASS',tag,m,'PNG',png.readUInt32BE(16)+'×'+png.readUInt32BE(20),'v2 URL '+shared.href.length+' chars'); await ctx.close();
}
(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{const url='http://127.0.0.1:'+server.address().port+'/'; await run(b,url,360,740,'360'); await run(b,url,1363,936,'1363'); await run(b,pathToFileURL(path.join(root,'index.html')).href,390,844,'390-file');}
 finally{await b.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
