
const { neon } = require('./db');
const crypto = require('crypto');
const sql = neon(process.env.NEON_DATABASE_URL || process.env.DATABASE_URL || '');

const VERSION='1.1.0-alpha.1';
const COOKIE='hn_session';
const MAX_BODY=16384;
const TZ='Europe/London';
const EVIDENCE=new Set(['VERIFIED','ESTIMATED','REPORTED','UNKNOWN']);

function security(res, api=false){
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('Cache-Control', api ? 'no-store, max-age=0' : 'no-cache');
}
function json(res,status,obj){ security(res,true); res.statusCode=status; res.setHeader('content-type','application/json; charset=utf-8'); res.end(JSON.stringify(obj)); }
function text(res,status,body,type='text/plain; charset=utf-8'){ security(res,false); res.statusCode=status; res.setHeader('content-type',type); res.end(body); }
function cookieMap(req){ const out={}; for(const p of String(req.headers.cookie||'').split(';')){ const i=p.indexOf('='); if(i>0) out[p.slice(0,i).trim()]=decodeURIComponent(p.slice(i+1).trim()); } return out; }
function hashToken(t){ return crypto.createHmac('sha256',process.env.HN_SESSION_PEPPER||'missing').update(t).digest('hex'); }
function hashSimple(t){ return crypto.createHash('sha256').update(t).digest('hex'); }
function ipOf(req){ return String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim(); }
function sameOrigin(req){
  const origin=req.headers.origin;
  if(!origin) return false;
  const proto=String(req.headers['x-forwarded-proto']||'https').split(',')[0];
  const host=req.headers.host;
  return origin===`${proto}://${host}`;
}
async function bodyJson(req){
  if(req.method==='GET'||req.method==='HEAD') return {};
  const len=Number(req.headers['content-length']||0);
  if(len>MAX_BODY) throw Object.assign(new Error('too_large'),{status:413,code:'REQUEST_TOO_LARGE'});
  if(req.body && typeof req.body==='object') return req.body;
  let n=0,b='';
  for await (const c of req){ n+=c.length; if(n>MAX_BODY) throw Object.assign(new Error('too_large'),{status:413,code:'REQUEST_TOO_LARGE'}); b+=c.toString('utf8'); }
  if(!b) return {};
  try{return JSON.parse(b);}catch{throw Object.assign(new Error('bad_json'),{status:400,code:'INVALID_JSON'});}
}
function scryptHash(password){
  const salt=crypto.randomBytes(16);
  const N=16384,r=8,p=1;
  const hash=crypto.scryptSync(password,salt,64,{N,r,p});
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}
function scryptVerify(password,encoded){
  try{
    const [tag,Ns,rs,ps,saltB,hashB]=String(encoded||'').split('$');
    if(tag!=='scrypt') return false;
    const want=Buffer.from(hashB,'base64url');
    const got=crypto.scryptSync(password,Buffer.from(saltB,'base64url'),want.length,{N:Number(Ns),r:Number(rs),p:Number(ps)});
    return want.length===got.length && crypto.timingSafeEqual(want,got);
  }catch{return false;}
}
function strongPassword(p){ return typeof p==='string' && p.length>=12 && p.length<=128; }
function setSessionCookie(res,token,maxAge=43200){ res.setHeader('Set-Cookie',`${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`); }
function clearSessionCookie(res){ res.setHeader('Set-Cookie',`${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`); }
async function newSession(req,res){
  const raw=crypto.randomBytes(32).toString('base64url');
  const id=crypto.randomUUID();
  const th=hashToken(raw), ua=hashSimple(String(req.headers['user-agent']||''));
  await sql`INSERT INTO owner_sessions (id,token_hash,expires_at,user_agent_hash) VALUES (${id},${th},now()+interval '12 hours',${ua})`;
  setSessionCookie(res,raw);
  return id;
}
async function auth(req,res,{slide=true}={}){
  const raw=cookieMap(req)[COOKIE]; if(!raw) return null;
  const th=hashToken(raw);
  const rows=await sql`SELECT id,expires_at,revoked_at,user_agent_hash FROM owner_sessions WHERE token_hash=${th} LIMIT 1`;
  const s=rows[0]; if(!s||s.revoked_at||new Date(s.expires_at)<=new Date()) return null;
  const ua=hashSimple(String(req.headers['user-agent']||''));
  if(s.user_agent_hash && s.user_agent_hash!==ua) return null;
  if(slide){
    await sql`UPDATE owner_sessions SET last_seen_at=now(),expires_at=now()+interval '12 hours' WHERE id=${s.id}`;
    setSessionCookie(res,raw);
  }
  return s;
}
async function needAuth(req,res){
  const s=await auth(req,res); if(!s){json(res,401,{ok:false,error:'UNAUTHENTICATED'});return null;} return s;
}
async function audit(action,entityType,entityId,before,after,requestId=''){
  await sql`INSERT INTO audit_log(actor,action,entity_type,entity_id,before_data,after_data,request_id)
            VALUES ('owner',${action},${entityType},${String(entityId||'')},${before?JSON.stringify(before):null}::jsonb,${after?JSON.stringify(after):null}::jsonb,${requestId||null})`;
}
function nullableNum(v,name){
  if(v===null||v===undefined||v==='') return null;
  const n=Number(v); if(!Number.isFinite(n)||n<0||n>100000) throw Object.assign(new Error(name),{status:400,code:'INVALID_'+name.toUpperCase()});
  return n;
}
function validDate(d){ return /^\d{4}-\d{2}-\d{2}$/.test(String(d||'')); }
function entryPayload(b){
  const name=String(b.item_name||'').trim();
  if(!name||name.length>200) throw Object.assign(new Error('name'),{status:400,code:'INVALID_ITEM_NAME'});
  const evidence=String(b.evidence_status||'UNKNOWN').toUpperCase();
  if(!EVIDENCE.has(evidence)) throw Object.assign(new Error('evidence'),{status:400,code:'INVALID_EVIDENCE'});
  let consumed=null;
  if(b.consumed_at){ const d=new Date(b.consumed_at); if(Number.isNaN(d.getTime())) throw Object.assign(new Error('date'),{status:400,code:'INVALID_CONSUMED_AT'}); consumed=d.toISOString(); }
  return {
    item_name:name, quantity_text:b.quantity_text?String(b.quantity_text).slice(0,200):null,
    calories_kcal:nullableNum(b.calories_kcal,'calories'),
    protein_g:nullableNum(b.protein_g,'protein'),
    carbs_g:nullableNum(b.carbs_g,'carbs'),
    fat_g:nullableNum(b.fat_g,'fat'),
    fibre_g:nullableNum(b.fibre_g,'fibre'),
    evidence_status:evidence,
    source_note:b.source_note?String(b.source_note).slice(0,500):null,
    consumed_at:consumed
  };
}
async function rateState(req){
  const bucket=hashSimple('login:'+ipOf(req));
  let r=(await sql`SELECT * FROM login_rate_limits WHERE bucket_hash=${bucket}`)[0];
  if(r && r.locked_until && new Date(r.locked_until)>new Date()) return {bucket,locked:true};
  return {bucket,locked:false};
}
async function rateFail(bucket){
  await sql`
    INSERT INTO login_rate_limits(bucket_hash,window_started_at,attempt_count,locked_until,updated_at)
    VALUES (${bucket},now(),1,NULL,now())
    ON CONFLICT (bucket_hash) DO UPDATE SET
      attempt_count=CASE WHEN login_rate_limits.window_started_at < now()-interval '15 minutes' THEN 1 ELSE login_rate_limits.attempt_count+1 END,
      window_started_at=CASE WHEN login_rate_limits.window_started_at < now()-interval '15 minutes' THEN now() ELSE login_rate_limits.window_started_at END,
      locked_until=CASE WHEN (CASE WHEN login_rate_limits.window_started_at < now()-interval '15 minutes' THEN 1 ELSE login_rate_limits.attempt_count+1 END)>=5 THEN now()+interval '15 minutes' ELSE NULL END,
      updated_at=now()`;
}
async function rateClear(bucket){ await sql`DELETE FROM login_rate_limits WHERE bucket_hash=${bucket}`; }

async function api(req,res,path){
  if(path==='/api/health' && req.method==='GET') return json(res,200,{ok:true,service:'health-nutrition-pwa',version:VERSION});
  if(path==='/api/auth/status' && req.method==='GET'){
    const acct=(await sql`SELECT username,password_hash IS NOT NULL AS configured FROM owner_account WHERE id=1`)[0];
    const s=await auth(req,res);
    if(process.env.HN_INSTALL_MODE==='independent-per-user'&&!acct?.configured){
      const nonce=crypto.randomBytes(32).toString('base64url');
      await sql`INSERT INTO setup_tokens(id,token_hash,expires_at) VALUES(${crypto.randomUUID()},${hashSimple(nonce)},now()+interval '10 minutes')`;
      res.setHeader('set-cookie',`hn_setup=${nonce}; Path=/api/setup; HttpOnly; Secure; SameSite=Strict; Max-Age=600`);
    }
    return json(res,200,{ok:true,authenticated:!!s,needs_setup:!acct?.configured,username:acct?.username||'owner'});
  }
  if(path==='/api/setup' && req.method==='POST'){
    if(!sameOrigin(req)) return json(res,403,{ok:false,error:'ORIGIN_REJECTED'});
    const b=await bodyJson(req), token=String(b.setup_token||(process.env.HN_INSTALL_MODE==='independent-per-user'?cookieMap(req).hn_setup:'')||''), password=String(b.password||'');
    if(!strongPassword(password)) return json(res,400,{ok:false,error:'WEAK_PASSWORD'});
    const th=hashSimple(token);
    const t=(await sql`SELECT id FROM setup_tokens WHERE token_hash=${th} AND used_at IS NULL AND expires_at>now() LIMIT 1`)[0];
    if(!t) return json(res,403,{ok:false,error:'INVALID_SETUP_TOKEN'});
    const ph=scryptHash(password);
    const claimed=await sql`WITH consumed AS (UPDATE setup_tokens SET used_at=now() WHERE id=${t.id} AND used_at IS NULL AND expires_at>now() RETURNING id) UPDATE owner_account SET password_hash=${ph},updated_at=now() WHERE id=1 AND password_hash IS NULL AND EXISTS(SELECT 1 FROM consumed) RETURNING id`;
    if(!claimed.length)return json(res,409,{ok:false,error:'SETUP_ALREADY_COMPLETED'});
    await audit('setup_password','owner_account','1',null,{configured:true},String(req.headers['x-vercel-id']||''));
    await newSession(req,res);
    return json(res,200,{ok:true});
  }
  if(path==='/api/login' && req.method==='POST'){
    if(!sameOrigin(req)) return json(res,403,{ok:false,error:'ORIGIN_REJECTED'});
    const rs=await rateState(req); if(rs.locked) return json(res,429,{ok:false,error:'LOGIN_LOCKED'});
    const b=await bodyJson(req), user=String(b.username||'').trim().toLowerCase(), pass=String(b.password||'');
    const acct=(await sql`SELECT username,password_hash FROM owner_account WHERE id=1`)[0];
    if(!acct?.password_hash || user!==String(acct.username).toLowerCase() || !scryptVerify(pass,acct.password_hash)){
      await rateFail(rs.bucket); return json(res,401,{ok:false,error:'INVALID_CREDENTIALS'});
    }
    await rateClear(rs.bucket); await newSession(req,res); await audit('login','owner_account','1',null,{ok:true},String(req.headers['x-vercel-id']||''));
    return json(res,200,{ok:true});
  }
  if(path==='/api/logout' && req.method==='POST'){
    if(!sameOrigin(req)) return json(res,403,{ok:false,error:'ORIGIN_REJECTED'});
    const raw=cookieMap(req)[COOKIE];
    if(raw) await sql`UPDATE owner_sessions SET revoked_at=now() WHERE token_hash=${hashToken(raw)}`;
    clearSessionCookie(res); return json(res,200,{ok:true});
  }
  if(path==='/api/today' && req.method==='GET'){
    const totals=(await sql`
      SELECT count(*)::int entries,
             sum(protein_g) protein_g, sum(calories_kcal) calories_kcal, sum(carbs_g) carbs_g, sum(fat_g) fat_g, sum(fibre_g) fibre_g,
             count(protein_g)::int protein_known, count(calories_kcal)::int calories_known, count(carbs_g)::int carbs_known, count(fat_g)::int fat_known, count(fibre_g)::int fibre_known
      FROM nutrition_entries WHERE deleted_at IS NULL
      AND (consumed_at AT TIME ZONE ${TZ})::date=(now() AT TIME ZONE ${TZ})::date`)[0];
    const entries=await sql`SELECT id,consumed_at,item_name,quantity_text,calories_kcal,protein_g,carbs_g,fat_g,fibre_g,evidence_status,source_note,version
                            FROM nutrition_entries WHERE deleted_at IS NULL
                            AND (consumed_at AT TIME ZONE ${TZ})::date=(now() AT TIME ZONE ${TZ})::date ORDER BY consumed_at,id`;
    const target=(await sql`SELECT COALESCE((SELECT protein_g FROM daily_targets WHERE target_date=(now() AT TIME ZONE ${TZ})::date),
                                           (SELECT default_protein_target_g FROM nutrition_settings WHERE id=1),140) protein_g`)[0];
    return json(res,200,{ok:true,date:(await sql`SELECT (now() AT TIME ZONE ${TZ})::date d`)[0].d,target_protein_g:target.protein_g,totals,entries});
  }

  if(path==='/api/diary' && req.method==='GET'){
    const u=new URL(req.url,'https://x'); const date=u.searchParams.get('date');
    if(!validDate(date)) return json(res,400,{ok:false,error:'INVALID_DATE'});
    const entries=await sql`SELECT id,consumed_at,item_name,quantity_text,calories_kcal,protein_g,carbs_g,fat_g,fibre_g,evidence_status,source_note,version
                            FROM nutrition_entries WHERE deleted_at IS NULL AND (consumed_at AT TIME ZONE ${TZ})::date=${date}::date ORDER BY consumed_at,id`;
    return json(res,200,{ok:true,date,entries});
  }

  if(path==='/api/entries' && req.method==='POST'){
    if(!sameOrigin(req)) return json(res,403,{ok:false,error:'ORIGIN_REJECTED'});
    const p=entryPayload(await bodyJson(req));
    const rows=p.consumed_at
      ? await sql`INSERT INTO nutrition_entries(consumed_at,item_name,quantity_text,calories_kcal,protein_g,carbs_g,fat_g,fibre_g,evidence_status,source_note)
                  VALUES(${p.consumed_at},${p.item_name},${p.quantity_text},${p.calories_kcal},${p.protein_g},${p.carbs_g},${p.fat_g},${p.fibre_g},${p.evidence_status},${p.source_note})
                  RETURNING *`
      : await sql`INSERT INTO nutrition_entries(item_name,quantity_text,calories_kcal,protein_g,carbs_g,fat_g,fibre_g,evidence_status,source_note)
                  VALUES(${p.item_name},${p.quantity_text},${p.calories_kcal},${p.protein_g},${p.carbs_g},${p.fat_g},${p.fibre_g},${p.evidence_status},${p.source_note})
                  RETURNING *`;
    await audit('create','nutrition_entry',rows[0].id,null,rows[0],String(req.headers['x-vercel-id']||''));
    return json(res,201,{ok:true,entry:rows[0]});
  }

  const m=path.match(/^\/api\/entries\/(\d+)$/);
  if(m && req.method==='PUT'){
    if(!sameOrigin(req)) return json(res,403,{ok:false,error:'ORIGIN_REJECTED'});
    const id=Number(m[1]), b=await bodyJson(req), version=Number(b.version);
    if(!Number.isInteger(version)||version<1) return json(res,400,{ok:false,error:'INVALID_VERSION'});
    const p=entryPayload(b);
    const before=(await sql`SELECT * FROM nutrition_entries WHERE id=${id} AND deleted_at IS NULL`)[0];
    if(!before) return json(res,404,{ok:false,error:'NOT_FOUND'});
    const rows=p.consumed_at
      ? await sql`UPDATE nutrition_entries SET consumed_at=${p.consumed_at},item_name=${p.item_name},quantity_text=${p.quantity_text},calories_kcal=${p.calories_kcal},protein_g=${p.protein_g},carbs_g=${p.carbs_g},fat_g=${p.fat_g},fibre_g=${p.fibre_g},evidence_status=${p.evidence_status},source_note=${p.source_note},version=version+1,updated_at=now() WHERE id=${id} AND version=${version} AND deleted_at IS NULL RETURNING *`
      : await sql`UPDATE nutrition_entries SET item_name=${p.item_name},quantity_text=${p.quantity_text},calories_kcal=${p.calories_kcal},protein_g=${p.protein_g},carbs_g=${p.carbs_g},fat_g=${p.fat_g},fibre_g=${p.fibre_g},evidence_status=${p.evidence_status},source_note=${p.source_note},version=version+1,updated_at=now() WHERE id=${id} AND version=${version} AND deleted_at IS NULL RETURNING *`;
    if(!rows[0]) return json(res,409,{ok:false,error:'EDIT_CONFLICT'});
    await audit('update','nutrition_entry',id,before,rows[0],String(req.headers['x-vercel-id']||''));
    return json(res,200,{ok:true,entry:rows[0]});
  }
  if(m && req.method==='DELETE'){
    if(!sameOrigin(req)) return json(res,403,{ok:false,error:'ORIGIN_REJECTED'});
    const id=Number(m[1]), b=await bodyJson(req), version=Number(b.version);
    const before=(await sql`SELECT * FROM nutrition_entries WHERE id=${id} AND deleted_at IS NULL`)[0];
    if(!before) return json(res,404,{ok:false,error:'NOT_FOUND'});
    const rows=await sql`UPDATE nutrition_entries SET deleted_at=now(),version=version+1,updated_at=now() WHERE id=${id} AND version=${version} AND deleted_at IS NULL RETURNING *`;
    if(!rows[0]) return json(res,409,{ok:false,error:'EDIT_CONFLICT'});
    await audit('soft_delete','nutrition_entry',id,before,rows[0],String(req.headers['x-vercel-id']||''));
    return json(res,200,{ok:true,entry:{id:rows[0].id,version:rows[0].version}});
  }
  const mr=path.match(/^\/api\/entries\/(\d+)\/restore$/);
  if(mr && req.method==='POST'){
    if(!sameOrigin(req)) return json(res,403,{ok:false,error:'ORIGIN_REJECTED'});
    const id=Number(mr[1]), b=await bodyJson(req), version=Number(b.version);
    const before=(await sql`SELECT * FROM nutrition_entries WHERE id=${id} AND deleted_at IS NOT NULL`)[0];
    if(!before) return json(res,404,{ok:false,error:'NOT_FOUND'});
    const rows=await sql`UPDATE nutrition_entries SET deleted_at=NULL,version=version+1,updated_at=now() WHERE id=${id} AND version=${version} AND deleted_at IS NOT NULL RETURNING *`;
    if(!rows[0]) return json(res,409,{ok:false,error:'EDIT_CONFLICT'});
    await audit('restore','nutrition_entry',id,before,rows[0],String(req.headers['x-vercel-id']||''));
    return json(res,200,{ok:true,entry:rows[0]});
  }

  if(path==='/api/settings' && req.method==='GET'){
    const st=(await sql`SELECT timezone,default_protein_target_g,goal FROM nutrition_settings WHERE id=1`)[0];
    return json(res,200,{ok:true,settings:st});
  }
  if(path==='/api/settings' && req.method==='PUT'){
    if(!sameOrigin(req)) return json(res,403,{ok:false,error:'ORIGIN_REJECTED'});
    const b=await bodyJson(req), protein=nullableNum(b.protein_g,'protein');
    if(protein===null||protein<50||protein>300) return json(res,400,{ok:false,error:'INVALID_PROTEIN_TARGET'});
    const before=(await sql`SELECT * FROM nutrition_settings WHERE id=1`)[0];
    await sql`UPDATE nutrition_settings SET default_protein_target_g=${protein},updated_at=now() WHERE id=1`;
    await sql`INSERT INTO daily_targets(target_date,protein_g,notes) VALUES((now() AT TIME ZONE ${TZ})::date,${protein},'Set from iPhone PWA')
              ON CONFLICT(target_date) DO UPDATE SET protein_g=EXCLUDED.protein_g,updated_at=now()`;
    const after=(await sql`SELECT * FROM nutrition_settings WHERE id=1`)[0];
    await audit('update','nutrition_settings','1',before,after,String(req.headers['x-vercel-id']||''));
    return json(res,200,{ok:true,settings:after});
  }

  if(path==='/api/progress' && req.method==='GET'){
    const measures=await sql`SELECT id,measured_at,weight_kg,waist_cm,evidence_status,notes FROM body_measurements ORDER BY measured_at DESC LIMIT 90`;
    const days=await sql`SELECT (consumed_at AT TIME ZONE ${TZ})::date day,sum(protein_g) protein_g FROM nutrition_entries WHERE deleted_at IS NULL AND consumed_at>=now()-interval '30 days' GROUP BY 1 ORDER BY 1`;
    return json(res,200,{ok:true,measurements:measures,protein_days:days});
  }
  if(path==='/api/measurements' && req.method==='POST'){
    if(!sameOrigin(req)) return json(res,403,{ok:false,error:'ORIGIN_REJECTED'});
    const b=await bodyJson(req), weight=nullableNum(b.weight_kg,'weight'), waist=nullableNum(b.waist_cm,'waist');
    if(weight===null&&waist===null) return json(res,400,{ok:false,error:'MEASUREMENT_REQUIRED'});
    const evidence=String(b.evidence_status||'REPORTED').toUpperCase();
    if(!EVIDENCE.has(evidence)) return json(res,400,{ok:false,error:'INVALID_EVIDENCE'});
    const rows=await sql`INSERT INTO body_measurements(weight_kg,waist_cm,evidence_status,notes) VALUES(${weight},${waist},${evidence},${b.notes?String(b.notes).slice(0,500):null}) RETURNING *`;
    await audit('create','body_measurement',rows[0].id,null,rows[0],String(req.headers['x-vercel-id']||''));
    return json(res,201,{ok:true,measurement:rows[0]});
  }

  return json(res,404,{ok:false,error:'NOT_FOUND'});
}

const ICON=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#0f172a"/><circle cx="256" cy="256" r="132" fill="none" stroke="#e2e8f0" stroke-width="22"/><text x="256" y="285" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,Arial" font-size="104" font-weight="800" fill="#fff">HN</text></svg>`;
const MANIFEST=JSON.stringify({name:'Health & Nutrition',short_name:'Health',start_url:'/',scope:'/',display:'standalone',background_color:'#0b1220',theme_color:'#0b1220',icons:[{src:'/icon.svg',sizes:'any',type:'image/svg+xml',purpose:'any maskable'}]});
const SW=`const C='hn-shell-v1';const A=['/','/manifest.webmanifest','/icon.svg'];self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(A))));self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x))))));self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(u.origin!==location.origin||u.pathname.startsWith('/api/'))return;e.respondWith(fetch(e.request).catch(()=>caches.match(e.request).then(r=>r||caches.match('/'))))});`;

const CSS=`
:root{color-scheme:dark;--bg:#090f1a;--card:#111827;--ink:#f8fafc;--muted:#94a3b8;--line:#243244;--accent:#f8fafc;--good:#0f766e;--danger:#b42318}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text",Inter,Arial,sans-serif}body{padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);min-height:100vh}button,input,select,textarea{font:inherit}.wrap{max-width:560px;margin:auto;padding:18px 16px 104px}.top{display:flex;align-items:center;justify-content:space-between;margin-bottom:18px}.top h1{font-size:25px;margin:0}.sub{color:var(--muted);font-size:14px}.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:16px;margin:12px 0;box-shadow:0 1px 2px #0000000b}.hero{font-size:38px;font-weight:800;letter-spacing:-1.5px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.metric strong{font-size:22px}.bar{height:12px;border-radius:999px;background:var(--line);overflow:hidden}.bar>i{display:block;height:100%;background:var(--good);width:0}.entry{display:flex;justify-content:space-between;gap:10px;padding:12px 0;border-top:1px solid var(--line)}.entry:first-child{border-top:0}.pill{display:inline-block;padding:4px 8px;border-radius:999px;background:var(--line);font-size:11px;font-weight:700}.btn{min-height:48px;border:0;border-radius:14px;padding:12px 16px;background:var(--accent);color:var(--bg);font-weight:750}.btn.alt{background:var(--card);color:var(--ink);border:1px solid var(--line)}.btn.danger{background:var(--danger);color:#fff}.row{display:flex;gap:10px;align-items:center}.row>*{flex:1}.field{margin:12px 0}.field label{display:block;font-size:13px;color:var(--muted);margin-bottom:6px}.field input,.field select,.field textarea{width:100%;min-height:48px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);padding:11px 12px}.hidden{display:none!important}.nav{position:fixed;left:0;right:0;bottom:0;background:color-mix(in srgb,var(--card) 94%,transparent);border-top:1px solid var(--line);padding:8px 8px calc(8px + env(safe-area-inset-bottom));display:flex;z-index:20;backdrop-filter:blur(16px)}.nav button{flex:1;min-height:52px;border:0;background:transparent;color:var(--muted);font-size:12px;font-weight:700}.nav button.active{color:var(--ink)}.screen{display:none}.screen.active{display:block}.empty{color:var(--muted);text-align:center;padding:24px}.toast{position:fixed;left:16px;right:16px;bottom:92px;max-width:528px;margin:auto;background:#111827;color:#fff;border-radius:14px;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;z-index:30}.offline{background:#7c2d12;color:#fff;padding:8px;text-align:center;font-size:13px}.auth{max-width:420px;margin:15vh auto 0}.note{font-size:13px;color:var(--muted)}button,input,select{touch-action:manipulation}@media(max-width:360px){.grid{grid-template-columns:1fr}.hero{font-size:34px}}
`;
const APPJS=`
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
let today=null, edit=null, undo=null;
async function api(path,opt={}){const r=await fetch(path,{credentials:'same-origin',headers:{'content-type':'application/json',...(opt.headers||{})},...opt});let j={};try{j=await r.json()}catch{}if(!r.ok)throw Object.assign(new Error(j.error||'REQUEST_FAILED'),{status:r.status,data:j});return j}
function val(v,u=''){return v===null||v===undefined?'UNKNOWN':Number(v).toFixed(Number(v)%1?1:0)+u}
function showAuth(mode){$('#auth').classList.remove('hidden');$('#app').classList.add('hidden');$('#setupBox').classList.toggle('hidden',mode!=='setup');$('#loginBox').classList.toggle('hidden',mode!=='login')}
function showApp(){ $('#auth').classList.add('hidden');$('#app').classList.remove('hidden');loadToday() }
async function boot(){try{const s=await api('/api/auth/status');if(s.authenticated)showApp();else showAuth(s.needs_setup?'setup':'login')}catch(e){showAuth('login')}}
async function loadToday(){try{today=await api('/api/today');const t=Number(today.target_protein_g||140),p=Number(today.totals.protein_g||0);$('#protein').textContent=p.toFixed(p%1?1:0)+' / '+t.toFixed(t%1?1:0)+' g';$('#remain').textContent=Math.max(0,t-p).toFixed(0)+' g remaining';$('#pbar').style.width=Math.min(100,p/t*100)+'%';$('#cal').textContent=val(today.totals.calories_kcal,' kcal');$('#carb').textContent=val(today.totals.carbs_g,' g');$('#fat').textContent=val(today.totals.fat_g,' g');$('#fibre').textContent=val(today.totals.fibre_g,' g');renderEntries($('#todayEntries'),today.entries)}catch(e){if(e.status===401)return showAuth('login');flash(e.message)}}
function renderEntries(el,arr){el.innerHTML=arr.length?'':('<div class="empty">Nothing logged for this day.</div>');for(const x of arr){const d=document.createElement('div');d.className='entry';d.innerHTML='<div><strong>'+esc(x.item_name)+'</strong><div class="sub">'+esc(x.quantity_text||'')+'</div><span class="pill">'+esc(x.evidence_status)+'</span></div><div style="text-align:right"><strong>'+val(x.protein_g,' g')+'</strong><div class="sub">'+val(x.calories_kcal,' kcal')+'</div></div>';d.onclick=()=>editEntry(x);el.appendChild(d)}}
function esc(s){return String(s??'').replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]))}
function tab(id){$$('.screen').forEach(x=>x.classList.toggle('active',x.id===id));$$('.nav button').forEach(x=>x.classList.toggle('active',x.dataset.tab===id));if(id==='today')loadToday();if(id==='diary')loadDiary();if(id==='progress')loadProgress();if(id==='settings')loadSettings()}
function formData(){return {item_name:$('#fName').value,quantity_text:$('#fQty').value,protein_g:n($('#fProtein').value),calories_kcal:n($('#fCal').value),carbs_g:n($('#fCarbs').value),fat_g:n($('#fFat').value),fibre_g:n($('#fFibre').value),evidence_status:$('#fEvidence').value,source_note:'iPhone PWA'}}
function n(v){return v===''?null:Number(v)}
function clearForm(){edit=null;['fName','fQty','fProtein','fCal','fCarbs','fFat','fFibre'].forEach(id=>$('#'+id).value='');$('#fEvidence').value='REPORTED';$('#saveFood').textContent='Save to diary';$('#deleteFood').classList.add('hidden')}
function editEntry(x){edit=x;$('#fName').value=x.item_name||'';$('#fQty').value=x.quantity_text||'';$('#fProtein').value=x.protein_g??'';$('#fCal').value=x.calories_kcal??'';$('#fCarbs').value=x.carbs_g??'';$('#fFat').value=x.fat_g??'';$('#fFibre').value=x.fibre_g??'';$('#fEvidence').value=x.evidence_status;$('#saveFood').textContent='Save changes';$('#deleteFood').classList.remove('hidden');tab('add')}
async function saveFood(){try{const b=formData();if(edit){b.version=edit.version;await api('/api/entries/'+edit.id,{method:'PUT',body:JSON.stringify(b)})}else await api('/api/entries',{method:'POST',body:JSON.stringify(b)});clearForm();tab('today')}catch(e){flash(e.message)}}
async function deleteFood(){if(!edit||!confirm('Delete this diary entry? You can undo it.'))return;try{const r=await api('/api/entries/'+edit.id,{method:'DELETE',body:JSON.stringify({version:edit.version})});undo={id:r.entry.id,version:r.entry.version};clearForm();tab('today');showUndo()}catch(e){flash(e.message)}}
function showUndo(){const t=$('#toast');t.classList.remove('hidden');clearTimeout(window.ut);window.ut=setTimeout(()=>t.classList.add('hidden'),10000)}
async function doUndo(){if(!undo)return;try{await api('/api/entries/'+undo.id+'/restore',{method:'POST',body:JSON.stringify({version:undo.version})});undo=null;$('#toast').classList.add('hidden');loadToday()}catch(e){flash(e.message)}}
async function loadDiary(){let d=$('#diaryDate').value;if(!d){d=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());$('#diaryDate').value=d}try{const r=await api('/api/diary?date='+encodeURIComponent(d));renderEntries($('#diaryEntries'),r.entries)}catch(e){flash(e.message)}}
async function loadProgress(){try{const r=await api('/api/progress');$('#measureList').innerHTML=r.measurements.length?r.measurements.map(x=>'<div class="entry"><div>'+new Date(x.measured_at).toLocaleDateString()+'</div><div>'+(x.weight_kg??'—')+' kg · '+(x.waist_cm??'—')+' cm</div></div>').join(''):'<div class="empty">No measurements yet.</div>';$('#proteinDays').innerHTML=r.protein_days.map(x=>'<div class="entry"><div>'+String(x.day).slice(0,10)+'</div><strong>'+val(x.protein_g,' g')+'</strong></div>').join('')}catch(e){flash(e.message)}}
async function addMeasure(){try{await api('/api/measurements',{method:'POST',body:JSON.stringify({weight_kg:n($('#mWeight').value),waist_cm:n($('#mWaist').value),evidence_status:'REPORTED'})});$('#mWeight').value='';$('#mWaist').value='';loadProgress()}catch(e){flash(e.message)}}
async function loadSettings(){try{const r=await api('/api/settings');$('#sProtein').value=r.settings.default_protein_target_g||140;$('#sGoal').textContent=r.settings.goal||'';$('#sTz').textContent=r.settings.timezone||'Europe/London'}catch(e){flash(e.message)}}
async function saveSettings(){try{await api('/api/settings',{method:'PUT',body:JSON.stringify({protein_g:Number($('#sProtein').value)})});flash('Saved');loadToday()}catch(e){flash(e.message)}}
function flash(m){const t=$('#msg');t.textContent=m;t.classList.remove('hidden');setTimeout(()=>t.classList.add('hidden'),3500)}
$('#loginForm').onsubmit=async e=>{e.preventDefault();try{await api('/api/login',{method:'POST',body:JSON.stringify({username:$('#username').value,password:$('#password').value})});showApp()}catch(x){flash(x.message)}};
$('#setupForm').onsubmit=async e=>{e.preventDefault();if($('#newpass').value!==$('#newpass2').value)return flash('Passwords do not match');try{await api('/api/setup',{method:'POST',body:JSON.stringify({setup_token:$('#setupToken').value,password:$('#newpass').value})});showApp()}catch(x){flash(x.message)}};
$$('.nav button').forEach(b=>b.onclick=()=>tab(b.dataset.tab));$('#saveFood').onclick=saveFood;$('#deleteFood').onclick=deleteFood;$('#undoBtn').onclick=doUndo;$('#diaryDate').onchange=loadDiary;$('#addMeasure').onclick=addMeasure;$('#saveSettings').onclick=saveSettings;$('#logout').onclick=async()=>{await api('/api/logout',{method:'POST',body:'{}'});showAuth('login')};
window.addEventListener('online',()=>$('#offline').classList.add('hidden'));window.addEventListener('offline',()=>$('#offline').classList.remove('hidden'));if(!navigator.onLine)$('#offline').classList.remove('hidden');if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});boot();
`;
const HTML=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0b1220"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="Health"><link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/icon.svg"><title>Health & Nutrition</title><style>${CSS}</style></head><body><div id="offline" class="offline hidden">You’re offline — changes cannot be saved.</div><div id="msg" class="toast hidden"></div>
<section id="auth" class="wrap auth hidden"><div class="card"><h1>Health & Nutrition</h1><p class="sub">Private owner access</p><div id="setupBox" class="hidden"><h2>First-time setup</h2><p class="note">Enter the one-time setup code and choose a password of at least 12 characters.</p><form id="setupForm"><div class="field"><label>Setup code</label><input id="setupToken" autocomplete="one-time-code" required></div><div class="field"><label>New password</label><input id="newpass" type="password" autocomplete="new-password" required minlength="12"></div><div class="field"><label>Repeat password</label><input id="newpass2" type="password" autocomplete="new-password" required minlength="12"></div><button class="btn" type="submit">Secure my diary</button></form></div><div id="loginBox" class="hidden"><h2>Sign in</h2><form id="loginForm"><div class="field"><label>Username</label><input id="username" value="owner" autocomplete="username"></div><div class="field"><label>Password</label><input id="password" type="password" autocomplete="current-password"></div><button class="btn" type="submit">Sign in</button></form></div></div></section>
<div id="app" class="hidden"><main class="wrap"><div class="top"><div><h1>Health & Nutrition</h1><div class="sub">Your diary · Today</div></div><button id="logout" class="btn alt">Log out</button></div>
<section id="today" class="screen active"><div class="card"><div class="sub">PROTEIN</div><div id="protein" class="hero">—</div><div id="remain" class="sub">—</div><div class="bar" style="margin-top:14px"><i id="pbar"></i></div></div><div class="grid"><div class="card metric"><div class="sub">Calories</div><strong id="cal">—</strong></div><div class="card metric"><div class="sub">Carbs</div><strong id="carb">—</strong></div><div class="card metric"><div class="sub">Fat</div><strong id="fat">—</strong></div><div class="card metric"><div class="sub">Fibre</div><strong id="fibre">—</strong></div></div><div class="card"><h3>Today’s diary</h3><div id="todayEntries"></div></div></section>
<section id="diary" class="screen"><div class="card"><h2>Diary</h2><div class="field"><label>Date</label><input id="diaryDate" type="date"></div><div id="diaryEntries"></div></div></section>
<section id="add" class="screen"><div class="card"><h2>Add / edit food</h2><div class="field"><label>Food</label><input id="fName" maxlength="200"></div><div class="field"><label>Amount</label><input id="fQty" maxlength="200"></div><div class="grid"><div class="field"><label>Protein g</label><input id="fProtein" type="number" min="0" step="0.1"></div><div class="field"><label>Calories</label><input id="fCal" type="number" min="0" step="0.1"></div><div class="field"><label>Carbs g</label><input id="fCarbs" type="number" min="0" step="0.1"></div><div class="field"><label>Fat g</label><input id="fFat" type="number" min="0" step="0.1"></div><div class="field"><label>Fibre g</label><input id="fFibre" type="number" min="0" step="0.1"></div><div class="field"><label>Evidence</label><select id="fEvidence"><option>VERIFIED</option><option>ESTIMATED</option><option selected>REPORTED</option><option>UNKNOWN</option></select></div></div><div class="row"><button id="saveFood" class="btn">Save to diary</button><button id="deleteFood" class="btn danger hidden">Delete</button></div><p class="note">Blank macros stay UNKNOWN. They are never converted to zero.</p></div></section>
<section id="progress" class="screen"><div class="card"><h2>Progress</h2><div class="row"><div class="field"><label>Weight kg</label><input id="mWeight" type="number" min="0" step="0.1"></div><div class="field"><label>Waist cm</label><input id="mWaist" type="number" min="0" step="0.1"></div></div><button id="addMeasure" class="btn">Add measurement</button></div><div class="card"><h3>Measurements</h3><div id="measureList"></div></div><div class="card"><h3>Protein · 30 days</h3><div id="proteinDays"></div></div></section>
<section id="settings" class="screen"><div class="card"><h2>Settings</h2><div class="field"><label>Daily protein target (g)</label><input id="sProtein" type="number" min="50" max="300" step="1"></div><button id="saveSettings" class="btn">Save target</button><p class="note"><strong>Goal:</strong> <span id="sGoal"></span></p><p class="note"><strong>Timezone:</strong> <span id="sTz"></span></p></div></section></main>
<nav class="nav"><button class="active" data-tab="today">Today</button><button data-tab="diary">Diary</button><button data-tab="add">Add</button><button data-tab="progress">Progress</button><button data-tab="settings">Settings</button></nav><div id="toast" class="toast hidden"><span>Entry deleted</span><button id="undoBtn" class="btn alt">Undo</button></div></div><script src="/app.js"></script></body></html>`;

module.exports=async(req,res)=>{
  const path=new URL(req.url,'https://x').pathname;
  try{
    if(path.startsWith('/api/')) return await api(req,res,path);
    if(path==='/manifest.webmanifest') return text(res,200,MANIFEST,'application/manifest+json; charset=utf-8');
    if(path==='/sw.js') return text(res,200,SW,'application/javascript; charset=utf-8');
    if(path==='/app.js') return text(res,200,APPJS,'application/javascript; charset=utf-8');
    if(path==='/icon.svg') return text(res,200,ICON,'image/svg+xml');
    if(req.method!=='GET'&&req.method!=='HEAD') return json(res,405,{ok:false,error:'METHOD_NOT_ALLOWED'});
    const page=process.env.HN_INSTALL_MODE==='independent-per-user'?HTML.replace('Enter the one-time setup code and choose a password of at least 12 characters.','Choose a password of at least 12 characters to secure your private diary. Your username is owner.').replace('<div class="field"><label>Setup code</label><input id="setupToken" autocomplete="one-time-code" required></div>','<input id="setupToken" type="hidden" value="">'):HTML;
    return text(res,200,page,'text/html; charset=utf-8');
  }catch(e){
    console.error('request_error',e?.code||e?.message||'unknown');
    return json(res,e.status||500,{ok:false,error:e.code||'SERVER_ERROR'});
  }
};
