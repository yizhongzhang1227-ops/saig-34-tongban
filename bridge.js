// Only these application calls are local. Static files are loaded by the browser.
(() => {
  if (window.parent===window || !window.parent.invokeLocal) {location.replace('./');return}
  const load=window.fetch.bind(window);
  const staff=location.pathname.endsWith('/desk.html');
  window.fetch=async function(path,options={}){
    if(typeof path!=='string'||!path.startsWith('/api/'))return load(path,options);
    if(options.signal?.aborted)throw new DOMException('Aborted','AbortError');
    const payload={url:path,body:options.body?JSON.parse(options.body):null,staff,token:new Headers(options.headers).get('X-Guest')||''};
    const {status,body}=await window.parent.invokeLocal(payload);
    return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
  };
  document.addEventListener('DOMContentLoaded',()=>{
    window.parent.document.getElementById('loading').hidden=true;
    document.getElementById('returnGuest')?.addEventListener('click',e=>{e.preventDefault();window.parent.showDesk(false)});
  });
})();
document.addEventListener('click',e=>{
  const link=e.target.closest('a[href^="./?room="]');
  if(link && window.parent!==window){e.preventDefault();window.parent.location.search=new URL(link.href).search}
});
