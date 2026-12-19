// Play the original submission video on demand. No new copy or automatic playback.
(() => {
 const dlg=document.getElementById('filmBox'),player=dlg.querySelector('video');
 const trigger=document.getElementById('openFilm');
 trigger.addEventListener('click',()=>{
  if(!player.src)player.src=document.getElementById('filmFile').href;
  dlg.showModal();
 });
 document.getElementById('closeFilm').addEventListener('click',()=>dlg.close());
 dlg.addEventListener('close',()=>{player.pause();trigger.focus()});
})();
