const base=require('./index_v146');
const api=require('./v160api');
const vision150=require('./v150api');
const sugar154=require('./v154sugarapi');
const water155=require('./v155waterapi');
const front=require('./gps-front');
const VERSION=front.VERSION;
module.exports=async(req,res)=>{
  const u=new URL(req.url,'https://local');
  if(u.pathname.startsWith('/api/internal/')||u.pathname==='/api/_self-test'||u.pathname==='/setup'||u.pathname.startsWith('/api/install/')){res.statusCode=404;return res.end('Not found');}
  if(req.method==='GET'&&u.pathname==='/manifest.webmanifest'){
    res.statusCode=200;res.setHeader('content-type','application/manifest+json; charset=utf-8');res.setHeader('x-content-type-options','nosniff');res.setHeader('cache-control','no-cache');return res.end(require('node:fs').readFileSync(require('node:path').join(__dirname,'manifest.webmanifest')));
  }
  if(await require('./app-update').handle(req,res,u,VERSION)!==false)return;
  if((u.pathname==='/api/app-version'||u.pathname==='/api/version')&&req.method==='GET'){
    res.statusCode=200;res.setHeader('content-type','application/json; charset=utf-8');res.setHeader('cache-control','no-store, max-age=0');
    return res.end(JSON.stringify({ok:true,version:VERSION,brand:'Personal Health & Nutrition'}));
  }
  const visionHandled=await vision150.handle(req,res,u);
  if(visionHandled!==false)return visionHandled;
  const sugarHandled=await sugar154.handle(req,res,u);
  if(sugarHandled!==false)return sugarHandled;
  const waterHandled=await water155.handle(req,res,u);
  if(waterHandled!==false)return waterHandled;
  const handled=await api.handle(req,res,u);
  if(handled!==false)return handled;
  if(req.method==='GET'&&(u.pathname==='/'||u.pathname==='/app.js'||u.pathname==='/sw.js'||u.pathname==='/score.js'||u.pathname===front.ASSET))return front.send(base,req,res,u.pathname);
  return base(req,res);
};
module.exports.VERSION=VERSION;

