'use strict';
function dashboardState(settingsResponse,todayResponse){
 const settings=settingsResponse.settings||{},targets=todayResponse.targets||{},totals=todayResponse.totals||{},empty=Array.isArray(todayResponse.entries)&&todayResponse.entries.length===0;
 const number=v=>v===null||v===undefined||v===''?null:Number.isFinite(Number(v))?Number(v):null;
 const result={};
 for(const [key,column] of [['protein','protein_g'],['calories','calories_kcal'],['carbs','carbs_g'],['fat','fat_g'],['fibre','fibre_g']]){
  const target=number(targets[column])??number(settings['default_'+column.replace('_','_target_')]),consumed=empty?0:number(totals[column]);
  const left=target!==null&&consumed!==null?Math.max(0,target-consumed):null,pct=target>0&&left!==null?Math.min(100,100*left/target):null;
  result[key]={consumed,target,left,pct,color:pct===null?'rgba(148,163,184,.22)':pct===0?'#ef4444':pct<=25?'#f59e0b':'#22c55e'};
 }
 return result;
}
const script=';(()=>{const model='+dashboardState.toString()+String.raw`;const q=s=>document.querySelector(s),round=n=>Math.round(n*10)/10;let running=null,queued=false;
function put(id,value,unit=''){const e=q('#'+id);if(e)e.textContent=value===null?'—':round(value)+unit;}
function paint(state){for(const [key,name,unit] of [['protein','Protein',' g'],['calories','Calories',' kcal'],['carbs','Carbs',' g'],['fat','Fat',' g'],['fibre','Fibre',' g']]){const m=state[key];put(key==='fibre'?'scoreFibreVal':'ring'+name+'Val',m.consumed,unit);put('score'+name+'Target',m.target,unit);put('score'+name+'Left',m.left,unit);if(key==='fibre')continue;const ring=q('#prog'+name);if(ring){ring.style.setProperty('--p',String(m.pct??0));ring.style.background=m.pct===null||m.pct===0?'conic-gradient('+m.color+' 100%,'+m.color+' 0)':'conic-gradient('+m.color+' '+m.pct+'%,rgba(148,163,184,.22) 0)';put('prog'+name+'Val',m.left,unit.trim());const small=ring.querySelector('small');if(small)small.textContent=name+' left';}}const bar=q('#scorePbar');if(bar)bar.style.width=(state.protein.target>0&&state.protein.consumed!==null?Math.min(100,100*state.protein.consumed/state.protein.target):0)+'%';window.kbDashboardSnapshot=state;}
function refresh(){if(running){queued=true;return running;}running=(async()=>{try{const [settings,today]=await Promise.all([api('/api/settings?dashboard='+Date.now()),api('/api/today?dashboard='+Date.now())]);paint(model(settings,today));}catch(e){if(e.status!==401)console.error('dashboard157',e);}finally{running=null;if(queued){queued=false;refresh();}}})();return running;}
window.kbRefreshDashboard=refresh;
const priorApi=api;api=async function(path,options){const result=await priorApi.apply(this,arguments);if(options&&options.method&&options.method!=='GET'&&/^\/api\/(entries|settings|goals|login|setup|water)/.test(path))setTimeout(refresh,0);return result;};
const priorToday=window.loadToday;if(typeof priorToday==='function')window.loadToday=async function(){const result=await priorToday.apply(this,arguments);await refresh();return result;};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});document.addEventListener('click',e=>{if(e.target?.closest?.('[data-tab]'))setTimeout(refresh,0);});
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',refresh,{once:true}):refresh();setInterval(()=>{if(!document.hidden)refresh();},15000);
})();`;
module.exports={dashboardState,script};
