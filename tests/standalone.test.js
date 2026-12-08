'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),net=require('node:net'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const start=require('../server').start;
async function freePort(){
 const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));
 const p=s.address().port;await new Promise(r=>s.close(r));return p;
}
test('fresh standalone setup, auth isolation, nutrition persistence and private GPS shell',async()=>{
 const data=await fs.mkdtemp(path.join(os.tmpdir(),'hn-synthetic-'));
 const p=await freePort(),origin='http://127.0.0.1:'+p;
 delete process.env.HN_PUBLIC_ORIGIN;
 Object.assign(process.env,{HN_DATA_DIR:data,PORT:String(p),HN_DATABASE_DRIVER:'local',HN_MEAL_VISION_URL:'',HN_MEAL_VISION_SECRET:''});
 let server,cookies=new Map();
 const req=async(route,method='GET',body=null,override={})=>{
   const headers={origin,cookie:[...cookies].map(([k,v])=>k+'='+v).join('; '),...override};
   if(body)headers['content-type']='application/json';
   const r=await fetch(origin+route,{method,headers,signal:AbortSignal.timeout(6000),body:body?JSON.stringify(body):undefined}).catch(e=>{throw Error(method+' '+route+': '+e.message);});
   for(const c of r.headers.getSetCookie()){const pair=c.split(';')[0],i=pair.indexOf('=');cookies.set(pair.slice(0,i),pair.slice(i+1));}
   const text=await r.text();let data;try{data=JSON.parse(text)}catch{}
   return {code:r.status,data,text,headers:r.headers};
 };
 const password='fixture-only-long-password';
 try{
  server=await start();
  assert.equal((await req('/api/auth/status')).data.needs_setup,true);
  assert.equal((await req('/api/today')).code,401);
  assert.equal((await req('/api/setup','POST',{password},{origin:'https://invalid.example'})).code,403);
  let m=await req('/api/setup','POST',{password});assert.equal(m.code,200,m.text);
  assert.equal((await req('/api/auth/status')).data.authenticated,true);
  m=await req('/api/entries','POST',{item_name:'Synthetic apple',quantity_text:'1 item',calories_kcal:80,protein_g:2,evidence_status:'REPORTED'});
  assert.equal(m.code,201,m.text);
  const today=await req('/api/today');assert.equal(today.code,200,today.text);assert.match(today.text,/Synthetic apple/);
  assert.equal((await req('/api/water/today')).code,200);
  assert.equal((await req('/api/vision/meal','POST',{image_data_url:'data:image/png;base64,AA=='})).code,503);
  const manifest=await req('/manifest.webmanifest');assert.equal(manifest.data.display,'standalone');assert.equal(manifest.data.start_url,'/');assert.equal((await req('/icon.svg')).code,200);assert.match((await req('/sw.js')).text,/hn-shell-v1.5.13/);
  const page=await req('/');assert.equal(page.headers.get('permissions-policy'),'camera=(self), microphone=(), geolocation=(self)');
  assert.match(page.text,/<button id="gpsOpen"/);assert.match(page.text,/id="dashMeal"/);
  assert.equal((await req('/api/internal/v150-vision-self-test')).code,404);
  assert.equal((await req('/api/install/release')).code,404);
  assert.match((await req('/api/update-info')).text,/self-hosted/);
  assert.equal((await req('/api/logout','POST',{})).code,200);
  assert.equal((await req('/api/today')).code,401);
  await new Promise(r=>server.close(r));server=null;await require('../db').close();cookies=new Map();
  server=await start();
  const login=await req('/api/login','POST',{username:'owner',password});assert.equal(login.code,200,login.text);
  assert.match((await req('/api/today')).text,/Synthetic apple/);
 }finally{
  if(server)await new Promise(r=>server.close(r));
  await require('../db').close().catch(()=>{});
  await fs.rm(data,{force:true,recursive:true,maxRetries:5,retryDelay:100});
 }
});
