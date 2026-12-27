// Инерция и увеличение боксов. Отдаём старым обработчикам «виртуальный» палец.
(function(){
var s=null,raf=0;
var speed=function(q,now){var r=q.filter(function(p){return now-p[0]<120});if(r.length<2)return 0;return (r[r.length-1][1]-r[0][1])/Math.max(16,r[r.length-1][0]-r[0][0])*16.7};
var send=function(t){s.el.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:s.id,clientX:s.x0+s.total,clientY:s.y}))};
var finish=function(){cancelAnimationFrame(raf);if(s){send("pointerup");s=null}};
var coast=function(){var a=s.total*.8,home=360*Math.round(a/360);a+=s.v;s.v*=.992;
if(Math.abs(s.v)<1.2)a+=(home-a)*.018*(1-Math.abs(s.v)/1.2);
if(Math.abs(s.v)<.05&&Math.abs(home-a)<.3){s.total=home/.8;send("pointermove");return finish()}
s.total=a/.8;send("pointermove");raf=requestAnimationFrame(coast)};
addEventListener("pointerdown",function(e){if(!e.isTrusted)return;var el=e.target.closest&&e.target.closest(".box");if(!el){finish();return}
if(e.pointerType==="mouse"&&e.button!==0){e.stopImmediatePropagation();return}
if(s&&s.el===el){cancelAnimationFrame(raf);e.stopImmediatePropagation();s.old=s.v;try{el.setPointerCapture(e.pointerId)}catch(x){}}
else{finish();s={el:el,id:e.pointerId,x0:e.clientX,y:e.clientY,total:0,old:0}}
s.real=e.pointerId;s.down=true;s.x=e.clientX;s.v=0;s.moved=false;s.q=[[e.timeStamp,e.clientX]]},true);
addEventListener("pointermove",function(e){if(!e.isTrusted||!s)return;
if(!s.down){if(s.el.contains(e.target))e.stopImmediatePropagation();return}
if(e.pointerId!==s.real)return;
if(e.pointerType==="mouse"&&!(e.buttons&1)){release(e,false);return}var d=e.clientX-s.x;if(!s.moved&&Math.abs(d)<5)return;e.stopImmediatePropagation();
s.moved=true;s.x=e.clientX;s.total+=d;s.q.push([e.timeStamp,e.clientX]);if(s.q.length>40)s.q.shift();send("pointermove")},true);
var release=function(e,canTap){e.stopImmediatePropagation();s.down=false;
if(!s.moved){var el=s.el,tap=canTap&&!s.old;finish();if(tap)setTimeout(function(){zoom(el)});return}
s.v=Math.max(-40,Math.min(40,speed(s.q,e.timeStamp)*1.3));if(s.v*s.old>0)s.v=Math.max(-60,Math.min(60,s.v+s.old));coast()};
var up=function(e){if(!e.isTrusted||!s||!s.down||e.pointerId!==s.real)return;release(e,e.type==="pointerup")};
addEventListener("pointerup",up,true);addEventListener("pointercancel",up,true);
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
