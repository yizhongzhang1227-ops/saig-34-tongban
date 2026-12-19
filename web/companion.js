"use strict";
const phone = document.documentElement.dataset.phone === "true";
let handsetTicket="", handsetRoom="demo", connecting=false;
if(phone){
  try{
    handsetTicket=sessionStorage.getItem("tb34.ticket")||"";
    handsetRoom=sessionStorage.getItem("tb34.room")==="system"?"system":"demo";
  }catch{}
}
function resetTicket(){
  try{sessionStorage.removeItem("tb34.ticket");sessionStorage.removeItem("tb34.room")}catch{}
  handsetTicket="";
  handsetRoom="demo";
}
async function requestAPI(path,opts={}){
  const headers={...opts.headers};
  if(phone&&handsetTicket)headers["X-Device"]=handsetTicket;
  const res=await fetch(path,{...opts,headers,cache:"no-store",redirect:"error"});
  if(phone&&res.status===401){
    resetTicket();window.speechSynthesis?.cancel();
    state=null;panel.close();showPairForm("配对已失效，请向电脑重新获取配对码。");
    throw Error("unpaired");
  }
  return res;
}
async function postJson(path,obj,timeout=8000){
 const res=await requestAPI(path,{method:"POST",headers:{"Content-Type":"application/json","X-Tongban":"34"},signal:AbortSignal.timeout(timeout),body:JSON.stringify(obj)});
 const data=await res.json();
 if(!res.ok)throw new Error(data.error||"请求失败，请稍后再试。");
 return data;
}
const themeButton=()=>btn("theme",'<span>外观</span>',"Palette","appearance",'aria-label="外观"');
function showPairForm(message=""){
  if(!phone)return;
  $("#bar").innerHTML=`<div class="wrap between joinBar"><a class="brand" href="/"><img src="/mark.svg" width="41" alt="">同班</a><div class="row">${btn("big","大字","","","aria-pressed="+big)}${themeButton()}</div></div>`;
  $("#footer").innerHTML="";
  $("#notice").textContent="";
  document.title="配对手机 · 同班";
  main.innerHTML=`<section class="join card">
    <div class="joinArt"><img src="/cafe.svg" alt=""></div>
    <div class="joinContent">${pill("员工端 · 本地网络")}<h1>连接咖啡厅</h1>
    <p>在电脑上选好员工，点「手机扫码」生成一次性配对码。</p>
    <form id="pairForm"><label for="pairNumber">8 位配对码</label>
    <input id="pairNumber" inputmode="numeric" autocomplete="off" maxlength="8" required pattern="[0-9]{8}" placeholder="输入电脑显示的数字">
    <button class="primary" type="submit">${icon("Laptop")}配对并进入</button></form>
    <p id="joinError" role="alert"></p><small>只在可信的同一 Wi-Fi 下使用。此演示通过局域网 HTTP 连接，请勿输入真实个人信息。</small></div></section>`;
  $("#joinError").textContent=message;
  $("#pairForm").onsubmit=async e=>{
    e.preventDefault();if(connecting)return;connecting=true;
    try{
      const data=await postJson("/api/pair",{code:$("#pairNumber").value.trim()});
      handsetTicket=data.token;
      try{sessionStorage.setItem("tb34.ticket",data.token);sessionStorage.setItem("tb34.room",data.room)}catch{}
      setRoom(data.room);
      $("#pairNumber").value="";
      page="home";day=-1;
      history.replaceState(null,"","/#home");
      await load(true);
    }catch(error){if($("#joinError"))$("#joinError").textContent=error.message}
    finally{connecting=false}
  };
}
async function devices(){
  modal("手机扫码",'<div id="deviceBox"><p>正在检查本机入口…</p></div>');
  const box=$("#deviceBox");
  try{
    const res=await requestAPI("/api/devices");
    if(!res.ok)throw Error();
    const data=await res.json();
    if(!panel.open||!box.isConnected)return;
    if(!data.url){box.innerHTML='<p>当前没有可用手机入口。请检查电脑的 Wi-Fi 和手机端口，连接可信私网后重启同班。</p>';return}
    box.innerHTML=`<p>让手机连接同一 Wi-Fi 后扫码，再输入一次性配对码。</p>
    <div class="qrBlock"><canvas id="pairQr" role="img" aria-label="手机入口二维码"></canvas><a id="lanAddress" target="_blank" rel="noreferrer"></a></div>
    <div class="pairMeta"><b>${me().name} · ${demo?"演练时间":"系统时间"}</b>${pill("只开放本人工作台")}</div>
    <div id="pairSecret" role="status"></div><div class="row">${btn("issue","生成配对码","Laptop","primary")}${btn("revoke","撤销全部配对","X","line")}</div>
    <p><span id="connections"></span> · 码限用一次，5 分钟内有效。会话 2 小时后失效。</p>
    <small>二维码只含网址。仅在可信同网演示，HTTP 未加密。管理、全店快进和切换身份仅在电脑上使用。</small>`;
    renderQR($("#pairQr"),data.url);
    $("#lanAddress").textContent=data.url;$("#lanAddress").href=data.url;
    $("#connections").textContent="已配对 "+data.count+" 台";
  }catch{box.textContent="暂时无法读取手机入口，请确认本机服务已更新并启动。"}
}
async function pairAction(key){
  if(key==="devices")return devices();
  if(key==="disconnect"){
    try{await postJson("/api/logout",{})}catch{}
    resetTicket();location.replace("/");return;
  }
  if(key==="deviceInfo")return modal("手机工作台",`<p>已绑定 ${me().name} · ${demo?"演练时间":"系统时间"}。更换员工需重新配对。退出不会停止上岗计时。</p>${btn("disconnect","退出此手机","X","line")}`);
  if(key==="revoke")return confirmBox("撤销全部配对？","所有已连手机会失去访问权，未使用的配对码也会作废。工时继续记录。","确认撤销","revokeNow");
  if(key==="issue"||key==="revokeNow"){
    try{
      const data=await postJson("/api/devices?room="+room,{action:key==="issue"?"issue":"revoke",id:user});
      if(key==="revokeNow"){panel.close();return notify("已撤销全部手机配对。")}
      if($("#pairSecret")&&panel.open){
        $("#pairSecret").textContent=data.code;
        $('[data-act="issue"]').textContent="换一个码";
        $("#connections").textContent="已配对 "+data.count+" 台";
      }
    }catch{notify("暂时无法更新配对，请稍后重试。")}
  }
}
