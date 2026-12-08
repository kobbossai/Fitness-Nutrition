const gymStorageScript=()=>require('node:fs').readFileSync(require('node:path').join(__dirname,'gym-log.js'),'utf8');
const gymContent = "<details id=\"gymLog\" class=\"card gym-log\"><summary>Gym workouts</summary>\n<p class=\"note\">Log each set, then save the workout. Your gym log stays on this device.</p>\n<form id=\"gymForm\"><div class=\"grid\">\n<div class=\"field\"><label for=\"gymExercise\">Exercise</label><input id=\"gymExercise\" maxlength=\"80\" list=\"gymExercises\" required placeholder=\"e.g. Leg press\"><datalist id=\"gymExercises\"></datalist></div>\n<div class=\"field\"><label for=\"gymKind\">Set type</label><select id=\"gymKind\"><option value=\"work\">Working set</option><option value=\"warmup\">Warm-up</option></select></div>\n<div class=\"field\"><label for=\"gymReps\">Reps</label><input id=\"gymReps\" type=\"number\" inputmode=\"numeric\" min=\"1\" max=\"999\" required></div>\n<div class=\"field\"><label for=\"gymWeight\">Weight (optional)</label><input id=\"gymWeight\" type=\"number\" inputmode=\"decimal\" min=\"0\" max=\"2000\" step=\"any\"></div>\n<div class=\"field\"><label for=\"gymUnit\">Weight unit</label><select id=\"gymUnit\"><option value=\"kg\">kg</option><option value=\"lb\">lb</option></select></div>\n</div><p id=\"gymLast\" class=\"note\"></p><button id=\"gymAdd\" type=\"submit\" class=\"btn\">Log set</button></form>\n<h3>Current workout</h3><ul id=\"gymCurrent\"></ul><button id=\"gymSave\" class=\"btn alt\" type=\"button\" disabled>Save workout</button>\n<p id=\"gymStatus\" class=\"note\" role=\"status\"></p><h3>Workout history</h3><div id=\"gymHistory\"></div></details>";
const gymStyle = "<style>.gym-log{margin-bottom:12px}.gym-log>summary{cursor:pointer;font-weight:700;padding:5px 0}.gym-log .grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.gym-log input,.gym-log select{min-width:0;width:100%}#gymCurrent{padding:0;list-style:none}#gymCurrent li{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}#gymHistory summary{cursor:pointer;padding:8px 0}</style>";
'use strict';
const previous = require('./compactdate157');
const fs = require('node:fs');
const pathModule = require('node:path');
const script = () => fs.readFileSync(pathModule.join(__dirname, 'gps-activity.js'),'utf8');
const ASSET='/gps-activity.js';
const VERSION='1.5.13';
const dashboard = '<div class="card gps-launch"><button id="gpsOpen" type="button" class="btn alt">Track a walk or jog</button></div>';
const panel = '<section id="gpsActivity" class="screen" aria-labelledby="gpsTitle"><div class="card">\
<button id="gpsBack" class="btn alt" type="button">Back to dashboard</button><h2 id="gpsTitle">Outdoor activity</h2>\
<p class="note">Keep this screen open and awake while recording. GPS pauses when the app is hidden. Saved routes stay on this device only.</p>\
<div class="grid"><div class="field"><label for="gpsMode">Activity</label><select id="gpsMode"><option value="walk">Walk</option><option value="jog">Jog</option></select></div>\
<div class="field"><label for="gpsUnit">Units</label><select id="gpsUnit"><option value="mi">Miles</option><option value="km">Kilometres</option></select></div></div>\
<div class="grid gps-metrics"><div><span>Time</span><strong id="gpsElapsed">00:00</strong></div><div><span>Distance</span><strong id="gpsDistance">0.00 mi</strong></div>\
<div><span>Average speed</span><strong id="gpsAverage">—</strong></div><div><span>Average pace</span><strong id="gpsPace">—</strong></div></div>\
<div class="gps-controls"><button id="gpsStart" type="button" class="btn">Start GPS</button><button id="gpsPause" type="button" class="btn alt" hidden>Pause</button>\
<button id="gpsResume" type="button" class="btn" hidden>Resume GPS</button><button id="gpsStop" type="button" class="btn" hidden>Stop</button>\
<button id="gpsDiscard" type="button" class="btn alt" hidden>Discard</button></div>\
<div id="gpsReview" hidden><button id="gpsSave" type="button" class="btn">Save activity on this device</button></div>\
<p id="gpsStatus" role="status" class="note">GPS is off. Start when you’re ready.</p></div>\
<div class="card"><h3>Route preview</h3><p class="note">Route shown without a street map. No location is sent to a map service.</p><p id="gpsRouteEmpty" class="note">Your route appears after a GPS fix.</p>\
<svg id="gpsRoute" viewBox="0 0 320 180" role="img" aria-label="Recorded GPS route" hidden></svg><p id="gpsGaps" class="note"></p></div>\
<div class="card"><h3>Saved on this device</h3><p id="gpsHistoryEmpty" class="note">No saved outdoor activities yet.</p><ul id="gpsHistory"></ul></div></section>';
const css='<style>#gpsActivity [hidden]{display:none!important}#gpsActivity h2{margin-top:14px}.gps-launch .btn{width:100%}.gps-controls{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.gps-metrics>div{display:grid;padding:10px;border:1px solid var(--line);border-radius:12px}.gps-metrics span{font-size:12px;color:var(--muted)}.gps-metrics strong{font-variant-numeric:tabular-nums}.gps-line{fill:none;stroke:#7dd3fc;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}.gps-dot{fill:#fbbf24}#gpsRoute{width:100%;max-width:100%;background:#111827;border-radius:12px}#gpsHistory{margin:0;padding:0;list-style:none}#gpsHistory li{display:flex;align-items:center;gap:7px;flex-wrap:wrap;padding:9px 0;border-top:1px solid var(--line)}#gpsHistory li span{flex:1;min-width:112px;font-size:13px}</style>';
function transformHtml(body){
  const start=/<section\b[^>]*\bid="today"[^>]*>/;
  if(!start.test(body)||!body.includes('</main>')||!body.includes('</body>'))return body;
  return body.replace('</head>',css+gymStyle+'</head>').replace(start,m=>m+dashboard)
    .replace('</main>',panel.replace('<div class="card"><h3>Route preview</h3>',gymContent+'<div class="card"><h3>Route preview</h3>')+'</main>').replace('</body>','<script src="'+ASSET+'" defer></script></body>');
}
function transformPolicy(old){
  const parts=String(old||'camera=(self), microphone=()').split(',').map(x=>x.trim()).filter(x=>x&&!/^geolocation=/.test(x));
  return [...parts,'geolocation=(self)'].join(', ');
}
function transformSW(body){
  return body.replace(/hn-shell-v1\.5\.12/g,'hn-shell-v'+VERSION)
    .replace(/S=\['\/','\/app\.js',/,"S=['/','/app.js','/gps-activity.js',");
}
async function send(base,req,res,path){
  if(path===ASSET) {
    res.statusCode=200;res.setHeader('content-type','application/javascript; charset=utf-8');
    res.setHeader('x-content-type-options','nosniff');res.setHeader('cache-control','no-cache');
    return res.end(script());
  }
  if(path!=='/'&&path!=='/sw.js'&&path!=='/app.js')return previous.send(base,req,res,path);
  const headers={},chunks=[];
  const fake={statusCode:200,setHeader(k,v){headers[k.toLowerCase()]=v;},getHeader(k){return headers[k.toLowerCase()];},
    write(x){if(x)chunks.push(Buffer.from(x));},end(x){if(x)chunks.push(Buffer.from(x));}};
  await previous.send(base,req,fake,path);
  const original=Buffer.concat(chunks).toString('utf8');
  const body=fake.statusCode!==200?original:path==='/'?transformHtml(original):path==='/sw.js'?transformSW(original):original.replace(/1\.5\.12/g,VERSION)+(path==='/app.js'?'\n'+gymStorageScript():'');
  if(path==='/'&&body!==original)headers['permissions-policy']=transformPolicy(headers['permissions-policy']);
  res.statusCode=fake.statusCode;
  for(const [k,v] of Object.entries(headers))if(k!=='content-length'&&k!=='content-encoding')res.setHeader(k,v);
  res.end(body);
}
module.exports={send,ASSET,VERSION,transformHtml,transformPolicy,transformSW};
