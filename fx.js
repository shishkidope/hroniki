/* Эффекты карточек: платина, любимое, огонь, вонь (галочки в редакторе) и паутина (сама на дропе) */
(function(){
var st=document.createElement("style");
st.textContent=
'#e_fx{display:flex;flex-wrap:wrap;gap:10px 18px}#e_fx label{display:flex;align-items:center;gap:6px;color:var(--text);font-size:15px}#e_fx input{width:18px;height:18px}'
+'.fxw{position:relative}.fxw.on .card{content-visibility:visible}.fxw>canvas{position:absolute;left:-18px;top:-34px;pointer-events:none;z-index:2}'
+'.fx-plat .card{border-color:#cfd8e6;box-shadow:0 0 6px #cfe0ff55}'
+'.fx-plat.on .card::after{content:"";position:absolute;inset:-1px;border-radius:10px;padding:2px;pointer-events:none;background:linear-gradient(115deg,#8b95a8 0 40%,#fff 50%,#8b95a8 60% 100%) 0 0/300% 100%,#aab;-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;animation:fxgl 4s ease-in-out infinite}'
+'@keyframes fxgl{0%,55%{background-position:100% 0}100%{background-position:0 0}}'
+'.fx-fire .card{border-color:#a34a18}'
+'.fxr{display:flex;flex-direction:column;align-items:flex-end;flex:none}.fxs{display:flex;flex-direction:column;align-items:flex-end;margin-top:4px;font-size:11px;line-height:1.5;color:var(--muted);opacity:.8;white-space:nowrap}'
+'.fx-love.on .card{animation:fxhb 1.3s infinite}'
+'@keyframes fxhb{0%,40%,100%{box-shadow:0 0 0 #ff2d4a00;transform:none}10%,28%{box-shadow:0 0 12px 1px #ff2d4a;transform:scale(1.004)}19%{box-shadow:0 0 6px #ff2d4a88;transform:none}}'
+'.fx-drop.on .card{filter:grayscale(.6) brightness(.85)}';
document.head.appendChild(st);

var NAMES={plat:"🏆 платина",fire:"🔥 круто",love:"❤️ любимое",stink:"💩 говно"};
function status(card,fx){
  var rs=card.querySelector(".rs"),t=Object.keys(NAMES).filter(function(k){return fx.indexOf(k)>=0});
  if(!rs||!t.length)return;
  var col=document.createElement("div"),s=document.createElement("div");col.className="fxr";s.className="fxs";
  t.forEach(function(k){var d=document.createElement("span");d.textContent=NAMES[k];s.appendChild(d)});
  rs.parentNode.insertBefore(col,rs);col.appendChild(rs);col.appendChild(s);
}
var feed=document.getElementById("feed"),list=[],R=Math.random;
function size(o){o.cw=o.w.offsetWidth;o.ch=o.w.firstChild.offsetHeight;o.wh=o.w.offsetHeight;o.done=false}
var io=new IntersectionObserver(function(es){es.forEach(function(e){
  var o=e.target.fxo;if(!o)return;o.v=e.isIntersecting;o.w.classList.toggle("on",o.v);
  if(o.v){size(o);ro.observe(o.w)}else{ro.unobserve(o.w);o.c.width=o.c.height=0;o.p=[]}
})},{rootMargin:"60px"});
var ro=new ResizeObserver(function(es){es.forEach(function(e){if(e.target.fxo&&e.target.fxo.v)size(e.target.fxo)})});
/* готовое свечение искры: рисуется один раз, потом только копируется */
var spark=document.createElement("canvas");spark.width=spark.height=10;
(function(){var g=spark.getContext("2d"),q=g.createRadialGradient(5,5,0,5,5,5);q.addColorStop(0,"rgba(255,120,0,.7)");q.addColorStop(1,"rgba(255,120,0,0)");g.fillStyle=q;g.fillRect(0,0,10,10);g.fillStyle="#ffc85a";g.fillRect(4,4,2,2)})();
function scan(){
  io.disconnect();ro.disconnect();list.forEach(function(o){o.v=false});list=[];
  [].forEach.call(feed.querySelectorAll(".card[data-id]"),function(card){
    var w=card.parentNode;
    if(!w.classList.contains("fxw")){
      var x=find(card.dataset.id);if(!x)return;
      var fx=(x.fx||[]).slice();if(x.drop)fx.push("drop");if(!fx.length)return;
      w=document.createElement("div");w.className="fxw "+fx.map(function(f){return"fx-"+f}).join(" ");
      status(card,fx);card.parentNode.insertBefore(w,card);w.appendChild(card);w.appendChild(document.createElement("canvas"));
      w.fxo={w:w,c:w.lastChild,fx:fx,p:[],v:false};
    }
    list.push(w.fxo);io.observe(w);
  });
}
var mo=new MutationObserver(function(){scan();mo.takeRecords()});
mo.observe(feed,{childList:true});scan();

function draw(o,T){
  var c=o.c,h=o.ch,W=o.cw+36,H=o.wh+52,x=18,y=34,w=W-36,fx=o.fx,i,j;
  if(c.width!=W||c.height!=H){c.width=W;c.height=H}
  var g=c.getContext("2d");g.clearRect(0,0,W,H);
  if(fx.indexOf("fire")>=0){
    var k=.8+.2*Math.sin(T*6)*Math.sin(T*2.3),G=g.createLinearGradient(0,y+h,0,y+h-55);
    G.addColorStop(0,"rgba(255,80,0,"+.4*k+")");G.addColorStop(1,"rgba(255,80,0,0)");g.fillStyle=G;
    var rr=Math.max(0,(parseFloat(getComputedStyle(o.w.firstChild).borderBottomLeftRadius)||10)-1),B=y+h-1;
    g.beginPath();g.moveTo(x+1,y+h-55);g.lineTo(x+w-1,y+h-55);g.arcTo(x+w-1,B,x+1,B,rr);g.arcTo(x+1,B,x+1,y+h-55,rr);g.closePath();g.fill();
    if(R()<.6)o.p.push({x:x+R()*w,y:y+h,l:1,v:.8+R()*1.6,j:R()*9});
    g.globalCompositeOperation="lighter";
    o.p=o.p.filter(function(p){p.l-=.012;p.y-=p.v;p.x+=Math.sin(T*3+p.j)*.7;if(p.l<=0)return false;
      g.globalAlpha=p.l;g.drawImage(spark,p.x-5,p.y-5);return true});
    g.globalCompositeOperation="source-over";g.globalAlpha=1;
  }
  if(fx.indexOf("stink")>=0){
    g.lineCap="round";g.lineWidth=3;
    for(j=0;j<3;j++){var ph=(T*.35+j/3)%1,X=x+w*(j+.5)/3,Y=y+30-ph*50;g.strokeStyle="rgba(150,190,50,"+Math.max(0,Math.sin(ph*3.14))*.5+")";g.beginPath();for(var s=0;s<30;s+=3)g.lineTo(X+Math.sin(s/5+T*3+j)*6,Y-s);g.stroke()}
    for(j=0;j<3;j++){var a=T*(1+j%3*.4)*(j%2?1:-1)+j*2.1,fX=x+w/2+Math.cos(a)*(w/2+4)*(.75+.25*Math.sin(T*.7+j))+Math.sin(T*13+j)*3,fY=y+h/2+Math.sin(a*1.3)*(h/2+14)+Math.cos(T*17+j)*3,fl=Math.sin(T*60+j)*1.5;
      g.fillStyle="rgba(220,235,255,.65)";[-1,1].forEach(function(z){g.beginPath();g.ellipse(fX+z*4,fY-3+fl,4,2.2,z*.6,0,7);g.fill()});
      g.fillStyle="#050505";g.strokeStyle="#9a9";g.lineWidth=1;g.beginPath();g.ellipse(fX,fY,3,4.2,0,0,7);g.fill();g.stroke()}
  }
  if(fx.indexOf("drop")>=0){
    g.save();g.translate(x+w,y);g.scale(-1,1);var col=getComputedStyle(o.w.firstChild).color;g.globalAlpha=.45;g.strokeStyle=col;g.lineWidth=.8;
    var A=[0,.33,.62,.95,1.25,1.57];
    A.forEach(function(a){g.beginPath();g.moveTo(0,0);g.lineTo(Math.cos(a)*72,Math.sin(a)*72);g.stroke()});
    for(var r=15;r<=66;r+=13){g.beginPath();A.forEach(function(a,i){var px=Math.cos(a)*r,py=Math.sin(a)*r;if(!i)g.moveTo(px,py);else{var m=(a+A[i-1])/2;g.quadraticCurveTo(Math.cos(m)*r*.82,Math.sin(m)*r*.82,px,py)}});g.stroke()}
    g.restore();g.fillStyle=col;g.globalAlpha=.3;
    for(i=0;i<22;i++)g.fillRect(x+(i*97%w)+Math.sin(i)*4,y+((i*53)%h),1.6,1.6);
    g.globalAlpha=1;
  }
}
/* 30 кадров в секунду и только то, что на экране */
var last=0;
(function loop(t){requestAnimationFrame(loop);t=t||0;if(t-last<32)return;last=t;list.forEach(function(o){if(!o.v)return;var moving=o.fx.indexOf("fire")>=0||o.fx.indexOf("stink")>=0;if(!moving&&o.done)return;if(!o.fx.some(function(f){return f=="fire"||f=="stink"||f=="drop"}))return;draw(o,t/1000);o.done=true})})();
})();
