'use strict';
async function handle(req,res,u,version){
 if(req.method!=='GET'||!['/api/update-info','/api/approved-release'].includes(u.pathname))return false;
 res.setHeader('content-type','application/json; charset=utf-8');res.setHeader('cache-control','no-store');
 if(!await require('./helpers').ownerOK(req)){res.statusCode=401;res.end(JSON.stringify({ok:false,error:'AUTH_REQUIRED'}));return true;}
 res.statusCode=200;res.end(JSON.stringify({ok:true,currentVersion:version,mode:'self-hosted'}));return true;
}
function script(version){return ';(()=>{const version='+JSON.stringify(version)+';function bind(){const c=document.querySelector("#checkUpdate"),u=document.querySelector("#updateNow"),s=document.querySelector("#updateStatus");if(!s)return;const tell=()=>s.textContent="Self-hosted v"+version+". Install a reviewed release on your own server to update.";if(c)c.onclick=tell;if(u){u.textContent="Reload this app";u.onclick=async()=>{const r=await navigator.serviceWorker?.getRegistration();await r?.update();if(r?.waiting)r.waiting.postMessage({type:"SKIP_WAITING"});location.reload();};}tell();}bind();setTimeout(bind,3500);})();';}
module.exports={handle,script};
