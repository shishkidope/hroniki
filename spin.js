// Кручение боксов с инерцией и увеличение по нажатию
(function(){
window.boxSpin=function(e,box,rest,paint,end){
if(e.pointerType==="mouse"&&e.button!==0)return;
var s=box.__sp||(box.__sp={a:rest,v:0});cancelAnimationFrame(s.raf);if(s.off)s.off();
var old=s.v,id=e.pointerId,x=e.clientX,moved=false,q=[[e.timeStamp,x]];s.v=0;
try{box.setPointerCapture(id)}catch(err){}
var done=function(){s.a=rest;s.v=0;paint(rest);end()};
var coast=function(){if(!box.isConnected)return done();
var home=rest+360*Math.round((s.a-rest)/360);s.a+=s.v;s.v*=.992;
if(Math.abs(s.v)<1.2)s.a+=(home-s.a)*.018*(1-Math.abs(s.v)/1.2);
if(Math.abs(s.v)<.05&&Math.abs(home-s.a)<.3)return done();
paint(s.a);s.raf=requestAnimationFrame(coast)};
var move=function(ev){if(ev.pointerId!==id)return;
if(ev.pointerType==="mouse"&&!(ev.buttons&1))return up(ev);
if(!moved&&Math.abs(ev.clientX-x)<5)return;
moved=true;s.a+=(ev.clientX-x)*.8;x=ev.clientX;q.push([ev.timeStamp,x]);if(q.length>40)q.shift();paint(s.a)};
var up=function(ev){if(ev.pointerId!==id)return;s.off();
if(!moved){var tap=ev.type==="pointerup"&&!old;done();if(tap)setTimeout(function(){zoom(box)});return}
var r=q.filter(function(p){return ev.timeStamp-p[0]<120});
var v=r.length<2?0:(r[r.length-1][1]-r[0][1])/Math.max(16,r[r.length-1][0]-r[0][0])*16.7*1.3;
v=Math.max(-40,Math.min(40,v));if(v*old>0)v=Math.max(-60,Math.min(60,v+old));s.v=v;coast()};
var ev=["pointerup","pointercancel","lostpointercapture"];
s.off=function(){box.removeEventListener("pointermove",move);ev.forEach(function(t){box.removeEventListener(t,up)});s.off=null};
box.addEventListener("pointermove",move);ev.forEach(function(t){box.addEventListener(t,up)})};
addEventListener("dragstart",function(e){if(e.target.closest&&e.target.closest(".box"))e.preventDefault()},true);
// увеличение: копия карточки внутри ленты, чтобы работали те же рельеф и блик
function zoom(el){var cv=el.closest(".cv"),feed=document.getElementById("feed");if(!cv||!feed||/opros/.test(location.pathname)||el.closest("#zoom"))return;
var z=document.createElement("div");z.id="zoom";z.style.cssText="position:fixed;inset:0;z-index:999;background:#000e;display:flex;flex-direction:column;align-items:center;justify-content:center;content-visibility:visible";
var w=cv.offsetWidth,h=cv.offsetHeight,k=Math.min(innerWidth*.6/w,innerHeight*.65/h,3.5);
var holder=document.createElement("div");holder.style.cssText="width:"+w+"px;height:"+h+"px;zoom:"+k;
var c=cv.cloneNode(true);c.querySelectorAll("canvas").forEach(function(n){n.remove()});c.classList.remove("d3");c.querySelectorAll("img").forEach(function(i){i.loading="eager"});holder.append(c);
var b=document.createElement("button");b.textContent="Закрыть";b.style.cssText="margin-top:28px;font:inherit;padding:8px 18px;border-radius:8px;border:1px solid #444;background:#12161f;color:#eef0f5;cursor:pointer";
var close=function(){finish();z.remove();removeEventListener("keydown",key)},key=function(e){if(e.key==="Escape")close()};
window.achEvent&&achEvent("zoom");
b.onclick=close;z.onclick=function(e){if(e.target===z)close();e.stopPropagation()};addEventListener("keydown",key);z.append(holder,b);feed.append(z)}
})();
