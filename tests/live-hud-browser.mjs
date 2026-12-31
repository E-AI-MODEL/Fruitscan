// Production detector + live simulated camera, using the existing licensed banana fixture.
// No private user footage, and no mocked recognition. The motion is synthetic.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
const server=spawn('python',['-m','http.server','8798','--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});
const url='http://127.0.0.1:8798/';
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({executablePath:process.env.FRUITSCAN_CHROMIUM_BIN||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const [width,height] of [[1440,900],[390,844]]){
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<600,isMobile:width<600});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(45000);
  await p.addInitScript(()=>{
   navigator.mediaDevices.getUserMedia=async()=>{
    const img=new Image();img.src='/fixtures/banana-single.jpg';await img.decode();
    const c=Object.assign(document.createElement('canvas'),{width:640,height:480}),g=c.getContext('2d');
    window.motionX=0;window.blank=false;
    const draw=()=>{g.fillStyle='#777';g.fillRect(0,0,640,480);if(!window.blank){const k=Math.min(560/img.width,440/img.height),w=img.width*k,h=img.height*k;g.drawImage(img,(640-w)/2+window.motionX,(480-h)/2,w,h);}};
    draw();setInterval(draw,33);return c.captureStream(30);
   };
  });
  await p.goto(url);await p.locator('#start').click();
  await p.waitForFunction(()=>[...document.querySelectorAll('.target')].some(e=>!e.hidden&&e.textContent.includes('Banaan')));
  const target=p.locator('.target').filter({hasText:'Banaan'}).first();
  const layer=n=>p.locator('[data-rail-layer='+n+']');
  const live=async()=>{assert.equal(await p.locator('#camera').evaluate(v=>v.paused),false);assert.equal(await p.locator('#inspector').isVisible(),false);assert.equal(await p.locator('#manual-pane').isVisible(),false);};
  await live();
  await p.waitForFunction(()=>[...document.querySelectorAll('.property-label')].some(e=>!e.hidden&&e.textContent.includes('Water')));
  assert.ok(await target.locator('.target-meter').isVisible());
  assert.equal(await layer('scan').getAttribute('aria-pressed'),'true');
  await p.locator('#layer-switch').click();
  await layer('structure').click();await live();assert.equal(await layer('structure').getAttribute('aria-pressed'),'true');
  await p.waitForFunction(()=>[...document.querySelectorAll('.property-label')].some(e=>!e.hidden&&/Schil/i.test(e.textContent)));
  assert.ok(await p.locator('#overlay').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>160)));
  await p.locator('#layer-switch').click();await layer('nutrition').click();await live();
  await p.waitForFunction(()=>[...document.querySelectorAll('.property-label')].some(e=>!e.hidden&&/Water/i.test(e.textContent)));
  const before=await target.boundingBox();
  await p.evaluate(()=>{window.motionX=30;});await p.waitForTimeout(1400);
  assert.ok(before);
  await p.waitForFunction(x=>[...document.querySelectorAll('.target')].some(e=>!e.hidden&&e.textContent.includes('Banaan')&&Math.abs(e.getBoundingClientRect().x-x)>5),before.x);
  const after=await target.boundingBox();assert.ok(after,'position follows camera object');
  await p.locator('#freeze').click();assert.ok(await p.locator('#camera').evaluate(v=>v.paused));
  await p.locator('#freeze').click();await p.waitForFunction(()=>!document.querySelector('#camera').paused);await live();
  await p.evaluate(()=>{window.blank=true;});await p.waitForFunction(()=>![...document.querySelectorAll('.target')].some(e=>!e.hidden));assert.deepEqual(errors,[]);
  await p.close();console.log('PASS current live HUD, layers and motion',width,height);
 }
}finally{await browser?.close();server.kill();}
