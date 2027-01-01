const CACHE='nova-shell-v2'
const files=['./','./index.html','./app.mjs','./brain.mjs','./database.mjs','./vendor/sql-wasm.js','./vendor/sql-wasm.wasm','./model.mjs','./styles.css','./app.webmanifest','./assets/icons.js','./assets/Inter_400Regular.ttf','./assets/Inter_700Bold.ttf','./assets/ridge.webp','./assets/nova.svg','./assets/icon192.png','./assets/icon512.png']
const safe=new Set(files.map(a=>new URL(a,self.registration.scope).href))
self.addEventListener('install',event=>event.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(files);await self.skipWaiting()})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith('nova-shell-')&&name!==CACHE)await caches.delete(name);await self.clients.claim()})()))
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||!safe.has(event.request.url))return
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE)
  try{
   const response=await fetch(event.request)
   if(response.ok&&!response.redirected)await cache.put(event.request,response.clone())
   return response
  }catch{
   return await cache.match(event.request)||Response.error()
  }
 })())
})
