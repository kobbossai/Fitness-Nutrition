'use strict';
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.mount(root);
})(typeof window === 'object' ? window : null, () => {
  const MAX_ACCURACY = 35, GAP_MS = 30000, MAX_POINTS = 3600, MAX_HISTORY = 25;
  const RAD = Math.PI / 180, radius = 6371008.8;
  const num = (n, min, max) => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
  const shortLon = x => ((x + 540) % 360) - 180;
  const haversine = (a, b) => {
    const dlat = (b.lat - a.lat) * RAD, dlon = shortLon(b.lon - a.lon) * RAD;
    const s = Math.sin(dlat/2)**2 + Math.cos(a.lat*RAD)*Math.cos(b.lat*RAD)*Math.sin(dlon/2)**2;
    return 2 * radius * Math.asin(Math.sqrt(Math.max(0, Math.min(1, s))));
  };
  function recorder(mode, startedAt) {
    if (!['walk', 'jog'].includes(mode)) throw new Error('Invalid activity');
    let metres = 0, last = null, latest = null, points = [], segment = 0, gaps = 0;
    const pause = () => { if (last) { segment++; gaps++; } last = null; latest = null; };
    function add(pos, now) {
      const c = pos?.coords, t = pos?.timestamp;
      if (!c || !num(c.latitude,-90,90) || !num(c.longitude,-180,180) || !num(c.accuracy,0.1,MAX_ACCURACY) ||
          !num(t,Math.max(0, startedAt-2000, now-15000),now+3000)) return 'accuracy';
      if (points.length >= MAX_POINTS) return 'full';
      const p = {lat:c.latitude, lon:c.longitude, acc:c.accuracy, t, segment};
      if (latest!==null && t<=latest) return 'stale';
      if (latest!==null && t-latest>GAP_MS) { pause(); p.segment=segment; }
      latest=t;
      if (last) {
        const d = haversine(last, p);
        if (d < Math.max(4, Math.min(15, (last.acc+p.acc)*0.45))) return 'still';
        if (d/(t-last.t)*1000 > (mode === 'walk' ? 5.5 : 12)) return 'jump';
        metres += d;
      }
      points.push({lat:p.lat,lon:p.lon,segment:p.segment});
      last = p;
      return 'accepted';
    }
    return {add,pause,snapshot:()=>({mode,startedAt,metres,gaps,points:[...points]})};
  }
  function routePaths(points) {
    if (!points.length) return [];
    const lat0 = points[0].lat, lon0 = points[0].lon, l = Math.max(.001,Math.cos(lat0*RAD));
    const xy = points.map(p => [shortLon(p.lon-lon0)*l,p.lat-lat0,p.segment]);
    const xs=xy.map(p=>p[0]), ys=xy.map(p=>p[1]);
    const xmin=Math.min(...xs), ymin=Math.min(...ys), xmax=Math.max(...xs), ymax=Math.max(...ys);
    const scale = Math.min(284/Math.max(xmax-xmin,1e-8),144/Math.max(ymax-ymin,1e-8));
    const xmid=(xmin+xmax)/2,ymid=(ymin+ymax)/2;
    const by=new Map;
    for(const [x,y,s] of xy) {
      if(!by.has(s))by.set(s,[]);
      by.get(s).push([+(160+(x-xmid)*scale).toFixed(2),+(90-(y-ymid)*scale).toFixed(2)]);
    }
    return [...by.values()];
  }
  function historyItem(x) {
    if(!x || !['walk','jog'].includes(x.mode) || typeof x.id!=='string' || !/^[a-z0-9-]{1,80}$/.test(x.id) ||
        !num(x.startedAt,0,9e15) || !num(x.seconds,0,86400) || !num(x.metres,0,1100000) ||
        !num(x.gaps,0,MAX_POINTS) || !Array.isArray(x.points) || x.points.length>MAX_POINTS) return false;
    return x.points.length>0 && x.points.every(p=>p&&num(p.lat,-90,90)&&num(p.lon,-180,180)&&num(p.segment,0,MAX_POINTS));
  }
  function readHistory(storage) {
    try {const raw=JSON.parse(storage.getItem('kb-private-activity-v1')||'[]');return Array.isArray(raw)?raw.slice(0,MAX_HISTORY).filter(historyItem):[];} catch {return [];}
  }
  function saveHistory(storage,list) {storage.setItem('kb-private-activity-v1',JSON.stringify(list.slice(0,MAX_HISTORY)));}
  function mount(win) {
    const doc=win.document, host=doc.getElementById('gpsActivity'), app=doc.getElementById('app');
    if(!host||!app)return;
    const el=id=>doc.getElementById(id);
    const unit=el('gpsUnit'), map=el('gpsRoute'), status=el('gpsStatus');
    let run=null, phase='idle', watch=null, generation=0, before=0, since=0, timer=null, selected=null;
    const visible=()=>!doc.hidden&&!app.classList.contains('hidden')&&host.classList.contains('active');
    const msg=(s)=>{if(status.textContent!==s)status.textContent=s;};
    const stopWatch=()=>{generation++; if(watch!==null)win.navigator.geolocation?.clearWatch(watch);watch=null;};
    const seconds=()=>Math.round(Math.min(86400000,before+(phase==='active'?Math.max(0,win.performance.now()-since):0))/1000);
    const ticker=(active)=>{if(active&&timer===null)timer=win.setInterval(render,1000);else if(!active&&timer!==null){win.clearInterval(timer);timer=null;}};
    const fmt=t=>[Math.floor(t/3600),Math.floor(t/60)%60,t%60].slice(t>=3600?0:1).map(x=>String(x).padStart(2,'0')).join(':');
    function draw(points){
      const ns='http://www.w3.org/2000/svg';
      const paths=routePaths(points);map.replaceChildren();
      el('gpsRouteEmpty').hidden=paths.length>0;
      map.toggleAttribute('hidden',paths.length===0);
      for (const path of paths) {
        if(path.length>1){
          const line=doc.createElementNS(ns,'polyline');
          line.setAttribute('points',path.map(x=>x.join(',')).join(' '));line.setAttribute('class','gps-line');map.append(line);
        }
        const dot=doc.createElementNS(ns,'circle'), tip=path.at(-1);
        dot.setAttribute('cx',tip[0]);dot.setAttribute('cy',tip[1]);dot.setAttribute('r','3');dot.setAttribute('class','gps-dot');map.append(dot);
      }
    }
    function render(){
      const s=run?.snapshot()||selected;
      const t=run?seconds():s?.seconds||0;
      const factor=unit.value==='mi'?1609.344:1000, d=(s?.metres||0)/factor;
      el('gpsElapsed').textContent=fmt(t);
      el('gpsDistance').textContent=d.toFixed(2)+' '+unit.value;
      el('gpsAverage').textContent=t>0&&d>0?(d/(t/3600)).toFixed(1)+(unit.value==='mi'?' mph':' km/h'):'—';
      el('gpsPace').textContent=d>=.01&&t>0?fmt(Math.round(t/d))+' /'+unit.value:'—';
      el('gpsGaps').textContent=s?.gaps?'GPS gaps are shown as breaks in the route.':'';
      el('gpsStart').hidden=phase!=='idle';
      el('gpsPause').hidden=phase!=='active';
      el('gpsResume').hidden=phase!=='paused';
      el('gpsStop').hidden=!['active','paused'].includes(phase);
      el('gpsReview').hidden=phase!=='review';
      el('gpsDiscard').hidden=phase==='idle';
      el('gpsSave').disabled=!s?.points?.length;
      el('gpsMode').disabled=phase!=='idle';
      if(t>=86400&&phase==='active')review('Time limit reached. Save or discard this activity.');
    }
    function pause(reason) {
      if(phase!=='active')return;
      before+=Math.max(0,win.performance.now()-since);
      phase='paused';stopWatch();ticker(false);run.pause();msg(reason);render();
    }
    function review(reason) {
      if(phase==='active')before+=Math.max(0,win.performance.now()-since);
      stopWatch();phase='review';ticker(false);msg(reason||'Activity stopped. Save it on this device or discard it.');render();
    }
    function discard(){
      stopWatch();ticker(false);run=null;selected=null;phase='idle';before=0;draw([]);msg('Activity discarded. No route was saved.');render();
    }
    function start(resume){
      if(!visible()||(!resume&&phase!=='idle')||(resume&&phase!=='paused'))return;
      const geo=win.navigator.geolocation;
      if(!win.isSecureContext||!geo){msg('GPS needs a secure connection and location support on this device.');return;}
      if(!resume){run=recorder(el('gpsMode').value,Date.now());before=0;selected=null;draw([]);}
      const current=++generation;phase='active';since=win.performance.now();
      msg('Waiting for a GPS fix. Keep the app open and screen awake.');ticker(true);render();
      try {
        watch=geo.watchPosition(pos=>{
          if(current!==generation||phase!=='active')return;
          if(!visible()){pause('Tracking paused when the app or screen went out of view. Resume to add a new route segment.');return;}
          const result=run.add(pos,Date.now());
          if(result==='accepted'){const data=run.snapshot();draw(data.points);render();msg('Tracking. Keep the app open and screen awake.');}
          if(result==='accuracy')msg('Waiting for better GPS accuracy. Poor fixes are not counted.');
          if(result==='full')review('Route limit reached. Save or discard this activity.');
        },err=>{
          if(current!==generation||phase!=='active')return;
          if(err?.code===1){pause('Location permission denied. Allow location in browser settings, then Resume or Discard.');return;}
          msg('GPS is temporarily unavailable. Waiting for the next fix.');
        },{enableHighAccuracy:true,maximumAge:0,timeout:18000});
      } catch {pause('GPS could not start. Check location settings, then Resume or Discard.');}
    }
    function history(){
      const list=el('gpsHistory');list.replaceChildren();
      let h=[];try{h=readHistory(win.localStorage);}catch{}el('gpsHistoryEmpty').hidden=h.length>0;
      for(const x of h){
        const row=doc.createElement('li'),label=doc.createElement('span'),open=doc.createElement('button'),del=doc.createElement('button');
        const factor=unit.value==='mi'?1609.344:1000;
        label.textContent=(x.mode==='walk'?'Walk':'Jog')+' · '+new Date(x.startedAt).toLocaleDateString()+' · '+(x.metres/factor).toFixed(2)+' '+unit.value;
        open.type=del.type='button';open.className='btn alt';del.className='btn alt';open.textContent='View';del.textContent='Delete';open.disabled=phase!=='idle';
        open.onclick=()=>{if(phase==='idle'){selected=x;draw(x.points);render();msg('Viewing a saved route from this device.');}};
        del.onclick=()=>{if(!win.confirm('Delete this saved route from this device?'))return;try{saveHistory(win.localStorage,readHistory(win.localStorage).filter(y=>y.id!==x.id));if(selected?.id===x.id){selected=null;draw([]);render();}history();}catch{msg('Could not remove this route.');}};
        row.append(label,open,del);list.append(row);
      }
    }
    el('gpsStart').onclick=()=>{start(false);history();};
    el('gpsResume').onclick=()=>start(true);
    el('gpsPause').onclick=()=>pause('Paused. Resume to continue with a new route segment.');
    el('gpsStop').onclick=()=>review();
    el('gpsDiscard').onclick=()=>{discard();history();};
    el('gpsSave').onclick=()=>{
      if(phase!=='review'||!run)return;
      const x={...run.snapshot(),seconds:seconds(),id:typeof win.crypto?.randomUUID==='function'?win.crypto.randomUUID():'route-'+Date.now()+'-'+Math.random().toString(36).slice(2)};
      if(!historyItem(x))return;
      try{saveHistory(win.localStorage,[x,...readHistory(win.localStorage)]);}catch{msg('Could not save on this device. The route is still open so you can retry.');return;}
      run=null;phase='idle';selected=x;msg('Activity saved on this device only.');history();render();
    };
    el('gpsOpen').onclick=()=>{if(typeof win.tab==='function')win.tab('gpsActivity');history();render();};
    el('gpsBack').onclick=()=>{if(typeof win.tab==='function')win.tab('today');};
    unit.onchange=()=>{render();history();};
    new win.MutationObserver(()=>{
      if(app.classList.contains('hidden')&&run){discard();return;}
      if(!visible())pause('Tracking paused outside the activity screen. Resume to add a new route segment.');
    }).observe(app,{attributes:true,subtree:true,attributeFilter:['class']});
    doc.addEventListener('visibilitychange',()=>{if(doc.hidden)pause('Tracking paused while the screen was hidden. Resume to add a new route segment.');});
    win.addEventListener('pagehide',()=>pause('Tracking paused when the page closed. Unsaved routes are not recovered after reloading.'));
    render();history();
  }
  return {haversine,recorder,routePaths,historyItem,readHistory,saveHistory,mount};
});
