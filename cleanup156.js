const previous=require('./ringsfix');
function capture(base,req,path){return new Promise(async resolve=>{const h={},c=[];let done=false,r;const finish=()=>{if(done)return;done=true;resolve({status:r.statusCode||200,headers:h,body:Buffer.concat(c).toString('utf8')})};r={statusCode:200,headersSent:false,setHeader(k,v){h[String(k).toLowerCase()]=v},getHeader(k){return h[String(k).toLowerCase()]},removeHeader(k){delete h[String(k).toLowerCase()]},writeHead(n,x){this.statusCode=n;if(x)for(const[k,v]of Object.entries(x))this.setHeader(k,v)},write(x){if(x!=null)c.push(Buffer.isBuffer(x)?x:Buffer.from(String(x)));return true},end(x=''){if(x!=null)c.push(Buffer.isBuffer(x)?x:Buffer.from(String(x)));finish()}};try{await previous.send(base,req,r,path);if(!done)finish()}catch(e){resolve({status:500,headers:{},body:'Internal error'})}})}
function relay(res,r,b,t){res.statusCode=r.status;for(const[k,v]of Object.entries(r.headers||{})){if(k==='content-length'||k==='content-encoding')continue;try{res.setHeader(k,v)}catch{}}if(t)res.setHeader('content-type',t);res.setHeader('cache-control','no-store, max-age=0');res.end(b)}
function cleanHtml(body){return body.replace(/<div class="card"><p class="note"><strong>Goal:<\/strong>\s*<span id="sGoal"><\/span><br><strong>Timezone:<\/strong>\s*<span id="sTz"><\/span><\/p><\/div>/g,'')}
function cleanJs(body){let b=body;
// Every legacy proteinDays writer is obsolete because that DOM was replaced by Nutrition History.
b=b.replace(/(?:\$|q)\('#proteinDays'\)\.innerHTML=/g,"({set innerHTML(_){}}).innerHTML=");
// Visible Goal/Timezone metadata is removed; keep underlying settings data/API intact.
b=b.replace(/function moveMeta149\(\)\{[\s\S]*?return true;\}/,'function moveMeta149(){return false;}');
b=b.replace(/if\(q\('#sGoal'\)\)q\('#sGoal'\)\.textContent=gl\(g\.primary_goal\)\+' · '\+dl\(g\.diet_pattern\)/g,'');
b=b.replace(/(?:\$|q)\('#sGoal'\)\.textContent=/g,"({set textContent(_){}}).textContent=");
b=b.replace(/(?:\$|q)\('#sTz'\)\.textContent=/g,"({set textContent(_){}}).textContent=");
// Remove obsolete raw-error masker and its timer.
b=b.replace(/function hideRaw\(\)\{const m=q\('#msg'\);if\(m&&\(\/proteinDays\|innerHTML\|null is not an object\|undefined is not an object\/\.test\(m\.textContent\|\|''\)\)\)\{m\.classList\.add\('hidden'\);m\.textContent=''\}\}/g,'');
b=b.replace(/;?hideRaw\(\)/g,'');
b=b.replace(/;?setInterval\(hideRaw,250\)/g,'');
return b}
async function send(base,req,res,path){const r=await capture(base,req,path);if(path==='/'&&r.status===200)return relay(res,r,cleanHtml(r.body),'text/html; charset=utf-8');if(path==='/app.js'&&r.status===200)return relay(res,r,cleanJs(r.body),'application/javascript; charset=utf-8');return relay(res,r,r.body)}
module.exports={send};
