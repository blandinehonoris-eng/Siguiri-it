const CACHE='siguiri-it-v2-1-4';
const CORE=['./','./index.html','./styles.css','./app.js','./maintenance.js','./roles.js','./reports.js','./reminders.js','./backup.js','./asset-lifecycle.js','./software-licenses.js','./firebase-config.js','./preview-loader.js','./manifest.webmanifest','./desktop.webp','./laptop.webp','./monitor.webp','./printer.webp','./server.webp','./switch.webp','./router.webp','./scanner.webp','./keyboard.webp','./background-it.webp'];
// Seuls ces domaines (bibliothèques versionnées, polices) sont mis en cache. Tout le reste
// (Firestore, Auth, Storage…) passe directement au réseau : ne jamais mettre en cache les données.
const STATIC_HOSTS=['www.gstatic.com','cdn.jsdelivr.net','fonts.googleapis.com','fonts.gstatic.com'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>Promise.all(CORE.map(u=>c.add(u).catch(()=>{})))))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
const store=(req,res)=>{if(res&&(res.ok||res.type==='opaque')){const copy=res.clone();caches.open(CACHE).then(c=>c.put(req,copy)).catch(()=>{})}return res};
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin===self.location.origin){
    // Fichiers de l'application : réseau d'abord (toujours la dernière version), cache en secours hors ligne.
    e.respondWith(fetch(req).then(res=>store(req,res)).catch(()=>caches.match(req).then(m=>m||(req.mode==='navigate'?caches.match('./index.html'):Response.error()))));
  }else if(STATIC_HOSTS.includes(url.hostname)){
    e.respondWith(caches.match(req).then(m=>m||fetch(req).then(res=>store(req,res))));
  }
});
