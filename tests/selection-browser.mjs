// Exercise the production build, with its own COCO model, on the failures seen in the public scanner.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
const server=spawn('python',['-m','http.server','8791','--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});
const url='http://127.0.0.1:8791/',shots=process.env.FRUITSCAN_SCREENSHOTS;
let browser;
try{
 for(let i=0;i<40;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,120));}
 browser=await chromium.launch({executablePath:process.env.FRUITSCAN_CHROMIUM_BIN||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const errors=[],model=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().includes('/model/'))model.push(r.url());});
 const click=s=>p.locator(s).first().click(),shot=async name=>{if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:shots+'/'+name+'.png'});}};
 await p.goto(url);await click('#models-start');await p.waitForTimeout(900);assert.equal(model.length,0);await click('#models-back');
 for(const [kind,label] of Object.entries({pear:'Peer',lemon:'Citroen',avocado:'Avocado',orange:'Sinaasappel',apple:'Appel'})){
  await p.setInputFiles('#file','tests/fixtures/isolated-fruits/'+kind+'.jpg');
  await p.waitForFunction(()=>['Herkend','Tik op een vrucht'].includes(document.querySelector('#status').textContent),null,{timeout:65000});
  const proposed=p.locator('.target[data-proposal=true]');
  assert.equal(await p.locator('.property-label:visible').count(),0);
  assert.equal(await p.locator('#reference-canvas').isVisible(),false);
  if(await proposed.count()){
   console.log(kind,'proposal',await proposed.first().locator('.target-name').innerText());
   assert.ok(await p.locator('#quick').isVisible());
   assert.match(await p.locator('.quick-fact').innerText(),/kcal.*100 g/);
   if(kind==='pear')await shot('first-info');
   if(kind==='apple')await click('.quick-action');
   else await proposed.first().click();
   assert.equal(await p.locator('#manual-pane').isVisible(),false);
   assert.equal(await p.locator('[data-layer=structure]').getAttribute('aria-pressed'),'true');
   assert.match(await p.locator('#fruit-science').innerText(),/Voorbeeld/);
   await click('#change-kind');
  }else await p.mouse.click(195,422);
  assert.ok(await p.locator('#manual-pane').isVisible());
  assert.equal(await p.locator('#nutrition-pane').isVisible(),false);
  assert.equal(await p.locator('#reference-canvas').isVisible(),false);
  if(kind==='pear')await shot('change-pear');
  await click('[data-manual='+kind+']');
  assert.equal(await p.locator('#fruit-label').innerText(),label);
  const target=p.locator('.target[data-proposal=false]').first();
  assert.equal(await target.getAttribute('data-registration'),'registered',kind+' must recover an outline');
  await click('[data-layer=structure]');
  assert.equal(await p.locator('#reference-view').getAttribute('data-kind'),kind);
  if(kind==='pear'){
   assert.doesNotMatch(await p.locator('#layers').innerText(),/Partjes/);
   await click('#change-kind');await click('[data-manual=pear]');await shot('corrected-pear');
  }
  if(kind==='apple'){
   await p.locator('#reference-label').filter({hasText:'7/19'}).waitFor();
   const b=await p.locator('#reference-canvas').boundingBox();
   await p.mouse.move(b.x+.22*b.width,b.y+.5*b.height);await p.mouse.down();
   await p.mouse.move(b.x+.61*b.width,b.y+.5*b.height,{steps:6});await p.mouse.up();
   await p.waitForFunction(()=>Number(document.querySelector('#ct-depth').value)>7);
   await p.locator('#reference-label').filter({hasText:/1[0-9]\/19/}).waitFor();await shot('swipe-apple');
   await click('#close-inspector');await click('#scan-layer');await click('#fit-photo');
   assert.equal(await p.locator('#photo').evaluate(e=>getComputedStyle(e).objectFit),'cover');
   await click('#fit-photo');await click('#view-back');
  }
  console.log('PASS reviewed',kind);
 }
 assert.ok(model.length>=6);
 for(const file of ['apple_banana','apple_orange_1','banana_orange']){
  await p.setInputFiles('#file','public/fixtures/'+file+'.jpg');await p.locator('.target').first().waitFor();
  const ids=()=>p.locator('.target').evaluateAll(nodes=>nodes.map(e=>e.dataset.id));
  const before=await ids();assert.equal(await p.locator('.property-label:visible').count(),0);
  if(file==='banana_orange'){
   assert.ok(before.length>=2);
   await p.locator('.target').filter({hasText:'Sinaasappel'}).first().click();assert.ok(!await p.locator('#manual-pane').isVisible());await click('#change-kind');await click('[data-manual=orange]');
   assert.deepEqual(await ids(),before);assert.equal(await p.locator('.target[data-proposal=true]').count(),before.length-1);
  }
  console.log('PASS neighbouring tracks',file,before);
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();}
