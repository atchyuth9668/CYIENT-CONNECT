// Only public, non-sensitive files are cached. Never cache authenticated pages,
// API responses, credentials or school/student information.
const CACHE_NAME='cyient-connect-shell-v4'
const ASSETS=['/manifest.json','/cyails-icon-192.png','/cyails-icon-512.png','/offline.html']
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE_NAME).then(c=>c.addAll(ASSETS))))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('cyient-')&&k!==CACHE_NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return
 const url=new URL(e.request.url)
 if(url.origin!==self.location.origin)return
 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.match('/offline.html')));return}
 if(ASSETS.includes(url.pathname))e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))
})
