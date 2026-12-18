// Service worker: aplikacja działa offline. Po aktualizacji plików zmień VERSION.
const VERSION='ca-pop-1.2.3';
const SHELL=['./','index.html','app.js','manifest.webmanifest','vendor/pdfmake.min.js','vendor/vfs_fonts.js','icons/icon-192.png','icons/icon-512.png','art.js','art2.js','art3.js','vin.js','drp.js','vendor/zxing_reader.js','vendor/zxing_reader.wasm','nex.js','sil.js','syl_sedan.png','syl_hatch.png','syl_kombi.png','syl_suv.png','syl_van.png','syl_coupe.png','icons/baner.jpg','icons/logo.jpg','icons/start.jpg'];
// biblioteka do odczytu PDF NexPTG z CDN – pobierana przy instalacji (bez blokowania), potem z pamięci
const CDN=['https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js','https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(SHELL).then(()=>Promise.allSettled(CDN.map(u=>fetch(u,{mode:'cors'}).then(r=>{if(r.ok)return c.put(u,r)})))).then(()=>self.skipWaiting())))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
  if(CDN.includes(u.href)){e.respondWith(caches.match(u.href).then(m=>m||fetch(r).then(res=>{const cp=res.clone();caches.open(VERSION).then(c=>c.put(u.href,cp));return res})));return}
  if(u.origin!==location.origin)return;
  // najpierw sieć dla strony i app.js (szybkie aktualizacje), cache gdy offline; reszta z cache
  const fresh=r.mode==='navigate'||u.pathname.endsWith('app.js');
  if(fresh){e.respondWith(fetch(r).then(res=>{const cp=res.clone();caches.open(VERSION).then(c=>c.put(r,cp));return res}).catch(()=>caches.match(r).then(m=>m||caches.match('index.html'))));return}
  e.respondWith(caches.match(r).then(m=>m||fetch(r)))});
