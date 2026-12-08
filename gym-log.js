'use strict';
(() => {
  const panel=document.getElementById('gymLog');
  if(!panel)return;
  const q=id=>panel.querySelector('#'+id);
  const el=(tag,value)=>{const x=document.createElement(tag);if(value!=null)x.textContent=value;return x;};
  const key='hn-gym-log-v1';
  const defaults=()=>({draft:[],history:[]});
  let data, badStorage=false;
  try{
    const raw=localStorage.getItem(key);
    data=raw?JSON.parse(raw):defaults();
    if(!Array.isArray(data?.draft)||!Array.isArray(data?.history))throw Error();
  }catch{data=defaults();badStorage=true;}
  const feedback=(s)=>{q('gymStatus').textContent=s;};
  const commit=(next)=>{
    if(badStorage){feedback('Gym history is unavailable. No existing data was changed.');return false;}
    try{localStorage.setItem(key,JSON.stringify(next));data=next;return true;}
    catch{feedback('Could not save on this device. Your last saved workout was not changed.');return false;}
  };
  const short=(entry)=>entry.reps+' reps'+(entry.load===null?' · bodyweight':' · '+entry.load+' '+entry.unit)+(entry.kind==='warmup'?' · warm-up':'');
  const normalized=s=>String(s||'').trim().toLowerCase();
  function renderLast(){
    const name=normalized(q('gymExercise').value);
    const previous=name&&[...data.history].reverse().find(w=>w.sets.some(x=>normalized(x.exercise)===name));
    q('gymLast').textContent=previous?'Last time: '+previous.sets.filter(x=>normalized(x.exercise)===name).map(short).join(' / '):'';
  }
  function render(){
    const list=q('gymCurrent');
    list.replaceChildren();
    data.draft.forEach((entry,i)=>{
      const row=el('li'),label=el('span',entry.exercise+' · '+short(entry)),remove=el('button','Undo');
      remove.type='button';remove.className='btn alt';remove.setAttribute('aria-label','Undo set '+(i+1)+' for '+entry.exercise);
      remove.addEventListener('click',()=>{
        if(commit({...data,draft:data.draft.filter((_,n)=>n!==i)})){render();feedback('Set removed.');}
      });
      row.append(label,remove);list.append(row);
    });
    q('gymSave').disabled=!data.draft.length||badStorage;
    const past=q('gymHistory');
    past.replaceChildren();
    if(!data.history.length)past.append(el('p','No saved workouts yet.'));
    [...data.history].reverse().forEach(workout=>{
      const details=el('details'),summary=el('summary',new Date(workout.at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})+' · '+workout.sets.length+' sets');
      const sets=el('ul');
      workout.sets.forEach(entry=>sets.append(el('li',entry.exercise+' · '+short(entry))));
      details.append(summary,sets);past.append(details);
    });
    const names=new Set([...data.draft,...data.history.flatMap(w=>w.sets)].map(entry=>entry.exercise));
    q('gymExercises').replaceChildren(...Array.from(names,n=>{const o=el('option');o.value=n;return o;}));
    renderLast();
  }
  q('gymExercise').addEventListener('input',renderLast);
  q('gymForm').addEventListener('submit',event=>{
    event.preventDefault();
    const exercise=q('gymExercise').value.trim(), reps=q('gymReps').valueAsNumber;
    const raw=q('gymWeight').value,load=raw===''?null:q('gymWeight').valueAsNumber;
    if(!exercise||!Number.isInteger(reps)||reps<1||reps>999||load!==null&&(!Number.isFinite(load)||load<0||load>2000)){
      feedback('Enter an exercise, reps, and an optional weight.');return;
    }
    if(data.draft.length>=150){feedback('Save this workout before logging more sets.');return;}
    if(commit({...data,draft:[...data.draft,{exercise,reps,load,unit:q('gymUnit').value,kind:q('gymKind').value}]})){render();feedback('Set logged.');}
  });
  q('gymSave').addEventListener('click',()=>{
    if(!data.draft.length)return;
    if(commit({draft:[],history:[...data.history,{at:Date.now(),sets:data.draft}]})){render();feedback('Workout saved on this device.');}
  });
  if(badStorage){q('gymAdd').disabled=true;feedback('Gym history is unavailable. No existing data was changed.');}
  render();
})();
