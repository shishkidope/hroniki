// 3D-стилбокс на карточках сайта. Если WebGL недоступен или обложка по чужой ссылке (нельзя прочитать пиксели),
// карточка остаётся на старой CSS-коробке.
import { createStudio } from "./steel3d.js";

const PAD = 0.1;      // запас вокруг коробки, чтобы поворот не обрезался
const REST = 24;      // угол покоя, как раньше
const feed = document.getElementById("feed");
let studio = null;
try { studio = createStudio(); } catch (e) { console.warn("3D недоступно:", e); }

if (studio) {
  const queue = [];
  let busy = false;
  const io = new IntersectionObserver((es) => {
    es.forEach((e) => {
      const cv = e.target, s = cv.__s3;
      if (!s) return;
      if (e.isIntersecting) { if (!s.ready && !s.fail && !queue.includes(cv)) { queue.push(cv); pump(); } }
      else if (s.ready) { s.canvas.width = 0; s.ready = false; } // далеко за экраном: освобождаем память
    });
  }, { rootMargin: "1200px 0px" });

  const coverImg = (cv) => cv.querySelector(".fr img");
  const bgOf = (cv) => getComputedStyle(cv).getPropertyValue("--c2").trim() || "#14161c";
  const gradOf = (cv) => [getComputedStyle(cv).getPropertyValue("--c1").trim() || "#3a6a4a", bgOf(cv)];

  function size(cv, s) {
    const r = cv.getBoundingClientRect();
    const px = Math.max(160, Math.min(640, Math.round(r.width * (1 + 2 * PAD) * Math.min(window.devicePixelRatio || 1, 3))));
    const h = Math.round(px * 1.5);
    studio.setView(px, h, 3 * (1 + 2 * PAD));
    if (s.canvas.width !== px || s.canvas.height !== h) { s.canvas.width = px; s.canvas.height = h; }
  }
  function paint(cv, p, ang) {
    const s = cv.__s3;
    size(cv, s);
    studio.draw(p, ang);
    const g = s.canvas.getContext("2d");
    g.clearRect(0, 0, s.canvas.width, s.canvas.height);
    g.drawImage(studio.canvas, 0, 0);
    s.ang = ang;
  }
  function prep(cv) {
    const im = coverImg(cv);
    if (!im) return studio.prepare(null, { grad: gradOf(cv) });
    return studio.prepare(im, { bg: bgOf(cv) });
  }

  async function renderStatic(cv) {
    const s = cv.__s3;
    if (!s || !cv.isConnected) return;
    const im = coverImg(cv);
    if (im && !im.complete) { im.addEventListener("load", () => { queue.push(cv); pump(); }, { once: true }); return; }
    if (im && !im.naturalWidth) { s.fail = true; return; }
    let p;
    try { p = prep(cv); } catch (e) { s.fail = true; return; } // чужая обложка: остаётся CSS-коробка
    paint(cv, p, REST);
    studio.release(p);
    s.ready = true;
    cv.classList.add("d3");
  }
  function pump() {
    if (busy) return;
    busy = true;
    requestAnimationFrame(function step() {
      for (let i = 0; i < 3 && queue.length; i++) renderStatic(queue.shift());
      if (queue.length) requestAnimationFrame(step); else busy = false;
    });
  }

  function scan() {
    io.disconnect();
    queue.length = 0;
    feed.querySelectorAll(".cv.st").forEach((cv) => {
      if (!cv.__s3) {
        const canvas = document.createElement("canvas");
        canvas.className = "c3";
        cv.appendChild(canvas);
        cv.__s3 = { canvas, ang: REST, ready: false, fail: false };
      }
      io.observe(cv);
    });
  }
  let t = 0;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(scan, 30); }).observe(feed, { childList: true });
  scan();

  // ---- вращение мышью/пальцем (как раньше: 0.8° на пиксель, потом доводка до ближайшего покоя) ----
  let drag = null, raf = 0;
  feed.addEventListener("pointerdown", (e) => {
    const bx = e.target.closest && e.target.closest(".box");
    const cv = bx && bx.closest(".cv"), s = cv && cv.__s3;
    if (!s || !s.ready) return; // обычная CSS-коробка крутится старым кодом
    e.stopPropagation();
    cancelAnimationFrame(s.anim);
    let p;
    try { p = prep(cv); } catch (err) { return; }
    bx.setPointerCapture(e.pointerId);
    drag = { cv, s, p, x: e.clientX, a: s.ang };
  }, true);
  feed.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const ang = drag.a + (e.clientX - drag.x) * 0.8;
    drag.ang = ang;
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (drag) paint(drag.cv, drag.p, drag.ang); });
  }, true);
  function end() {
    if (!drag) return;
    const { cv, s, p } = drag; drag = null;
    const from = s.ang, to = REST + 360 * Math.round((from - REST) / 360), t0 = performance.now();
    (function anim(now) {
      const k = Math.min(1, (now - t0) / 600), e = 1 - Math.pow(1 - k, 3);
      paint(cv, p, from + (to - from) * e);
      if (k < 1) s.anim = requestAnimationFrame(anim);
      else { s.ang = REST; studio.release(p); }
    })(t0);
  }
  feed.addEventListener("pointerup", end, true);
  feed.addEventListener("pointercancel", end, true);
}
