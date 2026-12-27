// Вход через Twitch на всех страницах
(function(){
if(new URLSearchParams(location.search).has("obs"))return;
// место под вход занимаем сразу, чтобы меню не прыгало
var st=document.createElement("style");st.textContent="body{padding-top:calc(50px + env(safe-area-inset-top,0px))!important;position:relative}h1{view-transition-name:hdr-title}.sub{view-transition-name:hdr-sub}nav{view-transition-name:hdr-nav}#user{view-transition-name:hdr-user}::view-transition-old(hdr-title),::view-transition-old(hdr-sub),::view-transition-old(hdr-nav),::view-transition-old(hdr-user){display:none}::view-transition-new(hdr-title),::view-transition-new(hdr-sub),::view-transition-new(hdr-nav),::view-transition-new(hdr-user){animation:none;mix-blend-mode:normal}#user{position:absolute;top:env(safe-area-inset-top,0px);left:0;right:0;height:50px;z-index:5}";document.head.appendChild(st);
var CID="jzr9sz8wky4a5p92owgcswdnsiujyg",BACK="https://shishkidope.github.io/hroniki/",API="https://hroniki-opros.ilyav97.workers.dev";
var get=function(k){try{return localStorage.getItem(k)}catch(e){return null}},set=function(k,v){try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}};
var h=new URLSearchParams(location.hash.slice(1));
if(h.get("access_token")){set("ach_token",h.get("access_token"));var to=get("ach_back")||"achievements.html";set("ach_back",null);history.replaceState(null,"",location.pathname);location.replace(to)}
var sent={},pend=function(){try{return JSON.parse(get("ach_pend"))||[]}catch(e){return []}};
var post=function(b){var t=get("ach_token");if(!t){set("ach_pend",JSON.stringify(pend().filter(function(x){return JSON.stringify(x)!=JSON.stringify(b)}).concat([b])));return}
var k=JSON.stringify(b);if(sent[k])return;sent[k]=1;
fetch(API+"/ach/event",{method:"POST",keepalive:true,headers:{Authorization:"Bearer "+t,"Content-Type":"application/json"},body:k}).then(function(r){if(!r.ok)delete sent[k];else check()}).catch(function(){delete sent[k]})};
// всплывашка на сайте
var queue=[],showing=false,checking=false;
var next=function(){if(showing||!queue.length||!document.body)return;showing=true;var a=queue.shift(),r=[["Обычная","#8b93a7"],["Редкая","#4a9dff"],["Эпическая","#9b7bff"],["Легендарная","#ffc83d"]][a.rarity]||["","#8b93a7"];
var d=document.createElement("a");d.href="achievements.html";d.setAttribute("role","status");
d.style.cssText="position:fixed;right:16px;bottom:16px;z-index:9999;display:flex;gap:12px;align-items:center;max-width:calc(100vw - 32px);box-sizing:border-box;padding:12px 16px;border-radius:12px;background:#12161f;color:#eef0f5;text-decoration:none;box-shadow:0 8px 30px #000a;border:3px solid "+r[1]+";transform:translateY(150%);transition:transform .4s";
var i=document.createElement(a.img?"img":"span");if(a.img){i.src=a.img;i.alt=""}else i.textContent=a.icon;i.style.cssText="width:48px;height:48px;border-radius:10px;object-fit:cover;font-size:36px;line-height:48px;text-align:center;flex:none";
var t=document.createElement("span"),h=document.createElement("small"),n=document.createElement("b");h.textContent="Получено достижение · "+r[0];h.style.cssText="display:block;color:"+r[1];n.textContent=a.name;t.append(h,n);d.append(i,t);document.body.append(d);
requestAnimationFrame(function(){requestAnimationFrame(function(){d.style.transform="none"})});
setTimeout(function(){d.style.transform="translateY(150%)";setTimeout(function(){d.remove();showing=false;next()},500)},6000)};
var check=function(){var t=get("ach_token");if(!t||checking||document.hidden)return;checking=true;
fetch(API+"/ach/mine",{headers:{Authorization:"Bearer "+t}}).then(function(r){return r.ok?r.json():null}).then(function(d){checking=false;if(!d)return;
var key="ach_seen_"+d.uid,seen=null;try{seen=JSON.parse(get(key))}catch(e){}
d.list.forEach(function(a){var fresh=seen?seen.indexOf(a.id+a.at)<0:Date.now()-Date.parse(a.at.replace(" ","T")+"Z")<300000;if(fresh)queue.push(a)});
set(key,JSON.stringify(d.list.map(function(a){return a.id+a.at})));next()}).catch(function(){checking=false})};
setInterval(check,30000);addEventListener("visibilitychange",check);addEventListener("DOMContentLoaded",check);
window.achEvent=function(type,x){post(Object.assign({type:type},x))};
// плейлист под игрой
["click","auxclick"].forEach(function(n){addEventListener(n,function(e){if(e.target.closest&&e.target.closest(".cl a"))achEvent("playlist")},true)});
// стилбокс: три оборота (поворот = сдвиг * 0.8)
var spin=null,turned=0;
addEventListener("pointerdown",function(e){spin=e.target.closest&&e.target.closest(".box")?e.clientX:null},true);
addEventListener("pointermove",function(e){if(spin===null)return;turned+=Math.abs(e.clientX-spin)*.8;spin=e.clientX;if(turned>=1080)achEvent("spin")},true);
["pointerup","pointercancel"].forEach(function(n){addEventListener(n,function(){spin=null},true)});
// Археолог: долистал вкладку «Игры» до последней карточки (без поиска)
addEventListener("scroll",function(){if(location.hash!=="#games")return;var q=document.querySelector("input[type=search],input[placeholder^='Поиск']");if(q&&q.value)return;
var c=document.querySelectorAll(".box"),l=c[c.length-1];if(l&&l.getBoundingClientRect().top<innerHeight)achEvent("archive")},{passive:true});
// Летописец: открыл итоги всех годов
if(/itogi/.test(location.pathname)){var years=function(){return Array.prototype.filter.call(document.querySelectorAll("button"),function(b){return /^20\d\d$/.test(b.textContent.trim())})};
var seen=function(y){var a;try{a=JSON.parse(get("ach_years"))||[]}catch(e){a=[]}if(y&&a.indexOf(y)<0){a.push(y);set("ach_years",JSON.stringify(a))}var all=years();if(all.length&&all.every(function(b){return a.indexOf(b.textContent.trim())>=0}))achEvent("years")};
addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("button");if(b&&/^20\d\d$/.test(b.textContent.trim()))seen(b.textContent.trim())},true);
addEventListener("load",function(){setTimeout(function(){var s=years().filter(function(b){return b.getAttribute("aria-selected")==="true"||b.getAttribute("aria-pressed")==="true"||/\b(on|active|sel|pri)\b/.test(b.className)})[0];if(s)seen(s.textContent.trim())},800)})}
var cached=null;try{cached=JSON.parse(get("ach_me"))}catch(e){}
var mount=async function(){
var box=document.createElement("div");box.id="user";box.style.cssText="display:flex;justify-content:flex-end;align-items:center;gap:8px;padding:8px 16px 0;min-height:40px;max-width:840px;margin:0 auto;box-sizing:border-box";
var btn=document.createElement("button"),av=document.createElement("img"),nm=document.createElement("span");
btn.style.cssText="font:14px/1.3 system-ui,sans-serif;padding:5px 12px;border-radius:8px;border:1px solid #9146ff;cursor:pointer";
av.alt="";av.style.cssText="width:30px;height:30px;border-radius:50%";nm.style.cssText="font:16px/1.3 system-ui,sans-serif";
box.append(av,nm,btn);document.body.prepend(box);
var token=get("ach_token"),me=null;
var show=function(u){av.hidden=nm.hidden=!u;if(u){av.src=u.profile_image_url;nm.textContent=u.display_name}btn.textContent=u?"Выйти":"Войти через Twitch";btn.style.background=u?"transparent":"#9146ff";btn.style.color=u?"inherit":"#fff"};
var forget=function(){set("ach_token",null);set("ach_me",null)};
var login=function(){set("ach_back",location.href);location.href="https://id.twitch.tv/oauth2/authorize?response_type=token&client_id="+CID+"&redirect_uri="+encodeURIComponent(BACK)+"&scope="};
me=token?cached:null;show(me);
btn.onclick=function(){if(!me)return login();forget();location.reload()};
if(!token)return;
try{var r=await fetch("https://api.twitch.tv/helix/users",{headers:{Authorization:"Bearer "+token,"Client-Id":CID}});if(r.status==401){forget();me=null;show(me);return}var u=(await r.json()).data[0]}catch(e){return}
if(!u)return;
me=u;set("ach_me",JSON.stringify({display_name:u.display_name,profile_image_url:u.profile_image_url}));show(me);
post({type:"login"});pend().forEach(post);set("ach_pend",null)};
if(document.body)mount();else new MutationObserver(function(_,o){if(document.body){o.disconnect();mount()}}).observe(document.documentElement,{childList:true});
})();
