const V='plan-217c8fbd81';
const CORE=['./','index.html','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','img/bench.webp','img/birddog.webp','img/bulgarian.webp','img/cardio.webp','img/curl.webp','img/dbrow.webp','img/deadbug.webp','img/dips.webp','img/fly.webp','img/french.webp','img/frontsquat.webp','img/hack.webp','img/incline.webp','img/jacks.webp','img/kbcarry.webp','img/landmine.webp','img/lateral.webp','img/legcurl.webp','img/legraise.webp','img/machrow.webp','img/n9090.webp','img/pallof.webp','img/plankdrag.webp','img/pulldown.webp','img/pullup.webp','img/scap.webp','img/sledPull.webp','img/sledPush.webp','img/yraise.webp'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(V).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('index.html'))));
});
