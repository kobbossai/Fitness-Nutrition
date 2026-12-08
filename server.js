'use strict';
const path=require('node:path'),fs=require('node:fs'),http=require('node:http'),crypto=require('node:crypto');
function config(){
 try{process.loadEnvFile?.();}catch(e){if(e.code!=='ENOENT')throw e;}
 const port=Number(process.env.PORT||8787);
 if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid PORT');
 const origin=new URL(process.env.HN_PUBLIC_ORIGIN||'http://127.0.0.1:'+port);
 if(origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash||!(origin.protocol==='https:'||origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)))throw new Error('Use an HTTPS public origin or the loopback default');
 if(process.env.HN_DATABASE_DRIVER&&!['local','neon'].includes(process.env.HN_DATABASE_DRIVER))throw new Error('Unknown database driver');
 process.env.HN_INSTALL_MODE='independent-per-user';
 const data=path.resolve(process.env.HN_DATA_DIR||'.data');
 fs.mkdirSync(data,{recursive:true,mode:0o700});
 if(!process.env.HN_SESSION_PEPPER){
  const pepper=path.join(data,'session-pepper');
  try{fs.writeFileSync(pepper,crypto.randomBytes(36).toString('base64url'),{mode:0o600,flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}
  process.env.HN_SESSION_PEPPER=fs.readFileSync(pepper,'utf8').trim();
 }
 if(process.env.HN_SESSION_PEPPER.length<32)throw new Error('Session secret must be at least 32 characters');
 process.env.HN_LOCAL_DATABASE=path.join(data,'postgres');
 return {port,origin};
}
async function start(){
 const {port,origin}=config(), db=require('./db');
 const app=require('./index');
 await db.ready();
 const server=http.createServer(async (incoming,res)=>{
  if(incoming.headers.host!==origin.host){res.writeHead(421);return res.end('Use the configured app address.');}
  // The original front-end middleware clones the request as plain data when it
  // dispatches internally. Buffer bounded JSON-style data once rather than
  // cloning Node's stateful stream object, which is not a public API.
  try{
   const headers={...incoming.headers,'x-forwarded-proto':origin.protocol.slice(0,-1)};
   for(const h of ['x-forwarded-for','x-vercel-oidc-token','x-vercel-id'])delete headers[h];
   const method=incoming.method||'GET',chunks=[];
   if(method!=='GET'&&method!=='HEAD'){
     const max=2300000;
     if(Number(headers['content-length']||0)>max){res.writeHead(413);return res.end('Request too large');}
     let size=0;
     for await(const c of incoming){size+=c.length;if(size>max){res.writeHead(413);return res.end('Request too large');}chunks.push(c);}
   }
   const body=Buffer.concat(chunks);
   const req={method,url:incoming.url,headers,socket:{remoteAddress:incoming.socket.remoteAddress},
       async *[Symbol.asyncIterator](){if(body.length)yield body;}};
   await app(req,res);
   if(!res.writableEnded){res.writeHead(404);res.end('Not found');}
  }catch{
   if(res.headersSent)return res.destroy();
   res.writeHead(500,{'content-type':'application/json','cache-control':'no-store'});
   res.end(JSON.stringify({ok:false,error:'APP_ERROR'}));
  }
 });
 server.requestTimeout=35000;
 await new Promise((ok,bad)=>{server.once('error',bad);server.listen(port,'127.0.0.1',ok);});
 console.log('Health & Nutrition starts at '+origin.href);
 for(const s of ['SIGINT','SIGTERM'])process.once(s,()=>server.close(()=>db.close().finally(()=>process.exit(0))));
 return server;
}
if(require.main===module)start().catch(e=>{console.error('Could not start Health & Nutrition: '+e.message);process.exitCode=1;});
module.exports={start};
