// Вход через Twitch на всех страницах
(function(){
if(new URLSearchParams(location.search).has("obs"))return;
var CID="jzr9sz8wky4a5p92owgcswdnsiujyg",BACK="https://shishkidope.github.io/hroniki/",API="https://hroniki-opros.ilyav97.workers.dev";
var get=function(k){try{return localStorage.getItem(k)}catch(e){return null}},set=function(k,v){try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}};
var h=new URLSearchParams(location.hash.slice(1));
if(h.get("access_token")){set("ach_token",h.get("access_token"));var to=get("ach_back")||"achievements.html";set("ach_back",null);history.replaceState(null,"",location.pathname);location.replace(to)}
addEventListener("DOMContentLoaded",async function(){
var box=document.createElement("div");box.id="user";box.style.cssText="display:flex;justify-content:flex-end;align-items:center;gap:8px;padding:8px 16px 0;min-height:40px;max-width:840px;margin:0 auto;box-sizing:border-box";
var btn=document.createElement("button");btn.textContent="Войти через Twitch";btn.style.cssText="font:inherit;font-size:14px;padding:5px 12px;border-radius:8px;border:1px solid #9146ff;background:#9146ff;color:#fff;cursor:pointer";
box.append(btn);document.body.prepend(box);
var token=get("ach_token"),me=null;
var login=function(){set("ach_back",location.href);location.href="https://id.twitch.tv/oauth2/authorize?response_type=token&client_id="+CID+"&redirect_uri="+encodeURIComponent(BACK)+"&scope="};
btn.onclick=function(){if(!me)return login();set("ach_token",null);location.reload()};
if(!token)return;
try{var r=await fetch("https://api.twitch.tv/helix/users",{headers:{Authorization:"Bearer "+token,"Client-Id":CID}});if(r.status==401){set("ach_token",null);return}me=(await r.json()).data[0]}catch(e){return}
if(!me)return;
var av=document.createElement("img");av.src=me.profile_image_url;av.alt="";av.style.cssText="width:30px;height:30px;border-radius:50%";
var nm=document.createElement("span");nm.textContent=me.display_name;
btn.textContent="Выйти";btn.style.background="transparent";btn.style.color="inherit";box.prepend(av,nm);
fetch(API+"/ach/event",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({type:"login"})}).catch(function(){})});
})();
