// Скачивает обложки, вставленные ссылками, в covers/ (webp 300 px, как остальные) и пишет covers-map.json:
// { "ссылка": "covers/l_xxxxxxxxxxxx.webp" }. Сайт и ролики Telegram берут локальный файл вместо ссылки.
// В data.json ссылка остаётся как есть. Запуск с --count печатает, сколько ссылок ещё не скачано.
import fs from "node:fs";
import crypto from "node:crypto";

const data = JSON.parse(fs.readFileSync("data.json", "utf8"));
let map = {};
try { map = JSON.parse(fs.readFileSync("covers-map.json", "utf8")); } catch {}

const urls = new Set();
(function walk(n) {
  if (Array.isArray(n)) n.forEach(walk);
  else if (n && typeof n === "object") {
    if (typeof n.t === "string") { if (/^https?:\/\//i.test(n.i || "")) urls.add(n.i.trim()); }
    else Object.values(n).forEach(walk);
  }
})(data);

const todo = [...urls].filter((u) => !map[u] || !fs.existsSync(map[u]));
const stale = Object.keys(map).filter((u) => !urls.has(u));

if (process.argv.includes("--count")) {
  console.log(todo.length + stale.length);
  process.exit(0);
}

const { default: sharp } = await import("sharp");
fs.mkdirSync("covers", { recursive: true });

let failed = 0;
for (const u of todo) {
  try {
    const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0 (compatible; hroniki-covers)" }, signal: AbortSignal.timeout(25000) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 25e6) throw new Error("слишком большой файл");
    const out = await sharp(buf).rotate().resize({ width: 300, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
    const name = "covers/l_" + crypto.createHash("sha1").update(u).digest("hex").slice(0, 12) + ".webp";
    fs.writeFileSync(name, out);
    map[u] = name;
    console.log("ok ", name, Math.round(out.length / 1024) + " КБ", u.slice(0, 70));
  } catch (e) {
    failed++;
    console.log("нет", u.slice(0, 70), "—", e.message);
  }
}
// ссылок в data.json больше нет: убираем из списка и удаляем скачанный нами файл
for (const u of stale) {
  const f = map[u];
  if (f && /^covers\/l_[0-9a-f]{12}\.webp$/.test(f) && fs.existsSync(f)) fs.unlinkSync(f);
  delete map[u];
}
fs.writeFileSync("covers-map.json", JSON.stringify(map, null, 1) + "\n");
console.log(`готово: ${Object.keys(map).length} обложек, не удалось ${failed}`);
