const previous=require('./v148front');
function capture(base,req,path){return new Promise(async resolve=>{const h={},chunks=[];let done=false;const finish=()=>{if(done)return;done=true;resolve({status:r.statusCode||200,headers:h,body:Buffer.concat(chunks).toString('utf8')})};const r={statusCode:200,headersSent:false,setHeader(k,v){h[String(k).toLowerCase()]=v},getHeader(k){return h[String(k).toLowerCase()]},removeHeader(k){delete h[String(k).toLowerCase()]},writeHead(n,x){this.statusCode=n;if(x)for(const[k,v]of Object.entries(x))this.setHeader(k,v);this.headersSent=true},write(c){if(c!=null)chunks.push(Buffer.isBuffer(c)?c:Buffer.from(String(c)));return true},end(c=''){if(c!=null)chunks.push(Buffer.isBuffer(c)?c:Buffer.from(String(c)));this.headersSent=true;finish()}};try{await previous.send(base,req,r,path);if(!done)finish()}catch(e){resolve({status:500,headers:{},body:'Internal error'})}})}
function relay(res,r,body,type){res.statusCode=r.status;for(const[k,v]of Object.entries(r.headers||{})){if(k==='content-length'||k==='content-encoding')continue;try{res.setHeader(k,v)}catch{}}if(type)res.setHeader('content-type',type);res.end(body)}
async function send(base,req,res,path){const r=await capture(base,req,path);if(path!=='/app.js'||r.status!==200)return relay(res,r,r.body);let body=r.body;
const start=body.indexOf("esc148=s=>String(s??'').replace(");
const end=start>=0?body.indexOf(';\nlet contacts148',start):-1;
if(start>=0&&end>start){const fixed=`esc148=s=>String(s??'').replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]))`;body=body.slice(0,start)+fixed+body.slice(end)}
body=body.replace("clearContact148();await loadContacts148();flash(editing148?'Contact updated':'Contact saved')","const wasEditing148=!!editing148;clearContact148();await loadContacts148();flash(wasEditing148?'Contact updated':'Contact saved')");
return relay(res,r,body,'application/javascript; charset=utf-8')}
module.exports={send};
