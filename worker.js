const modules=["planner", "service", "insights", "clockwork", "browser_api"],useDB=true;
// A single dispatch queue backs both views. All business operations stay in this tab.
const root = new URL('./runtime/', self.location.href).href;
let py, storeEnabled=false;
const save=populate=>new Promise((yes,no)=>py.FS.syncfs(populate,err=>err?no(err):yes()));
const progress=message=>postMessage({message});
async function start(){
  importScripts(root+'pyodide.js');
  const files=Promise.all(modules.map(async name=>{
    const r=await fetch('core/'+name+'.py');
    if(!r.ok)throw new Error(name+' missing');
    return [name,await r.text()];
  }));
  py=await loadPyodide({indexURL:root});
  progress('正在准备业务模块…');
  for(const [name,source] of await files)py.FS.writeFile(name+'.py',source);
  if(useDB){
    await py.loadPackage('sqlite3');
    py.FS.mkdir('/workstore');
    try{
      py.FS.mount(py.FS.filesystems.IDBFS,{},'/workstore');
      await save(true);
      storeEnabled=true;
    }catch(e){console.warn('Session storage only') }
    py.runPython("import os\nos.environ['TONGBAN_DB']='/workstore/schedule.sqlite3'");
  }
  py.runPython('from browser_api import request');
  postMessage({ready:true,ephemeral:useDB&&!storeEnabled});
}
let queue=Promise.resolve();
self.onmessage=({data:{id,payload}})=>{
  queue=queue.then(async()=>{
    try{
      py.globals.set('raw_request',JSON.stringify(payload));
      const [status,body]=JSON.parse(py.runPython('request(raw_request)'));
      if(storeEnabled && payload.url.startsWith('/api/state') && (payload.body || body.rev===1)){
        try{await save(false)}catch{storeEnabled=false;postMessage({ephemeral:true})}
      }
      postMessage({id,status,body});
    }catch(e){console.error(e);postMessage({id,status:500,body:{error:'本地运行异常，请重载后重试。'}})}
  });
};
start().catch(e=>{console.error(e);postMessage({failed:true})});
