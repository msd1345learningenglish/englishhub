/* HUBCORE v1 — shared by all five apps (same origin). Voice layer, dictionary audio cache, backup/restore, self-test, PDF studio launcher. */
(function(){
if(window.__HUBCORE)return;
var VER='1.5',LS=null;try{LS=window.localStorage}catch(e){}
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
  var d=e.data;if(!d||!d.hubUpdated||document.getElementById('hubUpd'))return;
  var b=document.createElement('div');b.id='hubUpd';
  b.style.cssText='position:fixed;left:12px;right:12px;bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:2147483646;background:#162550;color:#f4e3b0;border:1px solid #d9a93f;border-radius:14px;padding:11px 14px;font:600 13px/1.6 system-ui,Tahoma,sans-serif;direction:rtl;display:flex;gap:10px;align-items:center;box-shadow:0 8px 28px rgba(0,0,0,.5)';
  b.innerHTML='<span style="flex:1">نسخهٔ جدید این صفحه آماده شد.</span>';
  var r=document.createElement('button');r.textContent='بارگذاری';r.style.cssText='background:#d9a93f;color:#0a1030;border:0;border-radius:9px;padding:7px 12px;font:700 13px system-ui';r.onclick=function(){location.reload()};
  var x=document.createElement('button');x.textContent='✕';x.style.cssText='background:none;border:0;color:#f4e3b0;font-size:16px;padding:4px 8px';x.onclick=function(){b.remove()};
  b.appendChild(r);b.appendChild(x);(document.body||document.documentElement).appendChild(b)})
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
