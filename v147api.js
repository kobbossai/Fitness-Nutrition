const {neon}=require('./db');
const {json,ownerOK,readBody}=require('./helpers');
const sql=neon(process.env.NEON_DATABASE_URL||process.env.DATABASE_URL||'');
const FIELDS=['weight_kg','height_cm','waist_cm','chest_cm','bicep_cm','forearm_cm','hips_cm','thigh_cm','calf_cm','neck_cm'];
const EVIDENCE=new Set(['VERIFIED','ESTIMATED','REPORTED','UNKNOWN']);
function numberOrNull(v){
  if(v===null||v===undefined||v==='')return null;
  const n=Number(v);
  return Number.isFinite(n)?n:NaN;
}
function validValue(k,v){
  if(v===null)return true;
  if(!Number.isFinite(v)||v<=0)return false;
  if(k==='height_cm')return v<=300;
  if(k==='weight_kg')return v<=1000;
  return v<=500;
}
async function loadMeasurements(){
  return sql`SELECT id,measured_at,weight_kg,height_cm,waist_cm,chest_cm,bicep_cm,forearm_cm,hips_cm,thigh_cm,calf_cm,neck_cm,evidence_status,notes FROM body_measurements ORDER BY measured_at DESC,id DESC LIMIT 100`;
}
async function loadProteinDays(){
  return sql`SELECT (consumed_at AT TIME ZONE 'Europe/London')::date AS day, SUM(protein_g)::float8 AS protein_g FROM nutrition_entries WHERE deleted_at IS NULL AND consumed_at >= now() - interval '30 days' AND protein_g IS NOT NULL GROUP BY 1 ORDER BY 1 ASC`;
}
async function handle(req,res,u){
  if((u.pathname==='/api/progress-v147'||u.pathname==='/api/progress')&&req.method==='GET'){
    if(!await ownerOK(req))return json(res,401,{ok:false,error:'AUTH_REQUIRED'});
    try{
      const measurements=await loadMeasurements();
      if(u.pathname==='/api/progress'){
        const protein_days=await loadProteinDays();
        return json(res,200,{ok:true,measurements,protein_days});
      }
      return json(res,200,{ok:true,measurements});
    }catch(e){
      console.error('v147 progress',e);
      return json(res,500,{ok:false,error:'MEASUREMENT_HISTORY_FAILED'});
    }
  }
  if(u.pathname==='/api/measurements-v147'&&req.method==='POST'){
    if(!await ownerOK(req))return json(res,401,{ok:false,error:'AUTH_REQUIRED'});
    let b;
    try{b=await readBody(req,100000)}catch(e){return json(res,400,{ok:false,error:e.message==='BODY_TOO_LARGE'?'BODY_TOO_LARGE':'INVALID_JSON'})}
    const v={};
    for(const k of FIELDS){
      v[k]=numberOrNull(b[k]);
      if(!validValue(k,v[k]))return json(res,400,{ok:false,error:'INVALID_MEASUREMENT',field:k});
    }
    if(!FIELDS.some(k=>v[k]!==null))return json(res,400,{ok:false,error:'MEASUREMENT_REQUIRED'});
    const evidence=EVIDENCE.has(b.evidence_status)?b.evidence_status:'REPORTED';
    const notes=b.notes?String(b.notes).slice(0,500):null;
    try{
      const r=await sql`INSERT INTO body_measurements(weight_kg,height_cm,waist_cm,chest_cm,bicep_cm,forearm_cm,hips_cm,thigh_cm,calf_cm,neck_cm,evidence_status,notes) VALUES(${v.weight_kg},${v.height_cm},${v.waist_cm},${v.chest_cm},${v.bicep_cm},${v.forearm_cm},${v.hips_cm},${v.thigh_cm},${v.calf_cm},${v.neck_cm},${evidence},${notes}) RETURNING id,measured_at,weight_kg,height_cm,waist_cm,chest_cm,bicep_cm,forearm_cm,hips_cm,thigh_cm,calf_cm,neck_cm,evidence_status,notes`;
      return json(res,201,{ok:true,measurement:r[0]});
    }catch(e){
      console.error('v147 measurement save',e);
      return json(res,500,{ok:false,error:'MEASUREMENT_SAVE_FAILED'});
    }
  }
  return false;
}
module.exports={handle};
