// Рендер вращающегося 3D-стилбокса (та же модель, что на сайте: steel3d.js) в mp4.
// Нужны: playwright (chromium) и ffmpeg. Модель и three.js берутся из репозитория (steel3d.js, vendor/).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

export const W = 480, H = 640;
const N = 72, FPS = 18; // 72 кадра при 18 к/с = 4 секунды, полный оборот
const ROOT = process.cwd();
const BOX_H = 390;      // высота коробки в кадре, px (ширина = 260)
let CMAP = {};
try { CMAP = JSON.parse(fs.readFileSync(path.join(ROOT, "covers-map.json"), "utf8")); } catch {}
const MIME = { webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", js: "text/javascript", mjs: "text/javascript", html: "text/html" };

const PAGE = (bg) => `<!doctype html><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"/vendor/three.module.min.js","three/addons/environments/RoomEnvironment.js":"/vendor/RoomEnvironment.js"}}</script>
<style>html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:${bg}}
#sh{position:absolute;left:80px;top:530px;width:320px;height:34px;background:radial-gradient(closest-side,rgba(0,0,0,.55),transparent)}
canvas{position:absolute;left:0;top:0;width:${W}px;height:${H}px}</style>
<div id="sh"></div>
<script type="module">
import { createStudio } from "/steel3d.js";
const st = createStudio({ preserve: true });
st.setView(${W * 2}, ${H * 2}, 3 * ${H} / ${BOX_H}, 1);
document.body.appendChild(st.canvas);
let p = null;
window.setup = async (src, bg, grad) => {
  let img = null;
  if (src) { img = new Image(); img.src = src; try { await img.decode(); } catch { img = null; } }
  try { p = st.prepare(img, { bg, grad }); } catch { p = st.prepare(null, { bg, grad }); }
};
window.frame = (a) => st.draw(p, a);
window.ready = true;
</script>`;

// маленький сервер: страница рендера + файлы репозитория (steel3d.js, vendor/, covers/)
function serve(bg) {
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (u === "/__render.html") { res.setHeader("content-type", "text/html; charset=utf-8"); return res.end(PAGE(bg)); }
    const f = path.join(ROOT, u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); }
    res.setHeader("content-type", MIME[path.extname(f).slice(1).toLowerCase()] || "application/octet-stream");
    res.end(fs.readFileSync(f));
  });
  return new Promise((r) => srv.listen(0, "127.0.0.1", () => r(srv)));
}

async function coverSrc(i) {
  if (!i) return "";
  if (/^https?:\/\//i.test(i)) {
    try {
      const r = await fetch(i, { headers: { "user-agent": "Mozilla/5.0 (compatible; hroniki)" }, signal: AbortSignal.timeout(20000) });
      const ct = (r.headers.get("content-type") || "").split(";")[0];
      if (r.ok && ct.startsWith("image/")) return `data:${ct};base64,` + Buffer.from(await r.arrayBuffer()).toString("base64");
    } catch {}
    return ""; // не скачалось: рисуем коробку без обложки
  }
  if (i.startsWith("data:")) return i;
  if (!fs.existsSync(i)) return "";
  const ext = path.extname(i).slice(1).toLowerCase();
  return `data:${MIME[ext] || "image/jpeg"};base64,` + fs.readFileSync(i).toString("base64");
}

export async function openRenderer() {
  const browser = await chromium.launch({
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  });
  return {
    // rec: запись из data.json; bg: цвет фона ролика; out: путь к mp4
    async render(rec, bg, out) {
      const srv = await serve(bg);
      const page = await browser.newPage({ viewport: { width: W, height: H } });
      try {
        await page.goto(`http://127.0.0.1:${srv.address().port}/__render.html`);
        await page.waitForFunction("window.ready === true", null, { timeout: 30000 });
        const c = rec.c && rec.c.length > 1 ? rec.c : ["#3a6a4a", "#10241a"];
        const src = await coverSrc((rec.i && CMAP[rec.i.trim()]) || rec.i);
        await page.evaluate(([s, b, g]) => window.setup(s, b, g), [src, c[1], c]);
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), "box-"));
        for (let k = 0; k < N; k++) {
          await page.evaluate((a) => window.frame(a), 24 + (k * 360) / N);
          await page.screenshot({ path: path.join(dir, String(k).padStart(3, "0") + ".png") });
        }
        execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(dir, "%03d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart", out]);
        fs.rmSync(dir, { recursive: true, force: true });
        return out;
      } finally {
        await page.close();
        srv.close();
      }
    },
    close: () => browser.close(),
  };
}
