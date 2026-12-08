'use strict';
const script=String.raw`;(()=>{
const q=s=>document.querySelector(s),number=id=>{const v=q('#'+id)?.value;return v==null||String(v).trim()===''?null:Number(v)},text=id=>q('#'+id)?.value||null;
function status(button,message,error=false){let box=q('#'+button.id+'Status');if(!box){box=document.createElement('p');box.id=button.id+'Status';box.setAttribute('role','status');box.setAttribute('aria-live','polite');button.insertAdjacentElement('afterend',box)}box.textContent=message;box.style.color=error?'#b91c1c':'inherit';}
const fields={protein_g:'sProtein',calories_kcal:'sCalories',carbs_g:'sCarbs',fat_g:'sFat',fibre_g:'sFibre',sugar_g:'sSugar',profile_name:'sName',date_of_birth:'sDob',sex:'sSex',height_cm:'sHeight',weight_kg:'sWeight',activity_level:'sActivity',training_sessions_per_week:'sTraining'};
const columns={protein_g:'default_protein_target_g',calories_kcal:'default_calories_target_kcal',carbs_g:'default_carbs_target_g',fat_g:'default_fat_target_g',fibre_g:'default_fibre_target_g',sugar_g:'default_sugar_target_g',profile_name:'profile_name',date_of_birth:'date_of_birth',sex:'sex',height_cm:'height_cm',activity_level:'activity_level',training_sessions_per_week:'training_sessions_per_week'};
const numeric=new Set(['protein_g','calories_kcal','carbs_g','fat_g','fibre_g','sugar_g','height_cm','weight_kg','training_sessions_per_week']);
function profile(){return Object.fromEntries(Object.entries(fields).map(([key,id])=>[key,numeric.has(key)?number(id):text(id)]))}
function same(a,b,key){if(a==null||a==='')return b==null||b==='';if(numeric.has(key))return Number(a)===Number(b);if(key==='date_of_birth')return String(a).slice(0,10)===String(b).slice(0,10);return String(a)===String(b)}
async function saveProfile(){const button=q('#saveSettings');if(!button||button.disabled)return;button.disabled=true;status(button,'Saving…');if(window.kbApplyMacroTargets)window.kbApplyMacroTargets();else if(window.kbFillMissingMacroTargets)window.kbFillMissingMacroTargets();const payload=profile();try{
const saved=await api('/api/settings',{method:'PUT',body:JSON.stringify(payload)});if(!saved?.ok)throw Error('Settings were not saved.');
const stored=await api('/api/settings?saved='+Date.now());if(!stored?.ok||Object.entries(columns).some(([key,column])=>!same(payload[key],stored.settings?.[column],key))||(payload.weight_kg!=null&&!same(payload.weight_kg,stored.calculated?.latest_weight_kg,'weight_kg')))throw Error('Could not confirm the saved settings. Please try again.');
const changed=Object.keys(fields).some(key=>!same(payload[key],profile()[key],key));status(button,changed?'✓ Saved. You have newer unsaved changes.':'✓ Profile and targets saved');
if(window.kbRefreshDashboard)await window.kbRefreshDashboard();return true;
}catch(e){status(button,'Save failed: '+(e.data?.error||e.message||'Please try again.'),true);return false}finally{button.disabled=false}}
function goals(){return{primary_goal:text('gPrimary'),diet_pattern:text('gDiet'),high_protein_enabled:!!q('#gHighProtein')?.checked,fasting_protocol:text('gFasting')||'NONE',fasting_start_time:text('gFastStart'),fasting_end_time:text('gFastEnd'),fasting_days_per_week:number('gFastDays')}}
async function saveGoalSettings(){const button=q('#saveGoals');if(!button||button.disabled)return;button.disabled=true;status(button,'Saving…');const payload=goals();try{
const saved=await api('/api/goals',{method:'PUT',body:JSON.stringify(payload)});if(!saved?.ok)throw Error('Goals were not saved.');
const stored=await api('/api/goals?saved='+Date.now()),g=stored.goals||{};
if(!stored.ok||['primary_goal','diet_pattern','high_protein_enabled','fasting_protocol'].some(key=>payload[key]!==g[key])||(payload.fasting_protocol==='CUSTOM'&&['fasting_start_time','fasting_end_time'].some(key=>payload[key]!==g[key]))||(payload.fasting_protocol!=='NONE'&&Number(payload.fasting_days_per_week)!==Number(g.fasting_days_per_week)))throw Error('Could not confirm the saved goals. Please try again.');
if(window.kbRecalculateMacros)window.kbRecalculateMacros();if(!await saveProfile())throw Error('Goals saved, but daily targets were not confirmed. Save settings to retry.');status(button,JSON.stringify(payload)===JSON.stringify(goals())?'✓ Goals and daily targets saved':'✓ Goals and daily targets saved. You have newer unsaved changes.');
}catch(e){status(button,'Save failed: '+(e.data?.error||e.message||'Please try again.'),true)}finally{button.disabled=false}}
saveSettings=saveProfile;saveGoals=saveGoalSettings;
function bind(){const s=q('#saveSettings'),g=q('#saveGoals');if(s)s.onclick=saveProfile;if(g)g.onclick=saveGoalSettings;}
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',bind,{once:true}):bind();setTimeout(bind,3300);
})();`;
module.exports={script};
