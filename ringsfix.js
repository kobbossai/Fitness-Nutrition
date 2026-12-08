const previous=require('./v155waterfront');
function capture(base,req,path){return new Promise(async resolve=>{const h={},c=[];let done=false,r;const finish=()=>{if(done)return;done=true;resolve({status:r.statusCode||200,headers:h,body:Buffer.concat(c).toString('utf8')})};r={statusCode:200,headersSent:false,setHeader(k,v){h[String(k).toLowerCase()]=v},getHeader(k){return h[String(k).toLowerCase()]},removeHeader(k){delete h[String(k).toLowerCase()]},writeHead(n,x){this.statusCode=n;if(x)for(const[k,v]of Object.entries(x))this.setHeader(k,v)},write(x){if(x!=null)c.push(Buffer.isBuffer(x)?x:Buffer.from(String(x)));return true},end(x=''){if(x!=null)c.push(Buffer.isBuffer(x)?x:Buffer.from(String(x)));finish()}};try{await previous.send(base,req,r,path);if(!done)finish()}catch(e){resolve({status:500,headers:{},body:'Internal error'})}})}
function relay(res,r,b,t){res.statusCode=r.status;for(const[k,v]of Object.entries(r.headers||{})){if(k==='content-length'||k==='content-encoding')continue;try{res.setHeader(k,v)}catch{}}if(t)res.setHeader('content-type',t);res.setHeader('cache-control','no-store, max-age=0');res.end(b)}
const CSS='.kb-progress-ring{transition:none!important}.kb-progress-ring b{transition:none!important}.kb-measure-date157{margin:8px 0 14px}.kb-measure-date157 input{width:180px;max-width:100%;min-height:44px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);padding:10px 12px}#gCustom{display:flex;flex-wrap:wrap;align-items:flex-start;gap:10px;width:250px;max-width:100%}#gCustom .field{flex:0 0 120px;width:120px;min-width:0;max-width:100%;margin-bottom:8px}#settings #gCustom input[type=time]{box-sizing:border-box;display:block;width:120px!important;min-width:0!important;max-width:100%!important;height:40px!important;min-height:40px!important;padding:6px 8px!important;border-radius:10px;font-size:16px;line-height:24px;-webkit-appearance:none;appearance:none}#gCustom input[type=time]::-webkit-date-and-time-value{min-width:0;text-align:left;padding:0}.kb-target-note157{margin-top:8px;color:var(--muted);font-size:12px}';
const DASH=require('./dashboard-state').script;
const MACROS=String.raw`;(()=>{
const q=s=>document.querySelector(s),num=id=>{const e=q('#'+id),s=e&&String(e.value).trim(),v=s?Number(s):NaN;return Number.isFinite(v)?v:null};
function age(v){if(!/^\d{4}-\d{2}-\d{2}$/.test(v||''))return null;const d=new Date(v+'T12:00:00'),n=new Date();if(!Number.isFinite(d.getTime())||d.getFullYear()!==Number(v.slice(0,4))||d.getMonth()+1!==Number(v.slice(5,7))||d.getDate()!==Number(v.slice(8,10)))return null;let a=n.getFullYear()-d.getFullYear(),m=n.getMonth()-d.getMonth();if(m<0||(m===0&&n.getDate()<d.getDate()))a--;return a>0&&a<=120?a:null}
function calc(){
const w=num('sWeight'),h=num('sHeight'),a=age(q('#sDob')?.value),sex=q('#sSex')?.value,act=q('#sActivity')?.value,rawTraining=q('#sTraining')?.value,training=String(rawTraining??'').trim()===''?0:num('sTraining'),goal=q('#gPrimary')?.value||'MAINTAIN',diet=q('#gDiet')?.value||'FLEXIBLE',hp=!!q('#gHighProtein')?.checked;
const factors={SEDENTARY:1.2,LIGHT:1.375,MODERATE:1.55,VERY_ACTIVE:1.725,EXTRA_ACTIVE:1.9},goals={FAT_LOSS:.85,MAINTAIN:1,RECOMP:.95,BUILD_MUSCLE:1.05};
if(w==null||w<20||w>500||h==null||h<100||h>250||a==null||!['MALE','FEMALE'].includes(sex)||!Object.hasOwn(factors,act)||!Object.hasOwn(goals,goal)||!['FLEXIBLE','LOWER_CARB','KETO','CARNIVORE'].includes(diet)||training==null||training<0||training>14)return null;
const bmr=10*w+6.25*h-5*a+(sex==='MALE'?5:-161),tdee=bmr*factors[act],cal=Math.max(sex==='MALE'?1500:1200,Math.round(tdee*goals[goal]/10)*10);
let pf=goal==='MAINTAIN'?1.6:1.8;if(training>=4||hp)pf=Math.max(pf,2);
const protein=Math.round(w*pf),minFat=Math.round(w*.8),availableCarbs=(cal-protein*4-minFat*9)/4,minCarbs=diet==='KETO'?30:diet==='CARNIVORE'?20:diet==='LOWER_CARB'?70:80;
if(!Number.isFinite(cal)||availableCarbs<minCarbs)return null;
const carbs=diet==='KETO'?30:diet==='CARNIVORE'?20:diet==='LOWER_CARB'?Math.min(130,Math.round(availableCarbs)):Math.round(availableCarbs),fat=Math.max(minFat,Math.round((cal-protein*4-carbs*4)/9));
if(Math.abs(protein*4+carbs*4+fat*9-cal)>5)return null;
return{calories_kcal:cal,protein_g:protein,carbs_g:carbs,fat_g:fat,fibre_g:diet==='CARNIVORE'?null:30,bmr:Math.round(bmr),maintenance:Math.round(tdee)};
}
function show(r){const out=q('#gSuggestion'),btn=q('#applySuggestion');if(btn){btn.classList.toggle('hidden',!r);btn.disabled=!r}if(!r){if(out)out.textContent='Check your profile details to calculate a consistent set of suggested targets.';return}if(out)out.innerHTML='<strong>Suggested targets:</strong> '+r.calories_kcal+' kcal · '+r.protein_g+' g protein · '+r.carbs_g+' g carbs · '+r.fat_g+' g fat'+(r.fibre_g==null?'':' · '+r.fibre_g+' g fibre')+'<br><span class="sub">Estimated from your profile and goal. Changing your profile or goal fills all four targets together. Review and save settings to keep them. These are estimates.</span>'}
function recalc(){const r=calc();window.kbMacroRecommendation=r;show(r);return r}
window.kbRecalculateMacros=()=>apply(false);
function apply(notify=true){const r=recalc();if(!r)return null;for(const[id,k]of [['sCalories','calories_kcal'],['sProtein','protein_g'],['sCarbs','carbs_g'],['sFat','fat_g'],['sFibre','fibre_g']]){const e=q('#'+id);if(e)e.value=r[k]??''}if(notify&&typeof flash==='function')flash('All targets filled in — review and save settings');return r}
window.kbApplyMacroTargets=()=>apply(false);
window.kbFillMissingMacroTargets=()=>{if(['sCalories','sProtein','sCarbs','sFat'].some(id=>num(id)==null))apply(false)};
function bind(){for(const id of ['sWeight','sHeight','sDob','sSex','sActivity','sTraining','gPrimary','gDiet','gHighProtein']){const e=q('#'+id);if(e&&!e.dataset.kbMacro157){e.dataset.kbMacro157='1';e.addEventListener('input',()=>apply(false));e.addEventListener('change',()=>apply(false))}}const b=q('#applySuggestion');if(b)b.onclick=apply;apply(false)}
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',()=>{bind();setTimeout(bind,700);setTimeout(bind,1800)},{once:true}):(bind(),setTimeout(bind,700));
})();`;
const PROGRESS=require('./progress-view').script;
const SCORE=String.raw`;(()=>{function go(){if(window.kbRefreshDashboard)window.kbRefreshDashboard()}document.readyState==='loading'?document.addEventListener('DOMContentLoaded',go,{once:true}):go()})();`;
function stripRingWriters(body){let b=body;
b=b.replace("if(cal!=null&&q('#sCalories')){q('#sCalories').value=cal;sync153()}",'');
b=b.replace(/function calc\(\)\{const w=num\('#sWeight'\)[\s\S]*?\}async function loadGoals\(\)/,'function calc(){if(window.kbRecalculateMacros)window.kbRecalculateMacros()}async function loadGoals()');
b=b.replace("if(q('#applySuggestion'))q('#applySuggestion').onclick=apply;",'');
b=b.replace("set('sSugar',s.default_sugar_target_g);profileCalc153();","set('sSugar',s.default_sugar_target_g);profileCalc153();if(window.kbRecalculateMacros)window.kbRecalculateMacros();");
b=b.replace(/setInterval\(\(\)=>\{brand153\(\);sync153\(\)\},800\)/,'setInterval(()=>{brand153()},800)');
b=b.replace(/sync153\(\);/g,'');
for(const name of ['renderMeasurements6','renderMeasurements147','renderMeasurements148'])b=b.replace('async function '+name+'(){','async function '+name+'(){if(window.renderMeasurements157)return window.renderMeasurements157();');
return b;}
function releaseLabels(body){return body.replace(/Current: v[0-9][A-Za-z0-9.-]*/g,'Current: v1.5.12').replace(/current: v[0-9][A-Za-z0-9.-]*/g,'current: v1.5.12').replace(/Installing v[0-9][A-Za-z0-9.-]*/g,'Installing v1.5.12').replace(/hn-shell-v[0-9][A-Za-z0-9.-]*/g,'hn-shell-v1.5.12').replace(/is current/g,'is current');}
function cleanHtml(body){let b=body;b=b.replace('Suggestions never overwrite your targets automatically. Review them before saving.','Daily calories, protein, carbs and fat are calculated from your profile and goals. Save settings or goals to keep all four targets.');b=b.replace(/<script>\(function\(\)\{function n\(id\)[\s\S]*?setInterval\(sync,800\)\}\)\(\);<\/script>/g,'');return b}
async function send(base,req,res,path){if(path==='/score.js'){res.statusCode=200;res.setHeader('content-type','application/javascript; charset=utf-8');res.setHeader('cache-control','no-cache');return res.end(SCORE)}const r=await capture(base,req,path);if(path==='/'&&r.status===200)return relay(res,r,cleanHtml(r.body).replace('</head>','<style id="kb-v157-dashboard">'+CSS+'</style></head>'),'text/html; charset=utf-8');if(path==='/app.js'&&r.status===200)return relay(res,r,releaseLabels(stripRingWriters(r.body)+DASH+MACROS+PROGRESS+require('./settings-release').script+require('./app-update').script('1.5.12')),'application/javascript; charset=utf-8');if(path==='/sw.js'&&r.status===200)return relay(res,r,releaseLabels(r.body),'application/javascript; charset=utf-8');return relay(res,r,r.body)}
module.exports={send};


