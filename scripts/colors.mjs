// Считает основной цвет обложек, лежащих по внешним ссылкам (браузер не может прочитать их пиксели),
// и пишет в colors.json: { "ссылка": "rgb(r,g,b)" }. Локальные обложки (covers/) сайт считает сам.
// Запуск с --count печатает, сколько ссылок ещё без цвета.
import fs from "node:fs";

const data = JSON.parse(fs.readFileSync("data.json", "utf8"));
let colors = {};
let mapped = {};
try { mapped = JSON.parse(fs.readFileSync("covers-map.json", "utf8")); } catch {}
try { colors = JSON.parse(fs.readFileSync("colors.json", "utf8")); } catch {}

const urls = new Set();
(function walk(n) {
  if (Array.isArray(n)) n.forEach(walk);
  else if (n && typeof n === "object") {
    if (typeof n.t === "string") { if (/^https?:\/\//i.test(n.i || "") && !mapped[n.i.trim()]) urls.add(n.i.trim()); }
    else Object.values(n).forEach(walk);
  }
})(data);

const todo = [...urls].filter((u) => !colors[u]);
const stale = Object.keys(colors).filter((u) => !urls.has(u));

if (process.argv.includes("--count")) {
  console.log(todo.length + stale.length);
  process.exit(0);
}

const { default: sharp } = await import("sharp");

// тот же алгоритм, что на сайте: 12 корзин по оттенку, вес = насыщенность * яркость
function dominant(d) {
  const B = Array.from({ length: 12 }, () => [0, 0, 0, 0]);
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    let h = 0;
    if (mx !== mn) h = mx === r ? ((g - b) / (mx - mn) + 6) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4;
    const w = (mx ? (mx - mn) / mx : 0) * (mx / 255) + 0.02;
    const k = Math.floor(h * 2) % 12;
    B[k][0] += r * w; B[k][1] += g * w; B[k][2] += b * w; B[k][3] += w;
  }
  const best = B.reduce((a, c) => (c[3] > a[3] ? c : a));
  if (!best[3]) return null;
  return `rgb(${Math.round(best[0] / best[3])},${Math.round(best[1] / best[3])},${Math.round(best[2] / best[3])})`;
}

let failed = 0;
for (const u of todo) {
  try {
    const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0 (compatible; hroniki-colors)" }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 20e6) throw new Error("слишком большой файл");
    const raw = await sharp(buf).resize(32, 32, { fit: "fill" }).ensureAlpha().raw().toBuffer();
    const c = dominant(raw);
    if (!c) throw new Error("нет цвета");
    colors[u] = c;
    console.log("ok ", c, u.slice(0, 80));
  } catch (e) {
    failed++;
    console.log("нет", u.slice(0, 80), "—", e.message);
  }
}
stale.forEach((u) => delete colors[u]);
fs.writeFileSync("colors.json", JSON.stringify(colors, null, 1) + "\n");
console.log(`готово: ${Object.keys(colors).length} цветов, не удалось ${failed}`);
