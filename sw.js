// Strona bez internetu: ostatnia wersja plików strony i obejrzane zdjęcia zostają w pamięci przeglądarki.
// Przepisy zapamiętuje cloud.js. Zapytań do bazy i logowania ten plik nie rusza.
const PAGE='strona-1',PHOTOS='zdjecia-1',HOME=new URL('./',self.location).href,WAIT=4000,MAX_PHOTOS=200;
const get=(url,o)=>fetch(url,{cache:'no-cache',...o}).then(r=>{if(!r.ok)throw new Error(url+': '+r.status);return r});
// Pliki, których używa dana wersja strony: z atrybutów src i href oraz czcionki z url(…).
const files=html=>[...new Set([...html.matchAll(/(?:\b(?:src|href)="|url\()([\w./-]+(?:\?v=\d+)?)["\)]/g)].map(m=>new URL(m[1],HOME).href))].filter(u=>u.startsWith(HOME)&&u!=HOME);
// Najpierw brakujące pliki, na końcu sama strona, więc w pamięci zawsze jest komplet jednej wersji.
async function keep(res){const c=await caches.open(PAGE),html=await res.clone().text(),old=await c.match(HOME);if(old&&await old.text()==html)return;
 const need=files(html),have=new Set((await c.keys()).map(r=>r.url));
 await Promise.all(need.filter(u=>!have.has(u)).map(async u=>c.put(u,await get(u))));
 await c.put(HOME,res);for(const u of have)if(u!=HOME&&!need.includes(u))await c.delete(u)}
addEventListener('install',e=>e.waitUntil(get(HOME).then(keep).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(/^(strona|zdjecia)-/.test(k)&&k!=PAGE&&k!=PHOTOS)await caches.delete(k);await clients.claim()})()));
// Strona: najpierw z internetu. Gdy go nie ma albo milczy, z pamięci.
async function page(e){const net=get(HOME),late=new Promise(ok=>setTimeout(ok,WAIT));e.waitUntil(net.then(r=>keep(r.clone())).catch(()=>{}));
 const saved=async()=>(await caches.open(PAGE)).match(HOME);
 try{const r=await Promise.race([net.then(r=>r.clone()),late]);if(r)return r}catch(x){return await saved()||Response.error()}
 return await saved()||net.then(r=>r.clone())}
// Pliki strony mają numer wersji w adresie, więc te z pamięci są aktualne. W tle i tak je odświeżamy.
async function file(e){const c=await caches.open(PAGE),hit=await c.match(e.request.url);if(!hit)return fetch(e.request);
 if(/\?v=|config\.js/.test(e.request.url))e.waitUntil(get(e.request.url).then(r=>c.put(e.request.url,r)).catch(()=>{}));return hit}
// Zdjęcie pod daną nazwą nigdy się nie zmienia.
async function photo(e){const c=await caches.open(PHOTOS),url=e.request.url,hit=await c.match(url);if(hit)return hit;
 try{const r=await fetch(url,{mode:'cors',credentials:'omit'});
  if(r.ok)e.waitUntil(c.put(url,r.clone()).then(async()=>{const k=await c.keys();for(const x of k.slice(0,Math.max(0,k.length-MAX_PHOTOS)))await c.delete(x)}).catch(()=>{}));return r}
 catch(x){return fetch(e.request)}}
addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url);if(q.method!='GET')return;
 if(q.mode=='navigate'){if(u.origin+u.pathname==HOME||u.origin+u.pathname==HOME+'index.html')e.respondWith(page(e));return}
 if(u.href.startsWith(HOME))e.respondWith(file(e));
 else if(q.destination=='image'&&u.pathname.startsWith('/storage/v1/object/public/photos/'))e.respondWith(photo(e))});
