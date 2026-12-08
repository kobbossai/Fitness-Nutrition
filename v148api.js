const {neon}=require('./db');
const {json,ownerOK,readBody}=require('./helpers');
const previous=require('./v147api');
const sql=neon(process.env.NEON_DATABASE_URL||process.env.DATABASE_URL||'');
const FIELDS=['weight_kg','height_cm','waist_cm','chest_cm','bicep_cm','forearm_cm','hips_cm','thigh_cm','calf_cm','neck_cm'];
const LIMITS={weight_kg:1000,height_cm:300,waist_cm:500,chest_cm:300,bicep_cm:150,forearm_cm:100,hips_cm:300,thigh_cm:200,calf_cm:120,neck_cm:100};
const EVIDENCE=new Set(['VERIFIED','ESTIMATED','REPORTED','UNKNOWN']);
function sameOrigin(req){const o=req.headers.origin;if(!o)return true;const proto=String(req.headers['x-forwarded-proto']||'https').split(',')[0].trim(),host=req.headers.host;return o===`${proto}://${host}`}
function numberOrNull(v){if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:NaN}
function validValue(k,v){return v===null||(Number.isFinite(v)&&v>0&&v<=LIMITS[k])}
function clean(v,max){if(v===null||v===undefined)return null;const s=String(v).trim();return s?s.slice(0,max):null}
function contactBody(b){const kind=clean(b.kind,40),label=clean(b.label,120),value=clean(b.value,500),url=clean(b.url,1000);let sort=Number.parseInt(b.sort_order??0,10);if(!Number.isFinite(sort))sort=0;sort=Math.max(-1000,Math.min(1000,sort));return{kind,label,value,url,sort}}
async function loadMeasurements(){return sql`SELECT id,measured_at,weight_kg,height_cm,waist_cm,chest_cm,bicep_cm,forearm_cm,hips_cm,thigh_cm,calf_cm,neck_cm,evidence_status,notes FROM body_measurements WHERE deleted_at IS NULL ORDER BY measured_at DESC,id DESC LIMIT 100`}
function validDay(day){return typeof day==='string'&&/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+'T00:00:00Z'))&&new Date(day+'T00:00:00Z').toISOString().slice(0,10)===day}
async function loadMeasurementsForDay(day){return sql`SELECT id,measured_at,weight_kg,height_cm,waist_cm,chest_cm,bicep_cm,forearm_cm,hips_cm,thigh_cm,calf_cm,neck_cm,evidence_status,notes FROM body_measurements WHERE deleted_at IS NULL AND (measured_at AT TIME ZONE 'Europe/London')::date=${day}::date ORDER BY measured_at DESC,id DESC`}
async function loadProteinDays(){return sql`SELECT (consumed_at AT TIME ZONE 'Europe/London')::date AS day, SUM(protein_g)::float8 AS protein_g FROM nutrition_entries WHERE deleted_at IS NULL AND consumed_at >= now() - interval '30 days' AND protein_g IS NOT NULL GROUP BY 1 ORDER BY 1 ASC`}
async function requireOwner(req,res){if(!await ownerOK(req)){json(res,401,{ok:false,error:'AUTH_REQUIRED'});return false}return true}
async function handle(req,res,u){
  if((u.pathname==='/api/progress-v147'||u.pathname==='/api/progress')&&req.method==='GET'){
    if(!await requireOwner(req,res))return;
    const day=u.searchParams.get('date');
    if(u.searchParams.has('date')&&(u.searchParams.getAll('date').length!==1||!validDay(day)))return json(res,400,{ok:false,error:'INVALID_DATE'});
    try{const measurements=day?await loadMeasurementsForDay(day):await loadMeasurements();if(u.pathname==='/api/progress'){const protein_days=await loadProteinDays();return json(res,200,{ok:true,measurements,protein_days})}return json(res,200,{ok:true,measurements})}catch(e){console.error('v148 progress',e);return json(res,500,{ok:false,error:'MEASUREMENT_HISTORY_FAILED'})}
  }
  if(u.pathname==='/api/measurements-v147'&&req.method==='POST'){
    if(!await requireOwner(req,res))return;if(!sameOrigin(req))return json(res,403,{ok:false,error:'ORIGIN_REQUIRED'});
    let b;try{b=await readBody(req,100000)}catch(e){return json(res,400,{ok:false,error:e.message==='BODY_TOO_LARGE'?'BODY_TOO_LARGE':'INVALID_JSON'})}
    const v={};for(const k of FIELDS){v[k]=numberOrNull(b[k]);if(!validValue(k,v[k]))return json(res,400,{ok:false,error:'INVALID_MEASUREMENT',field:k})}
    if(!FIELDS.some(k=>v[k]!==null))return json(res,400,{ok:false,error:'MEASUREMENT_REQUIRED'});
    const evidence=EVIDENCE.has(b.evidence_status)?b.evidence_status:'REPORTED',notes=clean(b.notes,500);
    try{const r=await sql`INSERT INTO body_measurements(weight_kg,height_cm,waist_cm,chest_cm,bicep_cm,forearm_cm,hips_cm,thigh_cm,calf_cm,neck_cm,evidence_status,notes) VALUES(${v.weight_kg},${v.height_cm},${v.waist_cm},${v.chest_cm},${v.bicep_cm},${v.forearm_cm},${v.hips_cm},${v.thigh_cm},${v.calf_cm},${v.neck_cm},${evidence},${notes}) RETURNING id,measured_at,weight_kg,height_cm,waist_cm,chest_cm,bicep_cm,forearm_cm,hips_cm,thigh_cm,calf_cm,neck_cm,evidence_status,notes`;return json(res,201,{ok:true,measurement:r[0]})}catch(e){console.error('v148 measurement save',e);return json(res,500,{ok:false,error:'MEASUREMENT_SAVE_FAILED'})}
  }
  let m=u.pathname.match(/^\/api\/measurements-v148\/(\d+)$/);
  if(m&&req.method==='DELETE'){
    if(!await requireOwner(req,res))return;if(!sameOrigin(req))return json(res,403,{ok:false,error:'ORIGIN_REQUIRED'});
    try{const r=await sql`UPDATE body_measurements SET deleted_at=now() WHERE id=${Number(m[1])} AND deleted_at IS NULL RETURNING id,deleted_at`;return r[0]?json(res,200,{ok:true,measurement:r[0]}):json(res,404,{ok:false,error:'NOT_FOUND'})}catch(e){console.error('v148 measurement delete',e);return json(res,500,{ok:false,error:'MEASUREMENT_DELETE_FAILED'})}
  }
  if(u.pathname==='/api/profile-contacts'&&req.method==='GET'){
    if(!await requireOwner(req,res))return;
    try{const contacts=await sql`SELECT id,kind,label,value,url,sort_order,created_at,updated_at FROM profile_contacts WHERE deleted_at IS NULL ORDER BY sort_order,id`;return json(res,200,{ok:true,contacts})}catch(e){console.error('v148 contacts read',e);return json(res,500,{ok:false,error:'CONTACTS_LOAD_FAILED'})}
  }
  if(u.pathname==='/api/profile-contacts'&&req.method==='POST'){
    if(!await requireOwner(req,res))return;if(!sameOrigin(req))return json(res,403,{ok:false,error:'ORIGIN_REQUIRED'});
    let b;try{b=await readBody(req,100000)}catch{return json(res,400,{ok:false,error:'INVALID_JSON'})}const c=contactBody(b);if(!c.kind||!c.value)return json(res,400,{ok:false,error:'KIND_AND_VALUE_REQUIRED'});
    try{const r=await sql`INSERT INTO profile_contacts(kind,label,value,url,sort_order) VALUES(${c.kind},${c.label},${c.value},${c.url},${c.sort}) RETURNING id,kind,label,value,url,sort_order,created_at,updated_at`;return json(res,201,{ok:true,contact:r[0]})}catch(e){console.error('v148 contact create',e);return json(res,500,{ok:false,error:'CONTACT_SAVE_FAILED'})}
  }
  m=u.pathname.match(/^\/api\/profile-contacts\/(\d+)$/);
  if(m&&req.method==='PUT'){
    if(!await requireOwner(req,res))return;if(!sameOrigin(req))return json(res,403,{ok:false,error:'ORIGIN_REQUIRED'});
    let b;try{b=await readBody(req,100000)}catch{return json(res,400,{ok:false,error:'INVALID_JSON'})}const c=contactBody(b);if(!c.kind||!c.value)return json(res,400,{ok:false,error:'KIND_AND_VALUE_REQUIRED'});
    try{const r=await sql`UPDATE profile_contacts SET kind=${c.kind},label=${c.label},value=${c.value},url=${c.url},sort_order=${c.sort},updated_at=now() WHERE id=${Number(m[1])} AND deleted_at IS NULL RETURNING id,kind,label,value,url,sort_order,created_at,updated_at`;return r[0]?json(res,200,{ok:true,contact:r[0]}):json(res,404,{ok:false,error:'NOT_FOUND'})}catch(e){console.error('v148 contact update',e);return json(res,500,{ok:false,error:'CONTACT_SAVE_FAILED'})}
  }
  if(m&&req.method==='DELETE'){
    if(!await requireOwner(req,res))return;if(!sameOrigin(req))return json(res,403,{ok:false,error:'ORIGIN_REQUIRED'});
    try{const r=await sql`UPDATE profile_contacts SET deleted_at=now(),updated_at=now() WHERE id=${Number(m[1])} AND deleted_at IS NULL RETURNING id,deleted_at`;return r[0]?json(res,200,{ok:true,contact:r[0]}):json(res,404,{ok:false,error:'NOT_FOUND'})}catch(e){console.error('v148 contact delete',e);return json(res,500,{ok:false,error:'CONTACT_DELETE_FAILED'})}
  }
  return previous.handle(req,res,u);
}
module.exports={handle};

