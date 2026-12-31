/* HUBCORE v1 — shared by all five apps (same origin). Voice layer, dictionary audio cache, backup/restore, self-test, PDF studio launcher. */
(function(){
if(window.__HUBCORE)return;
var VER='1.6',LS=null;try{LS=window.localStorage}catch(e){}
function lg(k){try{return LS.getItem(k)}catch(e){return null}}
function ls(k,v){try{LS.setItem(k,v);return true}catch(e){return false}}

/* ============ 1) VOICE: best en-US voice, applied to every English utterance (also inside iframes) ============ */
var VK='wfhub_voice_v1',BK='wfhub_voice_bad_v1',WD_MS=3000;
function isUS(v){return /^en[-_]US$/i.test(v.lang||'')}
function isEN(v){return /^en/i.test(v.lang||'')}
function badList(){try{return JSON.parse(lg(BK)||'[]')}catch(e){return []}}
function markBad(v){try{if(!v)return;var id=v.voiceURI||v.name;if(!id)return;var a=badList();if(a.indexOf(id)<0){a.push(id);ls(BK,JSON.stringify(a.slice(-12)))}}catch(e){}}
function isBad(v){var a=badList();return !!v&&(a.indexOf(v.voiceURI)>=0||a.indexOf(v.name)>=0)}
function rank(v){var n=(v.name||'')+' '+(v.voiceURI||''),r=0,local=v.localService!==false;
 if(isUS(v))r+=100;else if(isEN(v))r+=30;
 if(local)r+=35;else r-=25;            /* online voices fail silently when the network/Google is unreachable */
 if(/enhanced|premium|natural|neural|studio|wavenet/i.test(n))r+=10;
 if(/google/i.test(n))r+=5;
 if(/samantha|aria|jenny|guy|ava\b|allison|nicky|evan|zoe|joanna|matthew/i.test(n))r+=15;
 if(/compact|espeak|robot/i.test(n))r-=30;
 if(isBad(v))r-=500;
 return r}
function listVoices(win){win=win||window;var vs=[];try{vs=win.speechSynthesis.getVoices()||[]}catch(e){}return vs}
function ranked(win){var u=listVoices(win).filter(isEN).filter(isUS);return u.sort(function(a,b){return rank(b)-rank(a)})} /* American only: other English accents are hidden whenever any en-US voice exists */
function chosenName(){return lg(VK)}
function bestFor(win){var vs=listVoices(win),w=chosenName(),hasUS=vs.some(isUS);
 if(w){for(var i=0;i<vs.length;i++)if((vs[i].voiceURI===w||vs[i].name===w)&&!isBad(vs[i])&&isUS(vs[i]))return {v:vs[i],explicit:true}}
 var r=ranked(win);return r.length?{v:r[0],explicit:false}:null}
/* watchdog: if an utterance never starts within WD_MS, mark its voice as bad and retry (tier 0: device default voice, tier 1: another local English voice) */
function copyHandlers(from,to){['onstart','onend','onerror','onboundary','onpause','onresume','onmark'].forEach(function(k){try{if(from[k])to[k]=from[k]}catch(e){}})}
function watch(win,ss,u,orig,tier,onFail){
 try{
  if(!u||u.__hubRaw&&!onFail)return;
  if(!onFail){var busy=false;try{busy=ss.speaking||ss.pending||ss.paused}catch(e){}if(busy)return}
  var started=false,tm=null;
  function ok(){started=true;clearTimeout(tm);if(onFail)onFail(true)}
  u.addEventListener('start',ok);u.addEventListener('boundary',ok);u.addEventListener('end',ok);
  tm=setTimeout(function(){
   if(started)return;
   try{markBad(u.voice)}catch(e){}
   if(onFail){onFail(false);return}
   if(tier>=2)return;
   try{
    var n=new win.SpeechSynthesisUtterance(u.text);n.lang='en-US';n.rate=u.rate;n.pitch=u.pitch;n.volume=u.volume;
    var vs=ranked(win).filter(function(v){return !isBad(v)});
    if(tier===1&&vs.length)n.voice=vs[0];
    copyHandlers(u,n);
    u.onend=u.onerror=u.onstart=u.onboundary=null;
    n.__hubTier=tier+1;
    try{ss.cancel()}catch(e){}
    orig.call(ss,n);watch(win,ss,n,orig,tier+1)
   }catch(e){}
  },WD_MS)
 }catch(e){}}
function patchWin(win){try{
 if(!win||!win.SpeechSynthesis||!win.SpeechSynthesis.prototype||win.SpeechSynthesis.prototype.__hub)return false;
 var P=win.SpeechSynthesis.prototype,o=P.speak;
 P.speak=function(u){var self=this;try{
   if(u&&!u.__hubRaw&&!u.__hubTier&&(!u.lang||/^en/i.test(u.lang))){var b=bestFor(win);
     if(b&&(b.explicit||!u.voice||!isUS(u.voice)||isBad(u.voice))){u.voice=b.v;u.lang=b.v.lang||'en-US'}else if(!b){u.lang='en-US';if(u.voice&&!isUS(u.voice))u.voice=null}}
  }catch(e){}
  try{if(u&&!u.__hubTier)watch(win,self,u,o,0)}catch(e){}
  return o.call(self,u)};
 P.__hub=1;try{win.speechSynthesis.getVoices()}catch(e){}return true}catch(e){return false}}
/* raw preview / self-test speech: never altered by the voice layer; cb(true|false) says whether sound really started */
function preview(v,text,cb){try{
 var u=new SpeechSynthesisUtterance(text||'The quick brown fox. One, two, three.');u.__hubRaw=1;if(v){u.voice=v;u.lang=v.lang||'en-US'}else u.lang='en-US';u.rate=.9;
 var o=window.SpeechSynthesis.prototype.speak;
 speechSynthesis.cancel();
 var fired=false;watch(window,speechSynthesis,u,o,0,function(ok){if(fired)return;fired=true;if(!ok&&v)markBad(v);if(cb)cb(ok)});
 speechSynthesis.speak(u)}catch(e){if(cb)cb(false)}}
patchWin(window);
try{window.speechSynthesis.addEventListener('voiceschanged',function(){})}catch(e){}

/* iframes (Word Journey / Word Family / Flashcards run in same-origin srcdoc frames) */
function patchFrame(f){try{var w=f.contentWindow;if(w&&w.document)patchWin(w)}catch(e){}}
function watchFrames(){
 function scan(root){var a=(root||document).querySelectorAll?(root||document).querySelectorAll('iframe'):[];for(var i=0;i<a.length;i++){(function(f){patchFrame(f);if(!f.__hubL){f.__hubL=1;f.addEventListener('load',function(){patchFrame(f)})}})(a[i])}}
 scan();
 try{new MutationObserver(function(ms){for(var i=0;i<ms.length;i++){var n=ms[i].addedNodes;for(var j=0;j<n.length;j++){var x=n[j];if(x.tagName==='IFRAME'||(x.querySelectorAll&&x.querySelectorAll('iframe').length))scan(x.tagName==='IFRAME'?x.parentNode:x)}}}).observe(document.documentElement,{childList:true,subtree:true})}catch(e){}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watchFrames);else watchFrames();

/* ============ 2) dictionary-audio cache: repeated words load instantly and work offline ============ */
var _f=window.fetch;
if(_f&&window.caches){window.fetch=function(i,o){try{
  var url=typeof i==='string'?i:(i&&i.url)||'';
  if(/^https:\/\/api\.dictionaryapi\.dev\/api\/v2\/entries\/en\//.test(url)){var self=this,args=arguments;
   return caches.open('wfhub-dict-v1').then(function(c){return c.match(url).then(function(hit){if(hit)return hit;
     return _f.apply(self,args).then(function(r){try{if(r&&r.ok)return c.put(url,r.clone()).catch(function(){}).then(function(){return r})}catch(e){}return r})})}).catch(function(){return _f.apply(self,args)})}
 }catch(e){}return _f.apply(this,arguments)}}

/* ============ 3) BACKUP / RESTORE (localStorage + IndexedDB of this origin) ============ */
var SKIP_LS=/^(wfhub_led_|wfhub_lastbackup)/;
var MEDIA_DB=/^(ml|pc)_files_v1$/;
function b64(buf){var b=new Uint8Array(buf),s='',i,n=b.length,CH=0x8000;for(i=0;i<n;i+=CH)s+=String.fromCharCode.apply(null,b.subarray(i,i+CH));return btoa(s)}
function unb64(s){var t=atob(s),n=t.length,u=new Uint8Array(n);for(var i=0;i<n;i++)u[i]=t.charCodeAt(i);return u.buffer}
function enc(v){
 if(v==null||typeof v!=='object')return Promise.resolve(v);
 if(typeof Blob!=='undefined'&&v instanceof Blob)return new Promise(function(res){var r=new FileReader();r.onload=function(){res({__t:'blob',type:v.type,d:r.result})};r.onerror=function(){res(null)};r.readAsDataURL(v)});
 if(v instanceof ArrayBuffer)return Promise.resolve({__t:'ab',d:b64(v)});
 if(ArrayBuffer.isView(v))return Promise.resolve({__t:'ta',c:v.constructor.name,d:b64(v.buffer.slice(v.byteOffset,v.byteOffset+v.byteLength))});
 if(v instanceof Date)return Promise.resolve({__t:'date',d:v.getTime()});
 if(Array.isArray(v))return Promise.all(v.map(enc));
 var ks=Object.keys(v);return Promise.all(ks.map(function(k){return enc(v[k])})).then(function(vals){var o={};ks.forEach(function(k,i){o[k]=vals[i]});return o})}
function dec(v){
 if(v==null||typeof v!=='object')return v;
 if(Array.isArray(v))return v.map(dec);
 if(v.__t==='blob'){try{var p=v.d.split(','),bin=atob(p[1]),u=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return new Blob([u],{type:v.type})}catch(e){return null}}
 if(v.__t==='ab')return unb64(v.d);
 if(v.__t==='ta'){var C=window[v.c]||Uint8Array;return new C(unb64(v.d))}
 if(v.__t==='date')return new Date(v.d);
 var o={};Object.keys(v).forEach(function(k){o[k]=dec(v[k])});return o}
function openDb(name){return new Promise(function(res,rej){var r=indexedDB.open(name);r.onsuccess=function(){res(r.result)};r.onerror=function(){rej(r.error)};r.onupgradeneeded=function(){try{r.transaction.abort()}catch(e){}}})}
function dbNames(){return (indexedDB.databases?indexedDB.databases():Promise.resolve([])).then(function(a){return a.map(function(d){return d.name}).filter(Boolean)}).catch(function(){return []})}
function dumpStore(db,sn){return new Promise(function(res,rej){var tx=db.transaction(sn,'readonly'),st=tx.objectStore(sn),rows=[],rq=st.openCursor();
 rq.onsuccess=function(e){var c=e.target.result;if(c){rows.push([c.key,c.value]);c.continue()}else res({rows:rows,inline:st.keyPath!=null})};rq.onerror=function(){rej(rq.error)}})}
function backup(opt){opt=opt||{};var out={app:'EnglishHub',v:1,t:Date.now(),origin:location.origin,media:!!opt.media,ls:{},idb:{}};
 try{for(var i=0;i<LS.length;i++){var k=LS.key(i);if(!SKIP_LS.test(k))out.ls[k]=LS.getItem(k)}}catch(e){}
 return dbNames().then(function(names){var seq=Promise.resolve();
  names.forEach(function(n){if(!opt.media&&MEDIA_DB.test(n))return;
   seq=seq.then(function(){return openDb(n).then(function(db){var stores=[].slice.call(db.objectStoreNames),o2=Promise.resolve();out.idb[n]={};
     stores.forEach(function(sn){o2=o2.then(function(){return dumpStore(db,sn).then(function(d){return Promise.all(d.rows.map(function(r){return Promise.all([enc(r[0]),enc(r[1])])})).then(function(rows){out.idb[n][sn]={inline:d.inline,rows:rows}})})})});
     return o2.then(function(){db.close()})}).catch(function(){})})});
  return seq}).then(function(){ls('wfhub_lastbackup',String(Date.now()));return out})}
function putRows(db,sn,pack){return new Promise(function(res){var n=0;try{var tx=db.transaction(sn,'readwrite'),st=tx.objectStore(sn);
 pack.rows.forEach(function(r){try{var k=dec(r[0]),v=dec(r[1]);if(st.keyPath!=null)st.put(v);else st.put(v,k);n++}catch(e){}});
 tx.oncomplete=function(){res(n)};tx.onerror=function(){res(n)};tx.onabort=function(){res(n)}}catch(e){res(n)}})}
function restore(b){var rep={ls:0,lsMerged:0,idb:0,skippedDb:[],err:null};
 if(!b||b.app!=='EnglishHub'||!b.ls)return Promise.reject(new Error('این فایل پشتیبان English Hub نیست.'));
 Object.keys(b.ls).forEach(function(k){if(SKIP_LS.test(k))return;var v=b.ls[k];
  try{
   if(k==='wfsync_in_v1'){var a=JSON.parse(lg(k)||'{}'),c=JSON.parse(v);Object.keys(c).forEach(function(x){if(!a[x])a[x]=c[x]});ls(k,JSON.stringify(a));rep.lsMerged++}
   else if(/^vocabBox_/.test(k)){var o=JSON.parse(lg(k)||'null'),n=JSON.parse(v);if(Array.isArray(o)&&Array.isArray(n)){var have={};o.forEach(function(x){have[String(x&&x.word).toLowerCase()]=1});n.forEach(function(x){if(!have[String(x&&x.word).toLowerCase()])o.push(x)});ls(k,JSON.stringify(o));rep.lsMerged++}else{ls(k,v);rep.ls++}}
   else{ls(k,v);rep.ls++}
  }catch(e){}});
 return dbNames().then(function(names){var seq=Promise.resolve(),idb=b.idb||{};
  Object.keys(idb).forEach(function(n){if(names.indexOf(n)<0){rep.skippedDb.push(n);return}
   seq=seq.then(function(){return openDb(n).then(function(db){var o2=Promise.resolve();
     Object.keys(idb[n]).forEach(function(sn){if(!db.objectStoreNames.contains(sn))return;o2=o2.then(function(){return putRows(db,sn,idb[n][sn]).then(function(c){rep.idb+=c})})});
     return o2.then(function(){db.close()})}).catch(function(e){rep.err=String(e)})})});
  return seq}).then(function(){return rep})}
function saveFile(name,text,mime){try{var bl=new Blob([text],{type:mime||'application/json'}),u=URL.createObjectURL(bl),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){a.remove();URL.revokeObjectURL(u)},2000);return true}catch(e){return false}}
function lastBackupDays(){var t=parseInt(lg('wfhub_lastbackup')||'0',10);return t?Math.floor((Date.now()-t)/864e5):null}

/* ============ 4) SELF-TEST (run on the user's phone from index.html) ============ */
function withTimeout(p,ms){return new Promise(function(res,rej){var t=setTimeout(function(){rej(new Error('timeout'))},ms);p.then(function(v){clearTimeout(t);res(v)},function(e){clearTimeout(t);rej(e)})})}
function selfTest(){var R=[];function add(ok,name,detail){R.push({ok:ok,name:name,detail:detail||''})}
 add(!!window.isSecureContext,'اتصال امن (https)',location.origin);
 var lsOk=false;try{LS.setItem('__t','1');lsOk=LS.getItem('__t')==='1';LS.removeItem('__t')}catch(e){}
 add(lsOk,'حافظهٔ localStorage','');
 var vs=ranked(),b=bestFor(window);
 add(vs.length>0,'صدای انگلیسی روی دستگاه',vs.length?(vs.length+' صدا؛ انتخاب فعلی: '+(b?b.v.name+' ('+b.v.lang+')':'—')):'هیچ صدایی پیدا نشد');
 var PV=new Promise(function(res){preview(b&&b.v,'Test. One, two.',function(ok){add(ok,'پخش واقعی صدا (باید صدا بشنوی)',ok?'صدا شروع شد':'صدا شروع نشد؛ این صدا بی‌صدا علامت خورد و از این به بعد کنار گذاشته می‌شود؛ تست را دوباره بزن');res()})});
 add(!!(window.SpeechRecognition||window.webkitSpeechRecognition),'تشخیص گفتار (SpeechRecognition)','');
 add(!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia),'دسترسی به میکروفون (API)','');
 add(!!(navigator.clipboard&&navigator.clipboard.writeText),'کلیپ‌بورد','');
 add(true,'سرعت باز شدن صفحه‌ها (آخرین بار)',(function(){try{var o=JSON.parse(LS.getItem('hub_perf_v1')||'{}'),a=[];for(var k in o)a.push(k.replace('.html','')+': '+(o[k].ms/1000).toFixed(1)+'s'+(o[k].sw?' ⚡':'')+' · '+o[k].kb+'KB');return a.length?a.join(' | '):'هنوز ثبت نشده'}catch(e){return '—'}})());
 add('serviceWorker' in navigator&&!!navigator.serviceWorker.controller,'سرویس‌ورکر فعال (هستهٔ مشترک داخل برنامه‌ها)',('serviceWorker' in navigator)?(navigator.serviceWorker.controller?'فعال':'هنوز فعال نشده؛ یک بار صفحه را بازنشانی کن'):'پشتیبانی نمی‌شود');
 var P=[];
 P.push(((navigator.storage&&navigator.storage.persisted)?navigator.storage.persisted():Promise.resolve(false)).then(function(x){add(!!x,'حافظهٔ پایدار (جلوگیری از پاک‌شدن خودکار)',x?'بله':'نه (دکمهٔ «درخواست حافظهٔ پایدار» را بزن)')}).catch(function(){add(false,'حافظهٔ پایدار','نامشخص')}));
 P.push(dbNames().then(function(n){add(n.length>0,'پایگاه‌داده‌های IndexedDB',n.join(', ')||'هنوز ساخته نشده (هر پنج برنامه را یک بار باز کن)')}));
 var t0=Date.now();
 P.push(withTimeout(_f.call(window,'https://api.dictionaryapi.dev/api/v2/entries/en/hello',{cache:'no-store'}),7000).then(function(r){add(r.ok,'دسترسی به منبع ضبط‌های انسانی (dictionaryapi.dev)',(r.ok?'پاسخ در '+(Date.now()-t0)+' میلی‌ثانیه':'HTTP '+r.status))}).catch(function(e){add(false,'دسترسی به منبع ضبط‌های انسانی (dictionaryapi.dev)','بدون پاسخ؛ برنامه‌ها خودکار به صدای دستگاه برمی‌گردند')}));
 P.push(PV);return Promise.all(P).then(function(){return R})}
function persist(){return (navigator.storage&&navigator.storage.persist)?navigator.storage.persist():Promise.resolve(false)}

/* ============ 6) PDF STUDIO launcher (floating 📄 in every app + HUBCORE.openPdf for buttons) ============ */
var PDF_URL='pdf-studio.html?embed=1',pdfOv=null;
function selIn(w,d){try{var s=w.getSelection?String(w.getSelection()):'';if(s&&s.trim())return s.trim();if(d>3)return '';var fr=w.document.querySelectorAll('iframe');for(var i=0;i<fr.length;i++){try{var r=selIn(fr[i].contentWindow,d+1);if(r)return r}catch(e){}}}catch(e){}return ''}
function getSelText(){return selIn(window,0)}
function closePdf(){if(!pdfOv)return;try{pdfOv.remove()}catch(e){}pdfOv=null}
function openPdf(text){
 if(pdfOv)return;
 var t=(typeof text==='string'&&text)||getSelText();
 if(t&&t.length>=15)ls('psDraft',t);
 var ov=document.createElement('div');ov.id='hubPdfOv';
 ov.style.cssText='position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483600;background:#0d1730;display:flex;flex-direction:column';
 var fr=document.createElement('iframe');fr.src=PDF_URL;fr.setAttribute('allow','clipboard-read; clipboard-write; web-share; fullscreen');
 fr.style.cssText='flex:1;border:0;width:100%;height:100%;background:#0d1730';
 ov.appendChild(fr);(document.body||document.documentElement).appendChild(ov);pdfOv=ov;
}
window.addEventListener('message',function(e){var d=e.data;if(d&&d.hubPdf==='close')closePdf()});
window.addEventListener('keydown',function(e){if(e.key==='Escape')closePdf()});
function pdfFab(){
 try{
  if(window.top!==window||window.__PDFNOFAB)return;
  var path=location.pathname;if(/pdf-studio|index\.html$/i.test(path)||/\/$/.test(path))return;
  if(lg('hub_pdf_fab_hidden')==='1')return;
  var b=document.createElement('button');b.id='hubPdfFab';b.type='button';b.textContent='📄';b.title='ساخت PDF درس';b.setAttribute('aria-label','ساخت PDF درس');
  var pos={x:null,y:null};try{pos=JSON.parse(lg('hub_pdf_fab_v1')||'{}')}catch(e){}
  b.style.cssText='position:fixed;z-index:2147483000;width:42px;height:42px;border-radius:50%;border:1.5px solid #d9a93f;background:rgba(19,32,63,.88);color:#f3d98f;font-size:20px;line-height:1;padding:0;box-shadow:0 3px 14px rgba(0,0,0,.45);touch-action:none;opacity:.82;cursor:pointer;display:grid;place-items:center;-webkit-tap-highlight-color:transparent';
  function place(x,y){var W=innerWidth,H=innerHeight;x=Math.max(4,Math.min(W-46,x));y=Math.max(4,Math.min(H-46,y));b.style.left=x+'px';b.style.top=y+'px';b.style.right='auto';b.style.bottom='auto';return {x:x,y:y}}
  place(pos&&pos.x!=null?pos.x:innerWidth-50,pos&&pos.y!=null?pos.y:Math.round(innerHeight*0.62));
  var sx=0,sy=0,ox=0,oy=0,moved=false,down=false,sel='',lp=null;
  b.addEventListener('pointerdown',function(e){down=true;moved=false;sx=e.clientX;sy=e.clientY;var r=b.getBoundingClientRect();ox=r.left;oy=r.top;sel=getSelText();try{b.setPointerCapture(e.pointerId)}catch(x){}
   lp=setTimeout(function(){if(!moved&&down){down=false;if(confirm('دکمهٔ شناور 📄 مخفی شود؟ (از صفحهٔ «استودیوی PDF» دوباره روشن می‌شود)')){ls('hub_pdf_fab_hidden','1');b.remove()}}},900)});
  b.addEventListener('pointermove',function(e){if(!down)return;var dx=e.clientX-sx,dy=e.clientY-sy;if(!moved&&Math.abs(dx)+Math.abs(dy)<8)return;moved=true;clearTimeout(lp);place(ox+dx,oy+dy)});
  b.addEventListener('pointerup',function(e){clearTimeout(lp);if(!down)return;down=false;
   if(moved){var r=b.getBoundingClientRect(),W=innerWidth;var p=place(r.left+21<W/2?6:W-48,r.top);ls('hub_pdf_fab_v1',JSON.stringify(p));return}
   openPdf(sel)});
  b.addEventListener('pointercancel',function(){down=false;clearTimeout(lp)});
  b.addEventListener('contextmenu',function(e){e.preventDefault()});
  (document.body||document.documentElement).appendChild(b);
  window.addEventListener('resize',function(){var r=b.getBoundingClientRect();place(r.left,r.top)});
 }catch(e){}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',pdfFab);else pdfFab();

/* 7. page-speed log + "new version ready" notice (top window only) */
try{if(window.top===window){
 var PK='hub_perf_v1';
 window.addEventListener('load',function(){setTimeout(function(){try{
  var n=performance.getEntriesByType('navigation')[0];if(!n)return;
  var o={};try{o=JSON.parse(LS.getItem(PK)||'{}')||{}}catch(e){}
  var p=(location.pathname.split('/').pop()||'index.html');
  o[p]={ms:Math.round(n.domContentLoadedEventEnd),load:Math.round(n.loadEventEnd),kb:Math.round((n.transferSize||0)/1024),sw:!!(navigator.serviceWorker&&navigator.serviceWorker.controller),t:Date.now()};
  LS.setItem(PK,JSON.stringify(o))}catch(e){}},50)});
 if(navigator.serviceWorker)navigator.serviceWorker.addEventListener('message',function(e){
  var d=e.data;if(!d||!d.hubUpdated)return;try{LS.setItem('wfhub_upd_v1',String(Date.now()))}catch(x){}})
}}catch(e){}
/* ============ 7) HUB-GO: the hub (index.html) asks Story2 to open one flash/practice tool ============ */
(function(){try{
 var raw=lg('wfhub_go_v1');if(!raw)return;
 if(window.top!==window||!/Story2\.html$/i.test(location.pathname))return;
 var o=JSON.parse(raw);try{LS.removeItem('wfhub_go_v1')}catch(e){}
 if(!o||!o.k||Date.now()-(o.t||0)>20000)return;
 var direct={slang:'wfsyBtn',trans:'wftrBtn',reader:'wfsrBtn'},t0=Date.now(),stage=0;
 function tick(){
  if(Date.now()-t0>30000)return;
  var d=document;
  if(d.readyState!=='complete'){return setTimeout(tick,150)}
  if(direct[o.k]){var b=d.getElementById(direct[o.k]);if(b){b.click();return}return setTimeout(tick,150)}
  if(stage===0){var h=d.getElementById('flHome');if(h){h.click();stage=1}return setTimeout(tick,200)}
  var r=d.querySelector('#flRows .flr[data-k="'+o.k+'"]');
  if(r){r.click();return}
  setTimeout(tick,150)}
 tick()}catch(e){}})();

/* ============ 8) CLICK TICK: a very soft key-press sound on every button (off / soft / medium), shared by all apps ============ */
var CK='wfhub_click_v1',AC=null,lastT=0;
function clickMode(){var m=lg(CK);return (m==='off'||m==='med'||m==='soft')?m:'soft'}
function setClickMode(m){ls(CK,m)}
function playTick(vol){
 var t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain();
 o.type='sine';o.frequency.setValueAtTime(1900,t);o.frequency.exponentialRampToValueAtTime(1150,t+0.03);
 g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+0.004);g.gain.exponentialRampToValueAtTime(0.0001,t+0.045);
 o.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+0.05)}
function tick(force){
 try{var m=clickMode();if(m==='off'&&!force)return;var vol=m==='med'?0.09:0.04;
  var now=Date.now(),T=window;try{T=window.top||window}catch(e){}
  var last=0;try{last=T.__wfTickT||0}catch(e){}
  if(now-last<35)return;try{T.__wfTickT=now}catch(e){}lastT=now;
  var AX=window.AudioContext||window.webkitAudioContext;if(!AX)return;
  if(!AC||AC.state==='closed')AC=new AX();
  /* the browser may suspend/interrupt the audio engine (tab switch, video or speech playing, phone call): wake it on every tap */
  if(AC.state!=='running'){var p=AC.resume();if(p&&p.then)p.then(function(){if(AC.state==='running')playTick(vol)}).catch(function(){});return}
  playTick(vol)
 }catch(e){}
}
var CSEL='button,a[href],[onclick],[role=button],summary,.nav-item,.interactive-card,.p-tile,.flr,.fcard,.back-pill,input[type=button],input[type=submit],select';
function hit(e){var t=e.target;if(!t||!t.closest)return false;var c=t.closest(CSEL);
 if(!c){try{var n=t,k=0;while(n&&n.nodeType===1&&k<4){if(n.ownerDocument.defaultView.getComputedStyle(n).cursor==='pointer'){c=n;break}n=n.parentNode;k++}}catch(x){}}
 if(!c)return false;if(c.disabled||c.getAttribute('aria-disabled')==='true')return false;return true}
function onDown(e){if(e.pointerType==='mouse'&&e.button!==0)return;if(hit(e))tick()}
function onUp(e){if(AC&&AC.state==='running')return;if(hit(e))tick()}
function attach(d){try{d.addEventListener('pointerdown',onDown,true);d.addEventListener('pointerup',onUp,true);d.addEventListener('click',onUp,true)}catch(e){}}
attach(document);try{document.__tk=1}catch(e){}
/* taps inside story pages / flashcard windows (iframes) never reach this document: attach to them too */
function scan(doc,depth){if(depth>4)return;try{var fs=doc.querySelectorAll('iframe');for(var i=0;i<fs.length;i++){var d=null;try{d=fs[i].contentDocument}catch(e){}if(!d||!d.documentElement)continue;if(!d.__tk){d.__tk=1;attach(d)}scan(d,depth+1)}}catch(e){}}
setInterval(function(){scan(document,0)},1200);setTimeout(function(){scan(document,0)},300);
document.addEventListener('visibilitychange',function(){try{if(!document.hidden&&AC&&AC.state!=='running')AC.resume()}catch(e){}});
window.HUBCORE={ver:VER,clickMode:clickMode,setClickMode:setClickMode,tick:tick,preview:preview,isBad:isBad,resetBad:function(){try{LS.removeItem(BK)}catch(e){}},voices:function(){return ranked()},best:function(){var b=bestFor(window);return b&&b.v},choose:function(v){if(v)ls(VK,v);else try{LS.removeItem(VK)}catch(e){}},chosen:chosenName,
 say:function(text,rate){try{var u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=rate||.9;speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){}},
 openPdf:openPdf,closePdf:closePdf,backup:backup,restore:restore,saveFile:saveFile,lastBackupDays:lastBackupDays,selfTest:selfTest,persist:persist,patchWin:patchWin,rank:rank};
window.__HUBCORE=1;
})();

/* ===== QLAST v3: Story 1/2 4-option quiz never told the platform which word is on screen (only Movie/Podcast/TV did). Now every question word goes through the same official path as tapping a word in the story (parent.__wfPin) ===== */
(function(){
if(window.__QLAST)return;window.__QLAST=1;
var last='';
function walk(w,d,out){if(d>6)return;try{void w.document.body;out.push(w);for(var i=0;i<w.frames.length;i++)walk(w.frames[i],d+1,out)}catch(e){}}
function cur(win){try{var d=win.document,m=d.getElementById('practiceModal');if(!m||!m.classList.contains('show'))return '';var e=d.querySelector('#practiceModalBody .practice-word');return e?String(e.textContent||'').toLowerCase().replace(/[^a-z'’\- ]/g,'').replace(/\s+/g,' ').trim():''}catch(x){return ''}}
setInterval(function(){try{if(typeof window.__wfPin!=='function')return;var ws=[];walk(window,0,ws);var seen=false;for(var i=0;i<ws.length;i++){var w=cur(ws[i]);if(!w)continue;seen=true;if(w.length>1&&w!==last){last=w;window.__wfPin(w)}break}if(!seen)last=''}catch(e){}},600);
})();

/* ===== QSF v1: the built-in smart flash (فلش) told the platform only its FIRST word. Every card it moves to by itself now becomes the shared current word too (same official path as a tapped word) ===== */
(function(){
if(window.__QSF)return;window.__QSF=1;
var last='';
function walk(w,d,out){if(d>6)return;try{void w.document.body;out.push(w);for(var i=0;i<w.frames.length;i++)walk(w.frames[i],d+1,out)}catch(e){}}
function cur(win){try{var d=win.document;if(!d.getElementById('shWord')||!d.getElementById('bImp'))return '';var e=d.getElementById('en');return e?String(e.textContent||'').toLowerCase().replace(/[^a-z'’\- ]/g,'').replace(/\s+/g,' ').trim():''}catch(x){return ''}}
function pub(w){try{if(typeof window.__wfPin==='function'){window.__wfPin(w);return true}if(window.ML&&typeof ML.setLast==='function'){ML.setLast(w);return true}}catch(e){}return false}
setInterval(function(){try{if(typeof window.__wfPin!=='function'&&!(window.ML&&typeof ML.setLast==='function'))return;var ws=[];walk(window,0,ws);var seen=false;
for(var i=0;i<ws.length;i++){if(ws[i]===window)continue;var w=cur(ws[i]);if(!w)continue;seen=true;if(w.length>1&&w!==last){if(pub(w))last=w}break}
if(!seen)last=''}catch(e){}},600);
})();

/* ===== NAVTRK v1: on the home page the study-tracker chip (under the title) was hard to reach; it now also lives in the bottom bar as a 4th item, same look as the others. The original chip is hidden, not deleted ===== */
(function(){
if(window.__NAVTRK)return;window.__NAVTRK=1;
var tries=0;
function build(){
 var nb=document.querySelector('.nav-bar'),hl=document.querySelector('.header-logo');
 if(!nb||!hl)return tries++<40;
 if(document.getElementById('navTrk'))return false;
 var el=hl.querySelector('a[href*="Study-Tracker"]')||hl.querySelector('#trkLink');
 if(!el){var c=hl.querySelectorAll('a,button');for(var i=0;i<c.length;i++){if(/ردیاب|گزارش زان|Tracker/i.test(c[i].textContent||'')){el=c[i];break}}}
 if(!el)return tries++<40;
 var first=nb.querySelector('.nav-item'),en=first&&/^\s*[A-Za-z]/.test(first.textContent||'');
 var d=document.createElement('div');d.className='nav-item';d.id='navTrk';
 d.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/></svg>'+(en?'Tracker':'ردیاب');
 d.onclick=function(){try{el.click()}catch(e){location.href='Study-Tracker.html'}};
 nb.appendChild(d);el.style.display='none';return false}
function run(){try{if(build()){setTimeout(run,300)}}catch(e){}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);else run();
})();

/* ===== WFTRK v1: automatic study-time tracking. (1) FREE study: time spent inside Story1/2, Podcast, Movie, TV&Radio, Speaking, Flashcards when the page is NOT opened inside the class (same rules as the class timer: page visible + touched in the last 60 s or media playing + inside the real section). Saved in wf_free_v1. (2) YouGlish: the in-page panel (#ygov) is timed while open; opening youglish.com in the browser is timed from leaving to coming back. Saved in wf_yg_v1 with entry/exit times, split class / free. The class page keeps its own timer (acad_v1). ===== */
(function(){
if(window.__WFTRK)return;window.__WFTRK=1;
var LS=null;try{LS=window.localStorage}catch(e){}
function lg(k){try{return LS.getItem(k)}catch(e){return null}}
function ls(k,v){try{LS.setItem(k,v);return true}catch(e){return false}}
var FK='wf_free_v1',YK='wf_yg_v1',AW='wf_ygaway_v1';
function dkey(t){var d=t?new Date(t):new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
function jget(k,def){try{var o=JSON.parse(lg(k)||'null');return(o&&typeof o==='object')?o:def}catch(e){return def}}
var path=(location.pathname.split('/').pop()||'index.html').toLowerCase();
var cls=false;try{cls=/classroom\.html$/i.test(window.top.location.pathname)}catch(e){}
if(/^classroom\.html$/.test(path)||/^study-tracker/.test(path))return;   /* these pages never count themselves */
var lastAct=Date.now(),lastActYg=Date.now();
['pointerdown','pointerup','keydown','scroll','touchstart','wheel','input'].forEach(function(e){document.addEventListener(e,function(){lastAct=lastActYg=Date.now()},{passive:true,capture:true})});
function $(i){return document.getElementById(i)}
function shown(el){try{return !!el&&!el.hidden&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden'}catch(e){return false}}
function playing(){try{var m=document.querySelectorAll('video,audio');for(var i=0;i<m.length;i++)if(!m[i].paused&&!m[i].ended)return true;if(window.speechSynthesis&&speechSynthesis.speaking)return true}catch(e){}return false}
function active(){return Date.now()-lastAct<60000||playing()}
function plOk(){var w=$('plwrap');if(w&&!w.hidden)return true;return playing()}
function category(){
 if(/^story[12]\.html$/.test(path)){if(shown($('flTitle')))return 'flashcards';var o=$('overlay');return(o&&o.classList.contains('open'))?'story':null}
 if(path==='podcast.html')return plOk()?'podcast':null;
 if(path==='movie.html')return plOk()?'movie':null;
 if(path==='tv_radio.html')return(plOk()||shown($('wfLvOv')))?'tv_radio':null;
 if(path==='speaking.html')return 'speaking';
 if(path==='index.html'||path===''){var p=$('prac');return(p&&p.classList.contains('on'))?'flashcards':null}
 return null}
/* ---- storage helpers (read-modify-write, so several open tabs never overwrite each other) ---- */
var pend={};
function flushFree(){var any=false;for(var k in pend){any=true;break}if(!any)return;var F=jget(FK,{days:{}});F.days=F.days||{};var d=dkey(),day=F.days[d]||(F.days[d]={});for(var k in pend)day[k]=(day[k]||0)+pend[k];pend={};
 var ks=Object.keys(F.days).sort();while(ks.length>120)delete F.days[ks.shift()];ls(FK,JSON.stringify(F))}
function addYG(sec,meta){sec=Math.round(Math.min(7200,sec));if(sec<20)return;var Y=jget(YK,{days:{},log:[]});Y.days=Y.days||{};Y.log=Y.log||[];
 var t1=Date.now(),t0=meta.t0||t1-sec*1000,d=dkey(t0),day=Y.days[d]||(Y.days[d]={c:0,f:0});day[meta.ctx==='c'?'c':'f']=(day[meta.ctx==='c'?'c':'f']||0)+sec;
 Y.log.push({t0:t0,t1:t1,sec:sec,w:meta.w||'',ctx:meta.ctx==='c'?'c':'f',src:meta.src||path});if(Y.log.length>300)Y.log=Y.log.slice(-300);
 var ks=Object.keys(Y.days).sort();while(ks.length>120)delete Y.days[ks.shift()];ls(YK,JSON.stringify(Y))}
/* ---- in-page YouGlish panel ---- */
var ygOn=false,ygT0=0,ygSec=0,ygW='';
function ygState(){var p=$('ygov');return shown(p)}
function ygClose(){if(ygOn){addYG(ygSec,{t0:ygT0,w:ygW,ctx:cls?'c':'f',src:path+' (panel)'});ygOn=false;ygSec=0}}
/* ---- YouGlish opened in the browser: timed from leaving to coming back ---- */
function wordFrom(u){var m=/pronounce\/([^\/?#;]+)/.exec(String(u||''));try{return m?decodeURIComponent(m[1]):''}catch(e){return m?m[1]:''}}
function awayBegin(u){var w=wordFrom(u)||(($('ygi')||{}).value||'');ls(AW,JSON.stringify({t0:Date.now(),w:w,ctx:cls?'c':'f',src:path,hid:0}))}
function awayEnd(force){var a=jget(AW,null);if(!a)return;if(!a.hid&&!force)return;var dur=(Date.now()-a.t0)/1000;try{LS.removeItem(AW)}catch(e){}if(dur>3*3600)return;addYG(dur,{t0:a.t0,w:a.w,ctx:a.ctx,src:a.src+' (browser)'})}
document.addEventListener('click',function(e){try{var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(a&&/youglish\.com/i.test(a.getAttribute('href')||a.href||''))awayBegin(a.href)}catch(x){}},true);
try{var _wo=window.open;window.open=function(u){try{if(/youglish\.com/i.test(String(u||'')))awayBegin(u)}catch(e){}return _wo.apply(window,arguments)}}catch(e){}
document.addEventListener('visibilitychange',function(){try{
 if(document.visibilityState==='hidden'){var a=jget(AW,null);if(a&&!a.hid){a.hid=1;ls(AW,JSON.stringify(a))}flushFree()}
 else{awayEnd(false);lastAct=Date.now()}}catch(e){}});
window.addEventListener('pagehide',function(){try{flushFree()}catch(e){}});
try{var a0=jget(AW,null);if(a0&&a0.hid&&document.visibilityState==='visible')awayEnd(false)}catch(e){}
/* ---- 1-second tick ---- */
var n=0;
setInterval(function(){try{
 if(document.visibilityState!=='visible')return;
 n++;
 var ygo=ygState();
 if(ygo){if(!ygOn){ygOn=true;ygT0=Date.now();ygSec=0}ygW=(($('ygi')||{}).value||ygW);if(Date.now()-lastActYg<600000)ygSec++}
 else ygClose();
 if(!cls&&!ygo){var c=category();if(c&&active())pend[c]=(pend[c]||0)+1}
 if(n%5===0)flushFree()}catch(e){}},1000);
window.WFTRK={flush:flushFree,free:function(){return jget(FK,{days:{}})},yg:function(){return jget(YK,{days:{},log:[]})}};
})();

/* ===== EMMAFAB v1: floating "Ask Miss Emma" button (top window only) ===== */
(function(){
try{
 if(window.__EMMAFAB)return;window.__EMMAFAB=1;
 var LS=window.localStorage;
 function lg(k){try{return LS.getItem(k)}catch(e){return null}}
 function ls(k,v){try{LS.setItem(k,v)}catch(e){}}
 /* record the last tapped single English word (all frames, same origin) */
 document.addEventListener('click',function(e){try{
  var t=e.target;if(!t||!t.closest)return;
  if(t.closest('button,a,input,select,textarea,label,nav,header,#hubEmmaFab,#hubPdfFab,#hubEmmaOv'))return;
  var x=(t.textContent||'').trim();
  if(/^[A-Za-z][A-Za-z'’-]{1,24}$/.test(x))ls('wf_lastword',JSON.stringify({w:x,t:Date.now()}));
 }catch(er){}},true);
 if(window.top!==window||window.__EMMANOFAB)return;
 var path=location.pathname;
 if(/Emma-Class|pdf-studio|Study-Tracker/i.test(path))return;
 var isHome=/index\.html$/i.test(path)||/\/$/.test(path);
 function selIn(w,d){try{var s=w.getSelection&&String(w.getSelection()).trim();if(s)return s;if(d>3)return '';var fr=w.document.querySelectorAll('iframe');for(var i=0;i<fr.length;i++){try{var r=selIn(fr[i].contentWindow,d+1);if(r)return r}catch(e){}}}catch(e){}return ''}
 /* ---- word tools for nested frames (story srcdoc, players): find the tapped word + add a 🎓 button into the word tip ---- */
 function eachDoc(cb){(function walk(w,d){var doc;try{doc=w.document;cb(doc,w)}catch(e){return}if(d>5)return;var fr;try{fr=doc.querySelectorAll('iframe')}catch(e){return}for(var i=0;i<fr.length;i++){try{walk(fr[i].contentWindow,d+1)}catch(e){}}})(window,0)}
 function cleanW(x){return String(x||'').toLowerCase().replace(/[^a-z'’\-]/g,'').replace(/^[-'’]+|[-'’]+$/g,'')}
 function glossWord(g){var t='';for(var c=g.firstChild;c;c=c.nextSibling){if(c.nodeType===3)t+=c.nodeValue}return cleanW(t.trim())}
 function activeWord(){var out='';eachDoc(function(d){if(out)return;try{var g=d.querySelector('.gloss.active');if(g){out=glossWord(g);return}var tp=d.getElementById('wtip');if(tp&&!tp.hidden&&tp.dataset&&tp.dataset.w)out=cleanW(tp.dataset.w)}catch(e){}});return out}
 function wordAt(d,x,y){try{var r=d.caretRangeFromPoint?d.caretRangeFromPoint(x,y):null;if(!r||r.startContainer.nodeType!==3)return '';var t=r.startContainer.nodeValue,i=r.startOffset,a=i,b=i;while(a>0&&/[A-Za-z'’\-]/.test(t[a-1]))a--;while(b<t.length&&/[A-Za-z'’\-]/.test(t[b]))b++;var w=cleanW(t.slice(a,b));return w.length>=2&&w.length<=24?w:''}catch(e){return ''}}
 var FACE='';try{FACE=new URL('Emma-face.jpg',location.href).href}catch(e){FACE='Emma-face.jpg'}
 function addBtn(row,kind,getW){
  if(!row||row.querySelector('.hub-emma-tip'))return;var d=row.ownerDocument;
  var b=d.createElement(kind==='btn'?'button':'span');if(kind==='btn')b.type='button';b.className='hub-emma-tip'+(kind==='btn'?' ti':' tip-icon-btn');b.title='بپرس از خانم اما';
  b.style.cssText='display:inline-flex;flex:none;width:26px;height:26px;min-width:26px;border-radius:50%;border:2px solid #eab308;background:#13203f url('+FACE+') center/cover no-repeat;padding:0;margin:0 2px;cursor:pointer;vertical-align:middle;-webkit-tap-highlight-color:transparent';
  var go=function(ev){ev.preventDefault();ev.stopPropagation();if(ev.stopImmediatePropagation)ev.stopImmediatePropagation();var w=getW();if(w)openEmma([{t:'word',text:w}])};
  b.addEventListener('click',go,true);b.addEventListener('touchend',function(ev){ev.stopPropagation()},true);
  row.insertBefore(b,row.firstChild);
 }
 function injectTips(){eachDoc(function(d){try{
   var g=d.querySelector('.gloss.active');if(g){var row=g.querySelector('.tip-row');if(row)addBtn(row,'span',function(){return glossWord(g)})}
   var tp=d.getElementById('wtip');if(tp&&!tp.hidden){var tr=tp.querySelector('.tr');if(tr)addBtn(tr,'btn',function(){return cleanW(tp.dataset.w)})}
  }catch(e){}})}
 /* floating 🎓 button that appears next to any selected word/sentence (also inside nested frames) */
 var selBtn=null,selT=0,selHide=0;
 function hideSel(){if(selBtn){selBtn.style.display='none'}clearTimeout(selHide)}
 function selSoon(d){clearTimeout(selT);selT=setTimeout(function(){showSel(d)},380)}
 function showSel(d){try{
   var sel=d.getSelection&&d.getSelection();var txt=sel?String(sel).replace(/\s+/g,' ').trim():'';
   if(!sel||sel.rangeCount===0||sel.isCollapsed||txt.length<2||!/[A-Za-z]{2}/.test(txt)||txt.length>400){hideSel();return}
   var rg=sel.getRangeAt(0),rs=rg.getClientRects(),r=rs.length?rs[rs.length-1]:rg.getBoundingClientRect();if(!r)return;
   var x=r.right,y=r.bottom,top0=rs.length?rs[0].top:r.top,w=d.defaultView;
   while(w&&w!==window){var fe=w.frameElement;if(!fe)break;var fr=fe.getBoundingClientRect();x+=fr.left;y+=fr.top;top0+=fr.top;w=w.parent}
   if(!selBtn){selBtn=document.createElement('button');selBtn.id='hubEmmaSel';selBtn.type='button';selBtn.title='بپرس از خانم اما';
     selBtn.style.cssText='position:fixed;z-index:2147483200;width:44px;height:44px;border-radius:50%;border:2px solid #eab308;background:#13203f url('+FACE+') center/cover no-repeat;padding:0;box-shadow:0 4px 16px rgba(0,0,0,.55);-webkit-tap-highlight-color:transparent;touch-action:manipulation';
     selBtn.addEventListener('pointerdown',function(e){e.preventDefault()});
     selBtn.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();var t=selBtn._txt;hideSel();if(t){var n=t.split(/\s+/).length;openEmma([{t:n<=3?'word':'auto',text:t}])}});
     (document.body||document.documentElement).appendChild(selBtn)}
   selBtn._txt=txt;
   var L=Math.max(6,Math.min(innerWidth-50,x-22)),T=y+22;if(T>innerHeight-60)T=Math.max(6,top0-62);
   selBtn.style.left=L+'px';selBtn.style.top=T+'px';selBtn.style.display='block';
   clearTimeout(selHide);selHide=setTimeout(hideSel,15000);
 }catch(e){}}
 var scanned=[];
 function hook(){eachDoc(function(d){if(d.__hubEmmaHook)return;d.__hubEmmaHook=1;
   d.addEventListener('selectionchange',function(){selSoon(d)});
   d.addEventListener('click',function(ev){try{
     var t=ev.target;if(!t||!t.closest||t.closest('.hub-emma-tip'))return;
     var w='',g=t.closest('.gloss'),sp=t.closest('.w[data-w]');
     if(g&&!t.closest('.tip'))w=glossWord(g);else if(sp)w=cleanW(sp.getAttribute('data-w'));
     else if(!t.closest('button,a,input,select,textarea,label,nav,header,.tip,#wtip'))w=wordAt(d,ev.clientX,ev.clientY);
     if(w)ls('wf_lastword',JSON.stringify({w:w,t:Date.now()}));
     setTimeout(injectTips,60);setTimeout(injectTips,350);
   }catch(e){}},true)})}
 setInterval(hook,1500);setTimeout(hook,400);
 var ov=null;
 function closeOv(){if(!ov)return;try{ov.remove()}catch(e){}ov=null}
 function openEmma(items){
  if(ov)return;
  if(items&&items.length)ls('wf_emma_in',JSON.stringify(items));
  var o=document.createElement('div');o.id='hubEmmaOv';
  o.style.cssText='position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483600;background:#060e1f;display:flex;flex-direction:column';
  var bar=document.createElement('div');bar.style.cssText='display:flex;justify-content:space-between;align-items:center;padding:6px 10px;padding-top:max(6px,env(safe-area-inset-top));background:#0c1933;border-bottom:1px solid rgba(212,175,55,.3);color:#f3d982;font:600 13px Tahoma,sans-serif';
  var tt=document.createElement('span');tt.textContent='🎓 کلاس خانم اما';
  var cb=document.createElement('button');cb.type='button';cb.textContent='✕ بستن';cb.style.cssText='background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(212,175,55,.35);border-radius:9px;padding:4px 12px;font:600 12px Tahoma,sans-serif;cursor:pointer';
  cb.onclick=closeOv;bar.appendChild(tt);bar.appendChild(cb);
  var fr=document.createElement('iframe');fr.src='Emma-Class.html?go=1';fr.setAttribute('allow','microphone; autoplay; clipboard-write');
  fr.style.cssText='flex:1;border:0;width:100%;background:#060e1f';
  o.appendChild(bar);o.appendChild(fr);(document.body||document.documentElement).appendChild(o);ov=o;
 }
 /* shortcuts from Emma's card: flashcards / film page for the same word */
 function hubToast(t){try{var d=document.createElement('div');d.textContent=t;d.style.cssText='position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:2147483647;background:#0c1933;color:#f3d982;border:1px solid rgba(212,175,55,.5);padding:9px 14px;border-radius:12px;font:600 13px Tahoma,sans-serif;max-width:86vw;text-align:center';document.body.appendChild(d);setTimeout(function(){d.remove()},4200)}catch(e){}}
 window.__hubEmmaAct=function(kind,w){
  w=cleanW(w);if(!w)return;
  if(kind==='mv'){closeOv();location.href='Movie.html#wf='+encodeURIComponent(w);return}
  if(kind==='fl'){closeOv();var done=false;
   setTimeout(function(){eachDoc(function(d){if(done)return;try{
     var gs=d.querySelectorAll('.gloss'),g=null;for(var i=0;i<gs.length;i++){if(glossWord(gs[i])===w){g=gs[i];break}}
     if(g){if(!g.classList.contains('active'))g.click();setTimeout(function(){var b=g.querySelector('.fl-btn');if(b)b.click()},200);done=true;return}
     var sp=d.querySelector('.w[data-w="'+w+'"]');
     if(sp){sp.click();setTimeout(function(){var b=d.querySelector('#wtip [data-t=flash]');if(b)b.click()},200);done=true}
    }catch(e){}});
    if(!done)hubToast('این کلمه در همین صفحه نیست؛ در صفحهٔ استوری یا پلیر روی کلمه بزن و 🎴 را انتخاب کن.')},350)}
 };
 window.addEventListener('keydown',function(e){if(e.key==='Escape')closeOv()});
 function fab(){
  if(lg('hub_emma_fab_hidden')==='1')return;
  var b=document.createElement('button');b.id='hubEmmaFab';b.type='button';b.textContent='🎓';try{var im=new Image();im.onload=function(){b.textContent='';b.style.backgroundImage='url(Emma-face.jpg)';b.style.backgroundSize='cover';b.style.backgroundPosition='center'};im.src='Emma-face.jpg'}catch(e){}b.title='بپرس از خانم اما';b.setAttribute('aria-label','بپرس از خانم اما');
  var pos={};try{pos=JSON.parse(lg('hub_emma_fab_v1')||'{}')||{}}catch(e){}
  b.style.cssText='position:fixed;z-index:2147483000;width:46px;height:46px;border-radius:50%;border:2px solid #eab308;background:rgba(19,32,63,.9);color:#bae6fd;font-size:20px;line-height:1;padding:0;box-shadow:0 3px 14px rgba(0,0,0,.45);touch-action:none;opacity:.95;cursor:pointer;display:grid;place-items:center;overflow:hidden;-webkit-tap-highlight-color:transparent';
  function place(x,y){var W=innerWidth,H=innerHeight;x=Math.max(4,Math.min(W-50,x));y=Math.max(4,Math.min(H-50,y));b.style.left=x+'px';b.style.top=y+'px';b.style.right='auto';b.style.bottom='auto';return {x:x,y:y}}
  place(pos.x!=null?pos.x:innerWidth-50,pos.y!=null?pos.y:Math.round(innerHeight*0.62)-52);
  var tip=null;function say(t){if(tip)tip.remove();tip=document.createElement('div');tip.textContent=t;var r=b.getBoundingClientRect();tip.style.cssText='position:fixed;z-index:2147483001;max-width:230px;background:#0c1f3d;color:#f3d982;border:1px solid #d9a93f;border-radius:11px;padding:7px 11px;font:12px/1.7 Tahoma,sans-serif;direction:rtl;text-align:center;top:'+Math.max(6,r.top-6)+'px;'+(r.left+21<innerWidth/2?'left:'+(r.right+8)+'px':'right:'+(innerWidth-r.left+8)+'px')+';transform:translateY(-100%)';(document.body||document.documentElement).appendChild(tip);var m=tip;setTimeout(function(){try{m.remove()}catch(e){}},3800)}
  var sx=0,sy=0,ox=0,oy=0,moved=false,down=false,txt='',lp=null,armed=0;
  function grab(){var s=selIn(window,0);if(s)return s.slice(0,400);var a=activeWord();if(a)return a;try{var lw=JSON.parse(lg('wf_lastword')||'null');if(lw&&Date.now()-lw.t<60000)return lw.w}catch(e){}return ''}
  b.addEventListener('pointerdown',function(e){down=true;moved=false;sx=e.clientX;sy=e.clientY;var r=b.getBoundingClientRect();ox=r.left;oy=r.top;txt=grab();try{b.setPointerCapture(e.pointerId)}catch(x){}
   lp=setTimeout(function(){if(!moved&&down){down=false;if(confirm('دکمهٔ شناور 🎓 مخفی شود؟ (از تنظیمات صفحهٔ خانم اما دوباره روشن می‌شود)')){ls('hub_emma_fab_hidden','1');b.remove()}}},900)});
  b.addEventListener('pointermove',function(e){if(!down)return;var dx=e.clientX-sx,dy=e.clientY-sy;if(!moved&&Math.abs(dx)+Math.abs(dy)<8)return;moved=true;clearTimeout(lp);place(ox+dx,oy+dy)});
  b.addEventListener('pointerup',function(e){clearTimeout(lp);if(!down)return;down=false;
   if(moved){var r=b.getBoundingClientRect(),W=innerWidth;var p=place(r.left+21<W/2?6:W-48,r.top);ls('hub_emma_fab_v1',JSON.stringify(p));return}
   if(txt){var n=txt.split(/\s+/).length;openEmma([{t:n<=3?'word':'auto',text:txt}]);return}
   if(isHome||Date.now()-armed<4000){armed=0;openEmma();return}
   armed=Date.now();say('اول یک کلمه یا جمله را انتخاب کن (یا روی کلمه بزن)، بعد این دکمه را بزن. برای ورود بدون کلمه، دوباره بزن.')});
  b.addEventListener('pointercancel',function(){down=false;clearTimeout(lp)});
  b.addEventListener('contextmenu',function(e){e.preventDefault()});
  (document.body||document.documentElement).appendChild(b);
  window.addEventListener('resize',function(){var r=b.getBoundingClientRect();place(r.left,r.top)});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',fab);else fab();
}catch(e){}
})();
