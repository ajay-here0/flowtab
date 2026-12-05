import {buildProfile,score,labelOf} from './relevance.js';
import {keyOf,eff,day} from './ui.js';
import './organizer.js'; // duplicate-tab alerts + workspaces (from Tab Organizer)
const DEF={preset:'balanced',thresholdMin:15,cooldownMin:10,rel:70,pos:40,theme:'light',tracking:true,notify:true,goalMin:120};
const LINES=['Your research called. It misses you!','Looks like we’ve taken a little detour.','Your rabbit hole is getting deeper!','One more video? Are we still working on that assignment?'];
let q=Promise.resolve();
async function load(){const{ff}=await chrome.storage.local.get('ff');const s={session:null,cur:null,ep:null,pages:{},hosts:{},history:[],saved:[],daily:{},alert:null,...ff};s.settings={...DEF,...s.settings};return s}
// All state changes are serialised and persisted immediately, so service-worker suspension loses nothing.
const mutate=fn=>q=q.then(async()=>{const s=await load();const r=await fn(s);await chrome.storage.local.set({ff:s});return r}).catch(e=>console.error(e));
const rec=(s,t)=>s.daily[day(t)]||={focusMs:0,relMs:0,irrMs:0,otherMs:0,alerts:0};
function setEp(s,p){if(eff(p)==='irrelevant'){if(s.ep?.key!==p.host)s.ep={key:p.host,ms:0,notified:false}}else s.ep=null}

// Adds elapsed time (timestamp based) to the tracked page. Capped so sleep/suspend gaps are never counted.
function flush(s,now){const c=s.cur;if(!c)return;const dt=Math.min(now-c.since,12e4);c.since=now;const S=s.session,p=s.pages[c.key];
  if(dt<=0||S?.status!=='running'||!p||now<(s.breakUntil||0))return;
  const l=eff(p),d=rec(s,now),h=s.hosts[p.host]||={ms:0,irrMs:0,relMs:0,visits:0},w=S.sites[p.host]||={ms:0,irr:0};
  p.activeMs+=dt;p.lastAccess=now;S.focusMs+=dt;d.focusMs+=dt;h.ms+=dt;w.ms+=dt;
  if(l==='relevant'){S.relMs+=dt;d.relMs+=dt;h.relMs+=dt}
  else if(l==='irrelevant'){S.irrMs+=dt;d.irrMs+=dt;h.irrMs+=dt;w.irr+=dt;if(s.ep?.key===p.host){s.ep.ms+=dt;check(s,p,now)}}
  else d.otherMs+=dt;}

function check(s,p,now){const e=s.ep,st=s.settings;
  if(e.notified||e.ms<st.thresholdMin*6e4||now<(s.snoozeUntil||0)||now<(s.lastAlertAt||0)+st.cooldownMin*6e4||s.session.allow.includes(p.host))return;
  e.notified=true;s.lastAlertAt=now;s.session.alerts++;rec(s,now).alerts++;
  const a=s.alert={host:p.host,mins:Math.round(e.ms/6e4),task:s.session.task,at:now};
  if(st.notify)chrome.notifications.create('ff-alert',{type:'basic',iconUrl:'icons/icon128.png',title:'UH-OH! RABBIT HOLE DETECTED!',message:`You've spent ${a.mins} minutes on ${a.host}.\nTask: ${a.task.slice(0,90)}\nWant to get back on track?`,buttons:[{title:'Back to my task'},{title:'Snooze alert'}],requireInteraction:true});
  if(s.cur)chrome.scripting.executeScript({target:{tabId:s.cur.tabId},func:overlayFn,args:[a,LINES[Math.floor(Math.random()*LINES.length)]]}).catch(()=>{});}

function overlayFn(a,line){document.getElementById('ff-overlay')?.remove();const h=document.createElement('div');h.id='ff-overlay';const r=h.attachShadow({mode:'closed'});
  r.innerHTML=`<style>.c{position:fixed;top:20px;right:20px;z-index:2147483647;width:340px;font:14px system-ui,sans-serif;background:#17182B;color:#fff;border-radius:18px;padding:18px;box-shadow:0 12px 40px #0008;border:2px solid #E66D70}h3{margin:0 0 6px;color:#E66D70}p{margin:6px 0}button{display:block;width:100%;margin-top:6px;padding:9px;border:0;border-radius:10px;background:#7865D8;color:#fff;font:inherit;cursor:pointer}button.g{background:#ECE9FF;color:#4a3fa0}</style><div class=c><h3>UH-OH! RABBIT HOLE DETECTED!</h3><p id=a></p><p id=t></p><p id=l></p><button data-a=back>Back to my task</button><button class=g data-a=intentional>This is intentional – continue</button><button class=g data-a=break>Take a 5-minute break</button><button class=g data-a=snooze>Snooze alert</button></div>`;
  r.getElementById('a').textContent=`You've spent ${a.mins} minutes on ${a.host}.`;r.getElementById('t').textContent='Your current task: '+a.task;r.getElementById('l').textContent=line;
  r.querySelectorAll('button').forEach(b=>b.onclick=()=>{chrome.runtime.sendMessage({type:'alertAct',act:b.dataset.a});h.remove()});document.documentElement.appendChild(h);}

async function sync(force){
  const r=await mutate(async s=>{const now=Date.now();flush(s,now);let tab=null;s.restricted=false;
    if(s.session?.status==='running'&&s.settings.tracking){const w=await chrome.windows.getLastFocused().catch(()=>null);if(w?.focused)[tab]=await chrome.tabs.query({active:true,windowId:w.id})}
    if(!tab||!/^https?:/.test(tab.url||'')){s.cur=null;s.restricted=!!tab;return}
    const key=keyOf(tab.url);let p=s.pages[key];
    if(!p){const host=new URL(tab.url).hostname.replace(/^www\./,'');p=s.pages[key]={key,url:tab.url,host,title:tab.title,favicon:tab.favIconUrl,visits:0,activeMs:0,lastAccess:now,created:now,label:'unknown',score:null,override:null,analyzedAt:0,sessionId:s.session.id}}
    if(s.cur?.key!==key){p.visits++;(s.hosts[p.host]||={ms:0,irrMs:0,relMs:0,visits:0}).visits++}
    s.cur={tabId:tab.id,key,since:now};p.title=tab.title||p.title;p.favicon=tab.favIconUrl||p.favicon;p.lastAccess=now;setEp(s,p);
    return{id:tab.id,go:!p.analyzedAt||(tab.status==='complete'&&p.analyzedTitle!==tab.title)}});
  if(r&&(r.go||force))setTimeout(()=>analyze(r.id),force?300:1000);
}
async function analyze(tabId){let c=null;
  try{const[r]=await chrome.scripting.executeScript({target:{tabId},files:['extract.js']});c=r?.result}catch{}
  await mutate(async s=>{flush(s,Date.now());const tab=await chrome.tabs.get(tabId).catch(()=>null);if(!tab||!s.session)return;const p=s.pages[keyOf(tab.url)];if(!p)return;
    p.analyzedAt=Date.now();p.analyzedTitle=tab.title;p.title=tab.title||p.title;
    if(c){p.score=score(s.session.profile,{...c,title:c.title||tab.title,url:tab.url});p.label=labelOf(p.score,s.settings)}else{p.score=null;p.label='unknown'}
    if(s.cur?.key===p.key)setEp(s,p)});}

function endSession(s){const x=s.session;if(!x)return;x.status='ended';x.endedAt=Date.now();s.history=[x,...s.history].slice(0,100);s.session=null}
async function handle(m){const now=Date.now();
  switch(m.type){
    case 'start':await mutate(s=>{flush(s,now);endSession(s);Object.assign(s,{pages:{},cur:null,ep:null,alert:null,breakUntil:0,snoozeUntil:0});s.session={id:now,task:m.task,profile:buildProfile(m.task),status:'running',startedAt:now,focusMs:0,relMs:0,irrMs:0,alerts:0,sites:{},allow:[]}});break;
    case 'pause':await mutate(s=>{flush(s,now);if(s.session)s.session.status='paused';s.cur=null;s.ep=null});break;
    case 'resume':await mutate(s=>{if(s.session)s.session.status='running'});break;
    case 'end':await mutate(s=>{flush(s,now);endSession(s);s.cur=null;s.ep=null;s.alert=null});break;
    case 'edit':await mutate(s=>{if(!s.session)return;s.session.task=m.task;s.session.profile=buildProfile(m.task);Object.values(s.pages).forEach(p=>p.analyzedAt=0)});break;
    case 'override':await mutate(s=>{flush(s,now);const p=s.pages[m.key];if(!p)return;p.override=m.label;if(s.cur?.key===m.key)setEp(s,p)});break;
    case 'settings':await mutate(s=>{Object.assign(s.settings,m.patch);if('thresholdMin' in m.patch&&!('preset' in m.patch))s.settings.preset='custom';Object.values(s.pages).forEach(p=>{if(p.score!=null)p.label=labelOf(p.score,s.settings)})});break;
    case 'save':await mutate(s=>{s.saved.unshift({...m.item,savedAt:now})});break;
    case 'unsave':await mutate(s=>{s.saved.splice(m.i,1)});break;
    case 'clear':await mutate(s=>{s.history=[];if(m.what==='data'){Object.assign(s,{pages:{},hosts:{},daily:{},ep:null,alert:null})}});break;
    case 'alertAct':await mutate(async s=>{flush(s,now);const a=s.alert,x=s.session;
      if(m.act==='back'){const T=await chrome.tabs.query({}),L=T.filter(t=>s.pages[keyOf(t.url)]&&eff(s.pages[keyOf(t.url)])==='relevant').sort((a,b)=>s.pages[keyOf(b.url)].lastAccess-s.pages[keyOf(a.url)].lastAccess)[0];
        if(L){await chrome.tabs.update(L.id,{active:true});await chrome.windows.update(L.windowId,{focused:true})}}
      if(m.act==='intentional'&&a&&x)x.allow.push(a.host);
      if(m.act==='break'){s.breakUntil=now+3e5;s.ep=null}
      if(m.act==='snooze'){s.snoozeUntil=now+6e5;if(s.ep)s.ep.notified=false}
      s.alert=null;chrome.notifications.clear('ff-alert')});break;
  }
  await sync(['start','resume','edit'].includes(m.type));
}
const KNOWN=new Set(['start','pause','resume','end','edit','override','settings','save','unsave','clear','alertAct']);
chrome.runtime.onMessage.addListener((m,_,send)=>{if(!KNOWN.has(m.type))return;handle(m).then(()=>send(true));return true});
chrome.notifications.onButtonClicked.addListener((_,i)=>handle({type:'alertAct',act:i===0?'back':'snooze'}));
chrome.notifications.onClicked.addListener(()=>handle({type:'alertAct',act:'back'}));
chrome.tabs.onActivated.addListener(()=>sync());
chrome.tabs.onRemoved.addListener(()=>sync());
chrome.tabs.onUpdated.addListener((_,ch,tab)=>{if(tab.active&&(ch.url||ch.title||ch.status==='complete'))sync()});
chrome.windows.onFocusChanged.addListener(()=>sync());
chrome.webNavigation.onHistoryStateUpdated.addListener(d=>{if(d.frameId===0)sync(true)});
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='tick')sync()});
chrome.alarms.get('tick',a=>{if(!a)chrome.alarms.create('tick',{periodInMinutes:.5})});
chrome.runtime.onStartup.addListener(()=>mutate(s=>{s.cur=null}).then(()=>sync()));
