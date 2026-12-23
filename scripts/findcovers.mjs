// Карточкам без обложки ищет вертикальную картинку (Steam для игр, Кинопоиск для фильмов и аниме),
// режет под бокс 2:3, кладёт в covers/ и прописывает в data.json. С --count печатает, сколько карточек без обложки.
import fs from "node:fs";
import crypto from "node:crypto";
import { norm, pickSteam, pickKp } from "./ratings.mjs";

const KP = process.env.KP_TOKEN || "";
const data = JSON.parse(fs.readFileSync("data.json", "utf8"));
let ratings = {};
try { ratings = JSON.parse(fs.readFileSync("ratings.json", "utf8")); } catch {}
const todo = ["games", "movies", "anime"].flatMap((k) => (data[k] || []).filter((x) => !(x.i || "").trim()).map((x) => ({ k, x })));
if (process.argv.includes("--count")) { console.log(todo.length); process.exit(0); }

const UA = { "user-agent": "Mozilla/5.0 (compatible; hroniki-covers)" };
const get = (url, headers = {}) => fetch(url, { headers: { ...UA, ...headers }, signal: AbortSignal.timeout(25000) });
async function json(url, headers) {
  const r = await get(url, headers);
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
async function image(url) {
  const r = await get(url);
  return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
}
async function steam(x) {
  let id = typeof x.xid === "number" ? x.xid : ratings.steam?.[x.t]?.id;
  if (!id) {
    const j = await json("https://store.steampowered.com/api/storesearch/?l=english&cc=us&term=" + encodeURIComponent(norm(x.t)));
    id = pickSteam(x.t, j.items || [])?.id;
  }
  if (!id) return null;
  const old = await image(`https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/library_600x900_2x.jpg`);
  if (old) return old;
  // у новых игр адрес обложки другой, спрашиваем его у Steam
  const q = JSON.stringify({ ids: [{ appid: id }], context: { language: "english", country_code: "US" }, data_request: { include_assets: true } });
  const a = (await json("https://api.steampowered.com/IStoreBrowseService/GetItems/v1?input_json=" + encodeURIComponent(q))).response?.store_items?.[0]?.assets;
  const file = a?.library_capsule_2x || a?.library_capsule;
  return file ? image("https://shared.akamai.steamstatic.com/store_item_assets/" + a.asset_url_format.replace("${FILENAME}", file)) : null;
}
async function kp(x) {
  if (!KP) return null;
  const h = { "X-API-KEY": KP };
  const doc = typeof x.xid === "number"
    ? await json("https://api.kinopoisk.dev/v1.4/movie/" + x.xid, h)
    : pickKp(x.t, (await json("https://api.kinopoisk.dev/v1.4/movie/search?page=1&limit=8&query=" + encodeURIComponent(norm(x.t)), h)).docs || []);
  const url = doc?.poster?.url || doc?.poster?.previewUrl;
  return url ? image(url) : null;
}

let found = 0;
const sharp = todo.length ? (await import("sharp")).default : null;
fs.mkdirSync("covers", { recursive: true });
for (const { k, x } of todo) {
  try {
    if (x.xid === "-") continue; // «-» в поле агрегатора: эту запись не искать
    const buf = await (k === "games" ? steam(x) : kp(x));
    if (!buf) { console.log("не нашёл:", x.t); continue; }
    const out = await sharp(buf).resize(300, 450, { fit: "cover" }).webp({ quality: 80 }).toBuffer();
    x.i = "covers/a_" + crypto.createHash("sha1").update(k + x.t).digest("hex").slice(0, 12) + ".webp";
    fs.writeFileSync(x.i, out);
    found++;
    console.log("ок:", x.t);
  } catch (e) {
    console.log("ошибка:", x.t, "—", e.message);
  }
}
if (found) fs.writeFileSync("data.json", JSON.stringify(data));
console.log(`готово: ${found} из ${todo.length}`);
