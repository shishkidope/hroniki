/* Серая приписка в карточках хроник */
(function(){
var feed=document.getElementById("feed"),S=null,MIN=1;
if(!window.OPROS_API||!feed)return;
function add(){
  if(!S)return;
  feed.querySelectorAll(".card[data-id]").forEach(function(c){
    if(c.querySelector(".opl"))return;
    var x=find(c.dataset.id);if(!x)return;
    var g=x.k=="games",polls=(x.ds||[]).map(function(d){return d.slice(0,4)}).filter(function(v,i,a){return a.indexOf(v)==i}).concat("all"),t=[];
    polls.forEach(function(y){
      var p=S[(g?"g:":"v:")+y];if(!p||p.total<MIN)return;
      var n=Math.round((p.wins[x.k+":"+x.ts]||0)*100/p.total);
      if(n)t.push(n+"% зрителей считают "+(g?"это прохождение":"этот просмотровый")+" лучшим "+(y=="all"?"за всё время":"в "+y));
    });
    if(!t.length)return;
    var d=document.createElement("div");d.className="opl";d.textContent=t.join("\n");
    d.style.cssText="white-space:pre-line;font-size:12px;color:var(--muted);border-top:1px solid var(--line);margin-top:auto;padding-top:6px";
    var col=c.lastElementChild;col.style.display="flex";col.style.flexDirection="column";
    if(col.lastElementChild)col.lastElementChild.style.marginBottom="8px";
    col.appendChild(d);
  });
}
new MutationObserver(add).observe(feed,{childList:true});
fetch(window.OPROS_API).then(function(r){return r.json()}).then(function(s){S=s;add()}).catch(function(){});
})();
