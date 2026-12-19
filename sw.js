// Only public, versioned game assets. Never preload a game or store saves.
importScripts('./asset-versions.js');
const base=self.registration.scope;
const cacheName='arcade-media-v1:'+base;
const ttl=30*24*60*60*1000;
const files=new Map(Object.entries(assetVersions).map(([file,version])=>{
  const url=new URL(file,base).href;
  return [url,url+'?asset='+version];
}));
const pending=new Map();
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>{
  event.waitUntil(Promise.all([self.clients.claim(),prune().catch(()=>{})]));
});
async function prune(){
  const cache=await caches.open(cacheName);
  const valid=new Set(files.values());
  for(const entry of await cache.keys()){
    if(!valid.has(entry.url))await cache.delete(entry);
  }
}

// Serve single byte ranges from the same complete copy used for audio replay.
// Pass through probes, partial seeks and unusual ranges on a cold cache.
function rangeResponse(data,headers,start,end){
  const size=data.byteLength;
  end=Math.min(end??size-1,size-1);
  if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
  const h=new Headers(headers);
  h.set('Accept-Ranges','bytes');
  h.set('Content-Range','bytes '+start+'-'+end+'/'+size);
  h.set('Content-Length',end-start+1);
  return new Response(data.slice(start,end+1),{status:206,headers:h});
}

async function lookup(request,key,range){
  let cache;
  try{
    cache=await caches.open(cacheName);
    const hit=await cache.match(key);
    if(hit && Date.now()-Number(hit.headers.get('X-Arcade-Saved'))<ttl){
      return range?rangeResponse(await hit.arrayBuffer(),hit.headers,...range):hit;
    }
  }catch{/* Storage may be disabled. */}
  if(!cache || (range && (range[0]!==0 || range[1]!=null)))return fetch(request);

  // One network transfer even when several models refer to a shared buffer.
  if(!pending.has(key)){
    const task=(async()=>{
      const response=await fetch(key,{cache:'no-store',credentials:'omit'});
      if(response.status!==200 || response.redirected ||
         /text\/html/i.test(response.headers.get('Content-Type')||''))return null;
      const data=await response.arrayBuffer();
      const headers=new Headers(response.headers);
      headers.delete('Content-Encoding');
      headers.delete('Content-Range');
      headers.set('Content-Length',data.byteLength);
      if(/no-store|private/i.test(headers.get('Cache-Control')||''))return {data,headers};
      headers.set('X-Arcade-Saved',Date.now());
      // Keep serving the download if storage quota is exhausted.
      try{await cache.put(key,new Response(data,{headers}));}catch{}
      return {data,headers};
    })().finally(()=>pending.delete(key));
    pending.set(key,task);
  }
  const result=await pending.get(key).catch(()=>null);
  if(!result)return fetch(request);
  const {data,headers}=result;
  return range?rangeResponse(data,headers,...range):new Response(data,{headers});
}

self.addEventListener('fetch',event=>{
  const r=event.request,key=files.get(r.url);
  if(!key || r.method!=='GET' || r.mode==='navigate' || r.headers.has('Authorization'))return;
  const raw=r.headers.get('Range');
  const match=raw && /^bytes=(\d+)-(\d*)$/.exec(raw);
  if(raw && (!match || r.headers.has('If-Range')))return;
  const range=match?[Number(match[1]),match[2]?Number(match[2]):null]:null;
  event.respondWith(lookup(r,key,range));
});
