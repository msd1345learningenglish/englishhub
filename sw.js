/* English Hub service worker v4.1 (+ cache-first for wfb-*.js shared files, offline) — (a) injects hub-core.js into the app pages without editing them,
   (b) app pages: ALWAYS network-first (a conditional check: 304 = no download, new files are used at once); the cache is only an offline fallback; hub (index) and hub-core.js are network-first too. On any error it falls back to a plain network fetch. */
var PAGES='hub-pages-v3',TAG='<script src="hub-core.js?v=2"></script>';
self.addEventListener('install',function(e){self.skipWaiting()});
self.addEventListener('activate',function(e){e.waitUntil((async function(){try{var ks=await caches.keys();for(var i=0;i<ks.length;i++)if(/^hub-pages-/.test(ks[i])&&ks[i]!==PAGES)await caches.delete(ks[i])}catch(x){}await self.clients.claim()})())});
function cat(a,b){var c=new Uint8Array(a.length+b.length);c.set(a,0);c.set(b,a.length);return c}
function findHead(buf){var n=buf.length-5;for(var i=0;i<n;i++){if(buf[i]===60&&(buf[i+1]|32)===104&&(buf[i+2]|32)===101&&(buf[i+3]|32)===97&&(buf[i+4]|32)===100){var c=buf[i+5];if(c===62||c===32||c===10||c===13||c===9){for(var j=i+5;j<buf.length;j++)if(buf[j]===62)return j+1;return -1}}}return -1}
function inject(resp){
 var reader=resp.body.getReader(),tag=new TextEncoder().encode(TAG),buf=new Uint8Array(0),injected=false;
 var stream=new ReadableStream({
  async pull(ctrl){
   if(injected){var r=await reader.read();if(r.done){ctrl.close();return}ctrl.enqueue(r.value);return}
   while(!injected){var r2=await reader.read();if(r2.value)buf=cat(buf,r2.value);
    var at=findHead(buf);
    if(at>=0){ctrl.enqueue(cat(cat(buf.subarray(0,at),tag),buf.subarray(at)));buf=null;injected=true;break}
    if(r2.done||buf.length>400000){ctrl.enqueue(buf);buf=null;injected=true;if(r2.done)ctrl.close();break}}},
  cancel:function(){try{reader.cancel()}catch(e){}}});
 var h=new Headers(resp.headers);h.delete('content-length');h.delete('content-encoding');
 return new Response(stream,{status:resp.status,statusText:resp.statusText,headers:h})}
async function net(req,ms){var c=new AbortController(),t=setTimeout(function(){c.abort()},ms);try{return await fetch(req,{signal:c.signal})}finally{clearTimeout(t)}}
function out(r,skip){var ct=r.headers.get('content-type')||'';return(skip||!/html/i.test(ct)||!r.body)?r:inject(r)}
async function tell(u){try{var cs=await self.clients.matchAll({type:'window'});cs.forEach(function(c){c.postMessage({hubUpdated:u.pathname})})}catch(e){}}
async function refresh(cache,key,u,old){
 try{var h={};var et=old&&old.headers.get('etag'),lm=old&&old.headers.get('last-modified');if(et)h['If-None-Match']=et;else if(lm)h['If-Modified-Since']=lm;
  var r=await fetch(u.href,{headers:h,cache:'no-store'});
  if(r.status===304||!r.ok)return;
  await cache.put(key,r.clone());if(old){await new Promise(function(z){setTimeout(z,2500)});await tell(u)}}catch(e){}}
async function page(e,req,u){
 var cache=await caches.open(PAGES),key=u.origin+u.pathname,skipInject=/(^|\/)index\.html$/.test(u.pathname)||/\/$/.test(u.pathname),r=null;
 try{r=await net(new Request(req,{cache:'no-cache'}),25000)}catch(x){r=null}
 if(r&&r.ok){try{cache.put(key,r.clone())}catch(x){}return out(r,skipInject)}
 var hit=await cache.match(key);
 if(hit)return out(hit,skipInject);
 return r||fetch(req)}
async function core(req,u){var cache=await caches.open(PAGES);
 try{var r=await net(req,6000);if(r&&r.ok){cache.put(u.origin+u.pathname,r.clone());return r}}catch(e){}
 var hit=await cache.match(u.origin+u.pathname);return hit||fetch(req)}
async function asset(req,u){var c=await caches.open('hub-assets-v1'),hit=await c.match(req.url);if(hit)return hit;var r=await fetch(req);if(r&&r.ok){try{c.put(req.url,r.clone())}catch(x){}}return r}
self.addEventListener('fetch',function(e){var r=e.request;if(r.method!=='GET')return;var u;try{u=new URL(r.url)}catch(x){return}
 if(u.origin!==self.location.origin||/[?&]nosw=1/.test(u.search))return;
 if(r.mode==='navigate'&&/\.html$|\/$/.test(u.pathname)){e.respondWith(page(e,r,u).catch(function(){return fetch(r)}));return}
 if(/\/wfb-[^/]+\.js$/.test(u.pathname)){e.respondWith(asset(r,u).catch(function(){return fetch(r)}));return}
 if(/\/hub-core\.js$/.test(u.pathname)){e.respondWith(core(r,u).catch(function(){return fetch(r)}))}});
