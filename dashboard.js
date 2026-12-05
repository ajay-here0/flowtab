import {$,keyOf,fmt,eff,badge,esc,send,state,day,onState,theme,NAMES} from './ui.js';
const PRESETS={relaxed:25,balanced:15,strict:10},U=u=>(u||'').split('#')[0],ago=t=>t?fmt(Date.now()-t)+' ago':'—';
let view='Overview',S={},Q={cat:'all',q:'',sort:'recent',rel:'all'};
const VIEWS=['Overview','Tabs','Websites','Analytics','Settings'];
async function draw(){S=await state();theme(S);$('nav').innerHTML='<h2 style="color:var(--pr);margin:0 8px 16px">FocusFlow</h2>'+VIEWS.map(v=>`<a class="${v==view?'on':''}" data-v=${v}>${v}</a>`).join('');const m=$('main');m.innerHTML='';await({Overview,Tabs,Websites,Analytics,Settings})[view](m)}
function enrich(tabs){const n={},now=Date.now();tabs.forEach(t=>n[U(t.url)]=(n[U(t.url)]||0)+1);
  return tabs.map(t=>{const p=S.pages?.[keyOf(t.url)],last=Math.max(p?.lastAccess||0,t.lastAccessed||0);
    return{t,p,last,use:p?.activeMs||0,lab:p?eff(p):null,dup:n[U(t.url)]>1,frequent:(p?.activeMs||0)>=3e5||(p?.visits||0)>=3,recent:now-last<18e5,unused:!t.active&&!t.pinned&&now-last>72e5}})}
const streak=()=>{let n=0,t=Date.now();if((S.daily?.[day(t)]?.focusMs||0)<9e5)t-=864e5;while((S.daily?.[day(t)]?.focusMs||0)>=9e5){n++;t-=864e5}return n};

async function Overview(m){const tabs=enrich(await chrome.tabs.query({})),now=Date.now(),d=S.daily?.[day(now)]||{},x=S.session,st=S.settings,f=d.focusMs||0;
  const D=tabs.filter(e=>e.dup),dups=D.length-new Set(D.map(e=>U(e.t.url))).size,un=tabs.filter(e=>e.unused).length,org=Math.max(0,100-8*dups-3*un);
  const H=S.history||[],n=H.filter(h=>day(h.startedAt)==day(now)).length+(x?1:0),goal=Math.min(100,Math.round(f/(st.goalMin*6e4)*100)),stk=streak();
  const best=Math.max(0,...[...H,...(x?[x]:[])].map(h=>h.focusMs));
  const B=[['First Focus',H.length+(x?1:0)>0],['Deep Work · 30 min session',best>=18e5],['3-day streak',stk>=3],['Clean Run · 20 min, no alerts',H.some(h=>h.focusMs>=12e5&&!h.alerts)]];
  const say=S.alert?'Looks like we’ve taken a little detour.':x&&S.ep?.ms>6e4?'Your research called. It misses you!':f>=18e5?'Great job! You’ve stayed focused for 30 minutes.':'Ready when you are. One task at a time.';
  m.innerHTML=`<div class=hero>${x?`<small>Current task (${x.status})</small><h2 style="margin:4px 0">${esc(x.task)}</h2><div class=row><button class=btn id=pz>${x.status=='running'?'Pause':'Resume'}</button><button class="btn g" id=ed>Edit task</button><button class="btn d" id=en>End session</button></div><p style="opacity:.85">Topic: ${esc(x.profile.topic)}. Keywords: ${esc(x.profile.keywords.join(', '))}. Related: ${esc(x.profile.related.join(', ')||'—')}</p>`:`<h2 style="margin:0 0 8px">Start a focus session</h2><textarea id=task rows=3 placeholder="Describe what you’re working on…"></textarea><p><button class="btn g" id=go>Start session</button></p>`}<div>🐇 ${say}</div></div>
  <div class=grid>${[['Focus time today',fmt(f)],['Relevant',fmt(d.relMs||0)],['Irrelevant',fmt(d.irrMs||0)],['Sessions today',n],['Rabbit-hole alerts',d.alerts||0],['Open tabs',tabs.length],['Daily goal',goal+'%'],['Focus streak',stk+(stk==1?' day':' days')],['Tab organisation',org+'/100']].map(([a,b])=>`<div class="card stat"><span class=mu>${a}</span><b>${b}</b></div>`).join('')}</div>
  <div class=card style="margin-top:14px"><div class=bar><i style="width:${goal}%;background:var(--pr)"></i></div><p class=mu>Badges</p><div class=row>${B.map(([k,y])=>`<span class="badge ${y?'relevant':''}">${y?'🏅':'🔒'} ${k}</span>`).join('')}</div></div>`;
  if($('#go'))$('#go').onclick=()=>{const t=$('#task').value.trim();if(t)send('start',{task:t})};
  if(x){$('#pz').onclick=()=>send(x.status=='running'?'pause':'resume');$('#en').onclick=()=>send('end');$('#ed').onclick=()=>{const t=prompt('Edit task',x.task);if(t?.trim())send('edit',{task:t.trim()})}}}

async function group(nameOf){const B={};for(const e of enrich(await chrome.tabs.query({pinned:false,url:['http://*/*','https://*/*']}))){const n=nameOf(e);if(n)(B[e.t.windowId+'|'+n]||=[]).push(e.t.id)}
  for(const k in B)if(B[k].length>1){const g=await chrome.tabs.group({tabIds:B[k]});await chrome.tabGroups.update(g,{title:k.split('|')[1]})}}
async function Tabs(m){const C={all:'All Tabs',frequent:'Frequently Used',recent:'Recently Used',unused:'Unused',dup:'Duplicates',saved:'Saved for Later'},opt=(L,v)=>L.map(o=>`<option ${v==o?'selected':''}>${o}</option>`).join('');
  m.innerHTML=`<h2>Tab manager</h2><div class=row>${Object.entries(C).map(([c,l])=>`<button class="btn ${Q.cat==c?'':'g'}" data-c=${c}>${l}</button>`).join('')}</div><div class=row style="margin:12px 0"><input id=q placeholder="Search title or domain" value="${esc(Q.q)}" style="width:240px"><select id=so style="width:auto">${opt(['recent','usage','title'],Q.sort)}</select><select id=rf style="width:auto">${opt(['all','relevant','possible','irrelevant','unknown'],Q.rel)}</select><button class="btn g" data-b=dom>Group by domain</button><button class="btn g" data-b=rel>Group by relevance</button><button class="btn g" data-b=dups>Close duplicates</button><button class="btn g" data-b=unused>Close unused</button></div><div class=card id=tl></div>`;await paint()}
async function paint(){const el=$('#tl');if(!el)return;
  if(Q.cat=='saved'){el.innerHTML=(S.saved||[]).map((v,i)=>`<div class=tab><div class=t><div><b>${esc(v.title)}</b></div><div class=mu>${esc(v.url)}</div></div><button class=btn data-act=restore data-i=${i}>Restore</button><button class="btn g" data-act=unsave data-i=${i}>Remove</button></div>`).join('')||'<p class=mu>Nothing saved yet. Use Save on any tab.</p>';return}
  const L=enrich(await chrome.tabs.query({})).filter(e=>(Q.cat=='all'||e[Q.cat])&&(Q.rel=='all'||e.lab==Q.rel)&&(e.t.title+' '+e.t.url).toLowerCase().includes(Q.q.toLowerCase()));
  L.sort(Q.sort=='usage'?(a,b)=>b.use-a.use:Q.sort=='title'?(a,b)=>a.t.title.localeCompare(b.t.title):(a,b)=>b.last-a.last);
  el.innerHTML=L.map(e=>{const t=e.t,host=(()=>{try{return new URL(t.url).hostname}catch{return''}})();
    return`<div class=tab><img alt="" src="${esc(t.favIconUrl||'')}"><div class=t><div><b>${esc(t.title)}</b>${t.pinned?' 📌':''}</div><div class=mu>${esc(host)} · last used ${ago(e.last)} · active ${fmt(e.use)}${e.p&&S.session?.id==e.p.sessionId?' · task: '+esc(S.session.task.slice(0,40)):''}</div></div>${badge(e.lab)}<button class="btn g" data-act=go data-id=${t.id} data-w=${t.windowId}>Switch</button><button class="btn g" data-act=save data-id=${t.id}>Save</button><button class="btn d" data-act=close data-id=${t.id} ${t.pinned?'disabled title="Pinned tabs are protected"':''}>Close</button></div>`}).join('')||'<p class=mu>No tabs match.</p>'}

function Websites(m){const H=Object.entries(S.hosts||{}).map(([h,v])=>({h,...v})),tot=H.reduce((a,v)=>a+v.ms,0),rel=H.reduce((a,v)=>a+v.relMs,0),irr=H.reduce((a,v)=>a+v.irrMs,0);
  const tb=(L,k)=>`<table>${L.slice(0,8).map(v=>`<tr><td>${esc(v.h)}<td>${fmt(v[k])}<td class=mu>${v.visits} visits</tr>`).join('')||'<tr><td class=mu>No data yet</tr>'}</table>`;
  const P=Object.values(S.pages||{}).sort((a,b)=>b.activeMs-a.activeMs).slice(0,40);
  m.innerHTML=`<h2>Website activity</h2><div class=card><b>Relevant vs irrelevant</b><div class=bar style="margin:8px 0"><i style="width:${tot?rel/tot*100:0}%;background:var(--ok)"></i><i style="width:${tot?irr/tot*100:0}%;background:var(--er)"></i></div><span class=mu>${fmt(rel)} relevant · ${fmt(irr)} irrelevant · average ${fmt(H.length?tot/H.length:0)} per website</span></div>
  <div class=grid style="grid-template-columns:1fr 1fr"><div class=card><b>Most active time</b>${tb([...H].sort((a,b)=>b.ms-a.ms),'ms')}</div><div class=card><b>Most distracting</b>${tb(H.filter(v=>v.irrMs).sort((a,b)=>b.irrMs-a.irrMs),'irrMs')}</div></div>
  <div class=card style="margin-top:14px"><b>Pages this session</b> <span class=mu>Override any classification.</span><table>${P.map(p=>`<tr><td>${esc(p.title||p.url)}<div class=mu>${esc(p.host)}</div><td>${badge(p.label,p.score)}<td>${fmt(p.activeMs)}<td><select data-ok="${esc(p.key)}">${[['','Auto'],['relevant','Relevant'],['possible','Possibly'],['irrelevant','Irrelevant']].map(([v,l])=>`<option value="${v}" ${(p.override||'')==v?'selected':''}>${l}</option>`).join('')}</select></tr>`).join('')||'<tr><td class=mu>Start a session to see pages.</tr>'}</table></div>`}

function Analytics(m){const days=[...Array(7)].map((_,i)=>{const t=Date.now()-(6-i)*864e5;return{l:new Date(t).toLocaleDateString([],{weekday:'short'}),...(S.daily?.[day(t)]||{})}});
  const mx=Math.max(30,...days.map(d=>(d.focusMs||0)/6e4)),h=v=>(v||0)/6e4/mx*160;let svg='';
  days.forEach((d,i)=>{const x=20+i*62;let y=180;for(const[k,c]of[['relMs','#32A77A'],['otherMs','#ff7a00'],['irrMs','#E66D70']]){const hh=h(d[k]);y-=hh;svg+=`<rect x=${x} y=${y} width=40 height=${hh} rx=3 fill="${c}"/>`}
    svg+=`<text x=${x+20} y=198 text-anchor=middle font-size=11 fill=currentColor>${d.l}</text><text x=${x+20} y=${y-4} text-anchor=middle font-size=10 fill=currentColor>${d.focusMs?Math.round(d.focusMs/6e4)+'m':''}</text>`});
  m.innerHTML=`<h2>Productivity analytics</h2><div class=card><b>Weekly focus</b> <span class=mu>green relevant, orange possible or unknown, coral irrelevant</span><svg viewBox="0 0 460 205" width=100%>${svg}</svg><p class=mu>Rabbit-hole alerts this week: ${days.reduce((a,d)=>a+(d.alerts||0),0)}</p></div>
  <div class=card><b>Focus history</b><table><tr><th>Task<th>Started<th>Duration<th>Relevant<th>Irrelevant<th>Alerts<th>Top sites</tr>${(S.history||[]).map(h=>`<tr><td>${esc(h.task.slice(0,60))}<td>${new Date(h.startedAt).toLocaleString()}<td>${fmt(h.focusMs)}<td>${fmt(h.relMs)}<td>${fmt(h.irrMs)}<td>${h.alerts}<td class=mu>${Object.entries(h.sites).sort((a,b)=>b[1].ms-a[1].ms).slice(0,3).map(([k])=>esc(k)).join(', ')}</tr>`).join('')||'<tr><td class=mu>No completed sessions yet.</tr>'}</table></div>`}

function Settings(m){const s=S.settings,F=(k,l,t='number')=>`<label class=row style="margin:6px 0"><span style="width:240px">${l}</span><input data-k=${k} type=${t} ${t=='checkbox'?(s[k]?'checked':''):`value="${s[k]}"`} style="width:${t=='checkbox'?'auto':'120px'}"></label>`;
  m.innerHTML=`<h2>Settings</h2><div class=card><h3>Rabbit-hole alerts</h3><div class=row>${Object.entries(PRESETS).map(([p,v])=>`<button class="btn ${s.preset==p?'':'g'}" data-p=${p}>${p} · ${v} min</button>`).join('')}</div>${F('thresholdMin','Alert after (active minutes)')}${F('cooldownMin','Notification cooldown (minutes)')}${F('notify','Chrome notifications','checkbox')}</div>
  <div class=card><h3>Relevance thresholds (score 0–100)</h3>${F('rel','Relevant at or above')}${F('pos','Possibly relevant at or above')}</div>
  <div class=card><h3>General</h3>${F('goalMin','Daily focus goal (minutes)')}${F('tracking','Monitoring enabled','checkbox')}</div>
  <div class=card><h3>Tab Organizer</h3><p class=mu>Workspaces, custom categories and duplicate-tab alerts.</p><button class="btn g" id=opt>Open Tab Organizer settings</button></div>
  <div class=card><h3>Privacy</h3><p class=mu>Everything stays in this browser (chrome.storage.local). Page text is analysed on this device and is never stored or sent anywhere; only title, URL and score are kept. FocusFlow never reads keystrokes, form data, passwords or screenshots, and never closes tabs without your click. chrome:// pages, the Web Store and other restricted pages can’t be monitored.</p><div class=row><button class="btn g" data-clear=history>Clear session history</button><button class="btn d" data-clear=data>Delete all activity data</button></div></div>`}

document.addEventListener('click',async e=>{const b=e.target.closest('[data-v],[data-c],[data-b],[data-act],[data-p],[data-clear]');if(!b||b.disabled)return;const D=b.dataset;
  if(D.v){view=D.v;return draw()}if(D.c){Q.cat=D.c;return draw()}
  if(D.p){await send('settings',{patch:{preset:D.p,thresholdMin:PRESETS[D.p]}});return draw()}
  if(D.clear){if(confirm('This cannot be undone. Continue?')){await send('clear',{what:D.clear});draw()}return}
  if(D.b){const E=enrich(await chrome.tabs.query({}));
    if(D.b=='dom')await group(e=>/^https?:/.test(e.t.url)&&new URL(e.t.url).hostname.replace(/^www\./,''));
    if(D.b=='rel')await group(e=>e.lab&&NAMES[e.lab]);
    if(D.b=='dups'||D.b=='unused'){const seen=new Set(),ids=E.filter(e=>{if(e.t.pinned)return false;if(D.b=='unused')return e.unused;const k=U(e.t.url);if(!e.dup)return false;if(!seen.has(k)){seen.add(k);return false}return true}).map(e=>e.t.id);
      if(ids.length&&confirm(`Close ${ids.length} tab(s)? Pinned tabs are never closed.`))await chrome.tabs.remove(ids);else if(!ids.length)alert('Nothing to close.')}
    return draw()}
  if(D.act){const id=+D.id;
    if(D.act=='go'){await chrome.tabs.update(id,{active:true});await chrome.windows.update(+D.w,{focused:true})}
    if(D.act=='close')await chrome.tabs.remove(id);
    if(D.act=='save'){const t=await chrome.tabs.get(id);await send('save',{item:{url:t.url,title:t.title,favicon:t.favIconUrl}})}
    if(D.act=='restore'){await chrome.tabs.create({url:S.saved[D.i].url});await send('unsave',{i:+D.i})}
    if(D.act=='unsave')await send('unsave',{i:+D.i});
    setTimeout(draw,200)}});
document.addEventListener('change',async e=>{const t=e.target,D=t.dataset;
  if(t.id=='so'){Q.sort=t.value;paint()}if(t.id=='rf'){Q.rel=t.value;paint()}
  if(D.ok!==undefined)await send('override',{key:D.ok,label:t.value||null});
  if(D.k){await send('settings',{patch:{[D.k]:t.type=='checkbox'?t.checked:t.type=='number'?+t.value:t.value}});draw()}});
document.addEventListener('input',e=>{if(e.target.id=='q'){Q.q=e.target.value;paint()}});
const soft=(()=>{let t;return()=>{clearTimeout(t);t=setTimeout(()=>{if(view=='Settings'||document.activeElement?.matches('main input,main select,main textarea'))return;draw()},1000)}})();
onState(soft);['onCreated','onRemoved','onUpdated'].forEach(k=>chrome.tabs[k].addListener(soft));draw();
document.addEventListener('click',e=>{if(e.target.id=='opt')chrome.runtime.openOptionsPage()});
