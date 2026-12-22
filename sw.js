const V='plan-e6898c51ab';
const CORE=['./','index.html','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','img/bench-a.jpg','img/bench-b.jpg','img/curl-a.jpg','img/curl-b.jpg','img/dbrow-a.jpg','img/dbrow-b.jpg','img/french-a.jpg','img/french-b.jpg','img/frontsquat-a.jpg','img/frontsquat-b.jpg','img/plankdrag-a.jpg','img/plankdrag-b.jpg','img/pullup-a.jpg','img/pullup-b.jpg','img/yraise-a.jpg','img/yraise-b.jpg'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(V).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('index.html'))));
});
