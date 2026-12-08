const reply=(status,body)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
const max=1800000;
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<100000?v:null;
export default {async fetch(request,env){
 if(new URL(request.url).pathname!=='/meal'||request.method!=='POST')return reply(404,{ok:false,error:'NOT_FOUND'});
 if(typeof env.MEAL_SECRET!=='string'||env.MEAL_SECRET.length<32||typeof env.MODEL!=='string'||!env.AI)return reply(503,{ok:false,error:'PROVIDER_NOT_CONFIGURED'});
 if(request.headers.get('authorization')!=='Bearer '+env.MEAL_SECRET)return reply(401,{ok:false,error:'UNAUTHORIZED'});
 const reader=request.body?.getReader();
 if(!reader)return reply(400,{ok:false,error:'BAD_BODY'});
 let total=0, chunks=[];
 try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>max+128){await reader.cancel();return reply(413,{ok:false,error:'IMAGE_TOO_LARGE'});}chunks.push(value);}}
 catch{return reply(400,{ok:false,error:'BAD_BODY'});}
 let image;
 try{image=JSON.parse(await new Blob(chunks).text()).image_data_url;}
 catch{return reply(400,{ok:false,error:'BAD_BODY'});}
 if(typeof image!=='string'||image.length>max||!/^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image))return reply(400,{ok:false,error:'INVALID_IMAGE'});
 try{
  const r=await env.AI.run(env.MODEL,{task:'query',image,question:'Describe only the visible foods and estimate portions and nutrition. Return JSON with foods [{name,estimated_grams}] and estimated {calories_kcal,protein_g,carbs_g,fat_g,fibre_g}. Use null when unknown.',reasoning:false,max_tokens:900,temperature:0.1,stream:false});
  const x=r?.result&&typeof r.result==='object'?r.result:r;
  const raw=typeof x==='string'?x:x?.answer||x?.response||x?.result||x?.text||'';
  const match=String(raw).match(/\{[\s\S]*\}/);if(!match)throw Error('MODEL_BAD_OUTPUT');
  const out=JSON.parse(match[0]);
  const foods=(Array.isArray(out.foods)?out.foods:[]).slice(0,20).flatMap(v=>typeof v?.name==='string'&&v.name.trim()?[{name:v.name.trim().slice(0,120),estimated_grams:finite(v.estimated_grams)}]:[]);
  const estimated=Object.fromEntries(['calories_kcal','protein_g','carbs_g','fat_g','fibre_g'].map(k=>[k,finite(out.estimated?.[k])]));
  return reply(200,{ok:true,foods,estimated,evidence_status:'ESTIMATED',image_stored:false,model:env.MODEL});
 }catch{return reply(502,{ok:false,error:'VISION_PROVIDER_FAILED'});}
}};
