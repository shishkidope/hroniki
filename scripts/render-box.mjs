// Рендер вращающейся 3D-коробки (та же вёрстка, что на сайте) в mp4.
// Нужны: playwright (chromium) и ffmpeg.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

export const W = 480, H = 640;
const N = 72, FPS = 18; // 72 кадра при 18 к/с = 4 секунды, полный оборот

const CSS = `
html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:var(--bg)}
.sh{position:absolute;left:80px;top:530px;width:320px;height:34px;background:radial-gradient(closest-side,rgba(0,0,0,.55),transparent)}
.cv{--w:260px;--d:24px;position:absolute;left:110px;top:120px;width:var(--w);height:calc(var(--w)*1.5)}
.box{width:100%;height:100%;perspective:1500px}
.b{position:relative;width:100%;height:100%;transform-style:preserve-3d}
.f{position:absolute;backface-visibility:hidden}
.fr{inset:0;transform:translateZ(calc(var(--d)/2));border-radius:2px 4px 4px 2px;overflow:hidden;background:linear-gradient(160deg,var(--c1),var(--c2));box-shadow:inset 3px 0 0 rgba(255,255,255,.2)}
.fr.im{background:var(--c2)}
.fr::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(105deg,transparent 38%,rgba(255,255,255,.34) 48%,rgba(255,255,255,.1) 54%,transparent 64%);background-size:300% 100%;background-position:var(--sx,62%) 0}
.fr img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.bk{inset:0;transform:rotateY(180deg) translateZ(calc(var(--d)/2));background:#2a2d34;overflow:hidden;border-radius:4px 2px 2px 4px}
.bk::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(105deg,transparent 38%,rgba(255,255,255,.34) 48%,rgba(255,255,255,.1) 54%,transparent 64%);background-size:300% 100%;background-position:calc(100% - var(--sx,62%)) 0}
.bk img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;filter:brightness(.9)}
.sp,.rt{top:0;height:100%;width:var(--d);left:calc(50% - var(--d)/2)}
.sp{transform:rotateY(-90deg) translateZ(calc(var(--w)/2));background:linear-gradient(180deg,rgba(255,255,255,.28),transparent 30%,rgba(0,0,0,.28)),linear-gradient(90deg,#8a909b,#e4e7ec 40%,#a3a9b4 62%,#6b7079);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}
.rt{transform:rotateY(90deg) translateZ(calc(var(--w)/2));background:linear-gradient(180deg,rgba(255,255,255,.28),transparent 30%,rgba(0,0,0,.28)),linear-gradient(90deg,#6b7079,#a3a9b4 38%,#e4e7ec 60%,#8a909b);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}
.st{--r:calc(var(--w)*.02);--sc:var(--c1)}
.st .fr,.st .bk,.st .sl{border-radius:var(--r)}
.st .fr{box-shadow:inset 0 0 0 1px rgba(255,255,255,.28),inset 0 0 8px rgba(255,255,255,.08)}
.st .bk{background:var(--c2);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)}
.st .sp,.st .rt{top:calc(var(--r)*.5);height:calc(100% - var(--r));background:linear-gradient(180deg,rgba(255,255,255,.22),transparent 28%,rgba(0,0,0,.3)),color-mix(in srgb,var(--sc) 85%,#000);box-shadow:none}
.st .sp{transform:rotateY(-90deg) translateZ(calc(var(--w)/2 - .5px))}
.st .rt{transform:rotateY(90deg) translateZ(calc(var(--w)/2 - .5px))}
.st .sl{inset:0;backface-visibility:visible;transform:translateZ(calc(var(--d)*var(--z)));background:var(--sc);background:linear-gradient(180deg,rgba(255,255,255,.22),transparent 28%,rgba(0,0,0,.3)),color-mix(in srgb,var(--sc) calc(var(--m)*100%),#000)}
`;

const SL = 14; // слоёв в боковой грани стилбокса
function slices() {
  let h = "";
  for (let q = 0; q < SL; q++) h += `<div class="f sl" style="--z:${(q / (SL - 1) - 0.5).toFixed(3)};--m:${(((0.55 + 0.6 * Math.sin((Math.PI * (q + 0.5)) / SL)) * 0.95) / 1.1).toFixed(3)}"></div>`;
  return h;
}
// основной цвет обложки: корзины по оттенку, вес = насыщенность * яркость (как на сайте)
const DOMC = `function domc(im){try{var c=document.createElement("canvas");c.width=c.height=32;var g=c.getContext("2d");g.drawImage(im,0,0,32,32);var d=g.getImageData(0,0,32,32).data,B=[],i,k;for(i=0;i<12;i++)B.push([0,0,0,0]);for(i=0;i<d.length;i+=4){if(d[i+3]<128)continue;var r=d[i],gg=d[i+1],b=d[i+2],mx=Math.max(r,gg,b),mn=Math.min(r,gg,b),h=0;if(mx!=mn)h=mx==r?((gg-b)/(mx-mn)+6)%6:mx==gg?(b-r)/(mx-mn)+2:(r-gg)/(mx-mn)+4;var w=(mx?(mx-mn)/mx:0)*mx/255+.02;k=Math.floor(h*2)%12;B[k][0]+=r*w;B[k][1]+=gg*w;B[k][2]+=b*w;B[k][3]+=w}var best=B[0];B.forEach(function(a){if(a[3]>best[3])best=a});if(!best[3])return null;return"rgb("+Math.round(best[0]/best[3])+","+Math.round(best[1]/best[3])+","+Math.round(best[2]/best[3])+")"}catch(e){return null}}`;

const MIME = { webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif" };
async function coverSrc(i) {
  if (!i) return "";
  if (/^https?:\/\//i.test(i)) {
    try {
      const r = await fetch(i, { headers: { "user-agent": "Mozilla/5.0 (compatible; hroniki)" }, signal: AbortSignal.timeout(20000) });
      const ct = (r.headers.get("content-type") || "").split(";")[0];
      if (r.ok && ct.startsWith("image/")) return `data:${ct};base64,` + Buffer.from(await r.arrayBuffer()).toString("base64");
    } catch {}
    return i; // не скачалось: пусть попробует браузер (цвет корешка тогда запасной)
  }
  if (i.startsWith("data:")) return i;
  if (!fs.existsSync(i)) return "";
  const ext = path.extname(i).slice(1).toLowerCase();
  return `data:${MIME[ext] || "image/jpeg"};base64,` + fs.readFileSync(i).toString("base64");
}
const attr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

export async function openRenderer() {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  return {
    // rec: запись из data.json; bg: цвет фона; out: путь к mp4
    async render(rec, bg, out) {
      const src = await coverSrc(rec.i);
      const c = rec.c && rec.c.length > 1 ? rec.c : ["#3a6a4a", "#10241a"];
      const st = true; // стилбокс, как на сайте
      const img = src ? `<img src="${attr(src)}" alt="">` : "";
      await page.setContent(
        `<!doctype html><meta charset="utf-8"><style>${CSS}</style>` +
          `<body style="--bg:${bg}"><div class="sh"></div>` +
          `<div class="cv${st ? " st" : ""}" style="--c1:${c[0]};--c2:${c[1]}"><div class="box"><div class="b" id="b">` +
          `${st ? slices() : ""}<div class="f fr${src ? " im" : ""}">${img}</div><div class="f sp"></div><div class="f bk">${img}</div><div class="f rt"></div>` +
          `</div></div></div>` +
          `<script>function set(a){var b=document.getElementById("b");b.style.transform="rotateY("+a+"deg)";b.style.setProperty("--sx",(50-Math.sin((a-24)*Math.PI/180)*60)+"%")}set(24)</script>`
      );
      if (src) {
        const ok = await page.evaluate(
          () =>
            Promise.race([
              Promise.all([...document.images].map((i) => (i.complete ? 1 : new Promise((r) => { i.onload = i.onerror = r; })))).then(() => [...document.images].every((i) => i.naturalWidth > 0)),
              new Promise((r) => setTimeout(() => r(false), 15000)),
            ])
        );
        if (!ok) {
          console.log("  обложка не загрузилась, рисую коробку без неё");
          await page.evaluate(() => { document.querySelectorAll("img").forEach((i) => i.remove()); document.querySelector(".fr").classList.remove("im"); });
        }
      }
      if (st && src) {
        await page.addScriptTag({ content: DOMC });
        const col = await page.evaluate(() => { const i = document.querySelector(".fr img"); return i ? domc(i) : null; });
        if (col) await page.evaluate((c) => document.querySelector(".cv").style.setProperty("--sc", c), col);
      }
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "box-"));
      for (let k = 0; k < N; k++) {
        await page.evaluate((a) => set(a), 24 + (k * 360) / N);
        await page.screenshot({ path: path.join(dir, String(k).padStart(3, "0") + ".png") });
      }
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(dir, "%03d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart", out]);
      fs.rmSync(dir, { recursive: true, force: true });
      return out;
    },
    close: () => browser.close(),
  };
}
