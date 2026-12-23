/* Фон карточки: видео, картинка или гифка. Поля записи: bg (путь или ссылка), bgo (видимость, %) */
var BGLOCAL={};
(function(){
var st=document.createElement("style");
st.textContent=
'.card{isolation:isolate}.cbg{position:absolute;inset:0;z-index:-1;overflow:hidden;border-radius:inherit;pointer-events:none}'
+'.cbg>*{width:100%;height:100%;object-fit:cover;display:block}';
document.head.appendChild(st);
var feed=document.getElementById("feed");
function isVid(s){return /^data:video|\.(mp4|webm|mov|m4v)($|[?#])/i.test(s)}
/* видео грузится и играет только пока карточка на экране */
var io=new IntersectionObserver(function(es){es.forEach(function(e){
  var v=e.target.firstChild;
  if(e.isIntersecting){if(!v.getAttribute("src"))v.src=v.dataset.src;var p=v.play();if(p)p.catch(function(){})}else v.pause();
})},{rootMargin:"100px"});
function scan(){
  io.disconnect();
  [].forEach.call(feed.querySelectorAll(".card[data-id]"),function(card){
    var x=find(card.dataset.id);if(!x||!x.bg)return;
    var b=card.querySelector(".cbg");
    if(!b){
      var src=BGLOCAL[x.bg]||x.bg,m;
      b=document.createElement("div");b.className="cbg";b.style.opacity=(x.bgo||35)/100;
      if(isVid(src)){m=document.createElement("video");m.muted=true;m.loop=true;m.playsInline=true;m.preload="none";m.dataset.src=src}
      else{m=document.createElement("img");m.loading="lazy";m.alt="";m.src=src}
      b.appendChild(m);card.insertBefore(b,card.firstChild);
    }
    if(b.firstChild.tagName=="VIDEO")io.observe(b);
  });
}
new MutationObserver(scan).observe(feed,{childList:true});scan();

/* подготовка файла из редактора: уменьшить и размыть прямо в браузере */
function read(blob){return new Promise(function(ok,no){var r=new FileReader();r.onload=function(){ok(r.result)};r.onerror=no;r.readAsDataURL(blob)})}
function paint(g,src,w,h){if("filter" in g)g.filter="blur(1px)";g.drawImage(src,-6,-6,w+12,h+12)}
function canvas(sw,sh){var k=Math.min(1,960/sw),c=document.createElement("canvas");c.width=Math.round(sw*k/2)*2;c.height=Math.round(sh*k/2)*2;return c}
function image(f){return new Promise(function(ok,no){var u=URL.createObjectURL(f),im=new Image();
  im.onload=function(){var c=canvas(im.width,im.height);paint(c.getContext("2d"),im,c.width,c.height);URL.revokeObjectURL(u);ok(c.toDataURL("image/jpeg",.85))};
  im.onerror=function(){no(new Error("картинка не открылась"))};im.src=u})}
function video(f){return new Promise(function(ok,no){
  if(!window.MediaRecorder)return no(new Error("браузер не умеет сжимать видео"));
  var v=document.createElement("video"),u=URL.createObjectURL(f);v.muted=true;v.playsInline=true;v.src=u;
  v.onerror=function(){no(new Error("видео не открылось"))};
  v.onloadeddata=function(){
    var c=canvas(v.videoWidth,v.videoHeight),g=c.getContext("2d");paint(g,v,c.width,c.height);
    var type=["video/mp4;codecs=avc1","video/mp4","video/webm;codecs=vp9","video/webm"].filter(function(t){return MediaRecorder.isTypeSupported(t)})[0];
    var rec=new MediaRecorder(c.captureStream(24),{mimeType:type,videoBitsPerSecond:1800000}),parts=[],on=true;
    rec.ondataavailable=function(e){parts.push(e.data)};
    rec.onstop=function(){URL.revokeObjectURL(u);read(new Blob(parts,{type:type.split(";")[0]})).then(ok,no)};
    function stop(){if(!on)return;on=false;v.pause();rec.stop()}
    function frame(){if(!on)return;paint(g,v,c.width,c.height);requestAnimationFrame(frame)}
    v.onended=stop;setTimeout(stop,21000);
    v.play().then(function(){rec.start();frame()},no);
  };
})}
window.bgPrepare=function(f){
  if(f.type=="image/gif"){if(f.size>3e6)return Promise.reject(new Error("гифка больше 3 МБ, лучше залей как видео"));return read(f)}
  return f.type.indexOf("video/")==0?video(f):image(f);
};
})();
