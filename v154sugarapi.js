const {neon}=require('./db');
const {json,ownerOK,readBody}=require('./helpers');
const sql=neon(process.env.NEON_DATABASE_URL||process.env.DATABASE_URL||'');
const TZ='Europe/London';
function sameOrigin(req){const o=req.headers.origin;if(!o)return true;const proto=String(req.headers['x-forwarded-proto']||'https').split(',')[0].trim();return o===proto+'://'+req.headers.host}
async function auth(req,res){if(!await ownerOK(req)){json(res,401,{ok:false,error:'AUTH_REQUIRED'});return false}return true}
function sugarValue(v){if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=100000?n:NaN}
async function handle(req,res,u){
  if(u.pathname==='/api/sugar/today'&&req.method==='GET'){
    if(!await auth(req,res))return true;
    try{const rows=await sql`SELECT id,sugar_g FROM nutrition_entries WHERE deleted_at IS NULL AND (consumed_at AT TIME ZONE ${TZ})::date=(now() AT TIME ZONE ${TZ})::date ORDER BY consumed_at,id`;const st=(await sql`SELECT default_sugar_target_g FROM nutrition_settings WHERE id=1`)[0]||{};let known=0,total=0;for(const r of rows)if(r.sugar_g!=null){known++;total+=Number(r.sugar_g)||0}json(res,200,{ok:true,sugar_g:known?total:null,sugar_known:known,target_sugar_g:st.default_sugar_target_g??null,entries:rows});return true}catch(e){console.error('sugar today',e);json(res,500,{ok:false,error:'SUGAR_LOAD_FAILED'});return true}
  }
  if(u.pathname==='/api/sugar/settings'&&req.method==='GET'){
    if(!await auth(req,res))return true;try{const st=(await sql`SELECT default_sugar_target_g FROM nutrition_settings WHERE id=1`)[0]||{};json(res,200,{ok:true,sugar_g:st.default_sugar_target_g??null});return true}catch(e){json(res,500,{ok:false,error:'SUGAR_SETTINGS_FAILED'});return true}
  }
  if(u.pathname==='/api/sugar/settings'&&req.method==='PUT'){
    if(!await auth(req,res))return true;if(!sameOrigin(req)){json(res,403,{ok:false,error:'ORIGIN_REQUIRED'});return true}let b;try{b=await readBody(req,100000)}catch{json(res,400,{ok:false,error:'INVALID_JSON'});return true}const sugar=sugarValue(b.sugar_g);if(Number.isNaN(sugar)){json(res,400,{ok:false,error:'INVALID_SUGAR_TARGET'});return true}try{await sql`UPDATE nutrition_settings SET default_sugar_target_g=${sugar},updated_at=now() WHERE id=1`;json(res,200,{ok:true,sugar_g:sugar});return true}catch(e){json(res,500,{ok:false,error:'SUGAR_SETTINGS_FAILED'});return true}
  }
  if(u.pathname==='/api/sugar/diary'&&req.method==='GET'){
    if(!await auth(req,res))return true;const date=u.searchParams.get('date');if(!/^\d{4}-\d{2}-\d{2}$/.test(String(date||''))){json(res,400,{ok:false,error:'INVALID_DATE'});return true}try{const rows=await sql`SELECT id,sugar_g FROM nutrition_entries WHERE deleted_at IS NULL AND (consumed_at AT TIME ZONE ${TZ})::date=${date}::date ORDER BY consumed_at,id`;json(res,200,{ok:true,entries:rows});return true}catch(e){json(res,500,{ok:false,error:'SUGAR_LOAD_FAILED'});return true}
  }
  const m=u.pathname.match(/^\/api\/entries\/(\d+)\/sugar$/);
  if(m&&req.method==='PUT'){
    if(!await auth(req,res))return true;if(!sameOrigin(req)){json(res,403,{ok:false,error:'ORIGIN_REQUIRED'});return true}let b;try{b=await readBody(req,100000)}catch{json(res,400,{ok:false,error:'INVALID_JSON'});return true}const sugar=sugarValue(b.sugar_g);if(Number.isNaN(sugar)){json(res,400,{ok:false,error:'INVALID_SUGAR'});return true}try{const r=await sql`UPDATE nutrition_entries SET sugar_g=${sugar},updated_at=now() WHERE id=${Number(m[1])} AND deleted_at IS NULL RETURNING id,sugar_g`;if(!r[0])json(res,404,{ok:false,error:'NOT_FOUND'});else json(res,200,{ok:true,entry:r[0]});return true}catch(e){json(res,500,{ok:false,error:'SUGAR_SAVE_FAILED'});return true}
  }
  return false;
}
module.exports={handle};
