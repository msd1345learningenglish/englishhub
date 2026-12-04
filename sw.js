/* English Hub service worker v2 — (a) injects hub-core.js into the five app pages without editing them,
   (b) network-first with offline fallback. On any error it falls back to a plain network fetch. */
var PAGES='hub-pages-v2',TAG='<script src="hub-core.js?v=2"></script>';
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
async function page(req,u){
 var cache=await caches.open(PAGES),skipInject=/(^|\/)index\.html$/.test(u.pathname)||/\/$/.test(u.pathname),r=null;
 try{r=await net(req,8000)}catch(e){r=null}
 if(r&&r.ok){try{cache.put(u.origin+u.pathname,r.clone())}catch(e){}
  var ct=r.headers.get('content-type')||'';return(skipInject||!/html/i.test(ct)||!r.body)?r:inject(r)}
 var hit=await cache.match(u.origin+u.pathname);
 if(hit){var ct2=hit.headers.get('content-type')||'';return(skipInject||!/html/i.test(ct2)||!hit.body)?hit:inject(hit)}
 return r||fetch(req)}
async function core(req,u){var cache=await caches.open(PAGES);
 try{var r=await net(req,6000);if(r&&r.ok){cache.put(u.origin+u.pathname,r.clone());return r}}catch(e){}
 var hit=await cache.match(u.origin+u.pathname);return hit||fetch(req)}
self.addEventListener('fetch',function(e){var r=e.request;if(r.method!=='GET')return;var u;try{u=new URL(r.url)}catch(x){return}
 if(u.origin!==self.location.origin||/[?&]nosw=1/.test(u.search))return;
 if(r.mode==='navigate'&&/\.html$|\/$/.test(u.pathname)){e.respondWith(page(r,u).catch(function(){return fetch(r)}));return}
 if(/\/hub-core\.js$/.test(u.pathname)){e.respondWith(core(r,u).catch(function(){return fetch(r)}))}});
