const {test}=require('node:test');
const a=require('node:assert/strict');
const {recorder,haversine,routePaths,historyItem,readHistory,saveHistory}=require('../gps-activity');
const f=(lat,lon,accuracy,timestamp)=>({coords:{latitude:lat,longitude:lon,accuracy},timestamp});
test('movement, reject noisy fixes, and never join gaps',()=>{
 const rec=recorder('walk',100000);
 a.equal(rec.add(f(51,0,4,100000),100000),'accepted');
 a.equal(rec.add(f(50,1,90,100500),100500),'accuracy');
 a.equal(rec.add(f(51.00001,.00001,8,101000),101000),'still');
 a.equal(rec.add(f(51.00015,0,4,105000),105000),'accepted');
 const d=rec.snapshot().metres;a.ok(d>16&&d<17);
 a.equal(rec.add(f(51.004,0,4,108000),108000),'jump');
 a.equal(rec.add(f(51,0,4,103000),109000),'stale');
 a.equal(rec.add(f(51.003,0,4,150000),150000),'accepted');
 a.equal(rec.snapshot().metres,d);
 rec.pause();
 a.equal(rec.add(f(51.006,0,4,152000),152000),'accepted');
 a.equal(rec.snapshot().metres,d);
 a.deepEqual(routePaths(rec.snapshot().points).map(s=>s.length),[2,1,1]);
});
test('history is private, bounded, and rejects invalid stored data',()=>{
 let val;const storage={setItem(k,v){a.equal(k,'kb-private-activity-v1');val=v},getItem(){return val}};
 const item={id:'test',mode:'jog',startedAt:123,seconds:15,metres:120,gaps:0,points:[{lat:0,lon:0,segment:0}]};
 a.ok(historyItem(item));a.ok(!historyItem({...item,points:[{lat:'<script>'}]}));
 saveHistory(storage,Array(33).fill(item));a.equal(readHistory(storage).length,25);
 a.ok(haversine({lat:0,lon:179.999},{lat:0,lon:-179.999})<250);
});
test('header allows only same-origin geolocation without changing camera/mic',()=>{
 const {transformPolicy,transformSW}=require('../gps-front');
 a.equal(transformPolicy('camera=(self), microphone=(), geolocation=()'),'camera=(self), microphone=(), geolocation=(self)');
 a.match(transformSW("const C='hn-shell-v1.5.12',S=['/','/app.js','/score.js'];"),/hn-shell-v1.5.13.*\/gps-activity.js/);
});
