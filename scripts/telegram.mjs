// Отправка записей из data.json в Telegram-канал.
// Берёт записи с полем tg (метка «постить»), которых ещё нет в telegram.json,
// шлёт ролик с вращающейся коробкой + подпись, пишет номер сообщения в telegram.json.
// Секреты: TG_BOT_TOKEN, TG_CHAT_ID. Запуск с --count просто печатает число записей в очереди.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TOKEN = process.env.TG_BOT_TOKEN;
const CHAT = process.env.TG_CHAT_ID;
const API = process.env.TG_API || "https://api.telegram.org";
const DATA = "data.json";
const STATE = "telegram.json";
const CAP = 1024; // лимит подписи к медиа
const MAX = 4096; // лимит обычного сообщения

let state = { sent: {} };
try { state = JSON.parse(fs.readFileSync(STATE, "utf8")); } catch {}
state.sent = state.sent || {};

const data = JSON.parse(fs.readFileSync(DATA, "utf8"));
const recs = [];
(function walk(n, sec) {
  if (Array.isArray(n)) n.forEach((v) => walk(v, sec));
  else if (n && typeof n === "object") {
    if (typeof n.t === "string") { n._k = sec; recs.push(n); }
    else for (const [k, v] of Object.entries(n)) walk(v, k);
  }
})(data);
const queue = recs.filter((x) => x.tg && !state.sent[String(x.tg)]).sort((a, b) => (a.ts || 0) - (b.ts || 0));

if (process.argv.includes("--count")) {
  console.log(queue.length);
  process.exit(0);
}
if (!queue.length) {
  console.log("Очередь пуста");
  process.exit(0);
}
if (!TOKEN || !CHAT) {
  console.error("Нет секретов TG_BOT_TOKEN / TG_CHAT_ID");
  process.exit(1);
}

let BG = "#0b0e14";
try {
  const s = JSON.parse(fs.readFileSync("settings.json", "utf8"));
  if (s.site && /^#[0-9a-f]{6}$/i.test(s.site.bg || "")) BG = s.site.bg;
} catch {}

// ---------- HTML редактора -> HTML Телеграма ----------
const ENT = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const dec = (s) =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, e) => {
    if (e[0] === "#") {
      const c = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return c ? String.fromCodePoint(c) : "";
    }
    return ENT[e.toLowerCase()] ?? all;
  });
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Оформление в Телеграме фиксированное: из редактора берём только текст,
// весь жирный/курсив/цвет из Хроник отбрасываем.
const vis = (h) => dec(h.replace(/<[^>]*>/g, "")).length;
const plain = (html) =>
  dec((html || "").replace(/<br\s*\/?>|<\/(div|p|li)>/gi, "\n").replace(/<[^>]*>/g, ""))
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

function build(x, limit) {
  const head = ["<b>" + esc(dec(x.t)) + "</b>"]; // название: всегда жирным
  const ev = plain(x.ev);
  if (ev) head.push("<i>" + esc(ev) + "</i>"); // доп. строка: всегда курсивом
  const rate = x.drop ? "Оценка: дроп" : typeof x.r === "number" ? "Оценка: " + x.r + " из 10" : "";
  if (rate) head.push(rate);
  const base = head.join("\n");
  const make = (nt) => (nt ? base + "\n\n<blockquote>" + nt + "</blockquote>" : base); // комментарий: всегда цитатой
  let p = plain(x.n);
  if (vis(make(esc(p))) <= limit) return { text: make(esc(p)), fits: true };
  while (p && vis(make(esc(p) + "…")) > limit) p = p.slice(0, -10).trimEnd();
  return { text: p ? make(esc(p) + "…") : base, fits: false };
}

// ---------- Telegram ----------
async function call(method, body) {
  const r = await fetch(`${API}/bot${TOKEN}/${method}`, body instanceof FormData ? { method: "POST", body } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(method + ": " + (j.description || r.status));
  return j.result;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const text = (t, extra = {}) => call("sendMessage", { chat_id: CHAT, text: t, parse_mode: "HTML", link_preview_options: { is_disabled: true }, ...extra });

function form(field, file, caption, extra = {}) {
  const fd = new FormData();
  fd.set("chat_id", CHAT);
  if (caption) { fd.set("caption", caption); fd.set("parse_mode", "HTML"); }
  for (const [k, v] of Object.entries(extra)) fd.set(k, String(v));
  fd.set(field, new Blob([fs.readFileSync(file)]), path.basename(file));
  return fd;
}

function coverLocal(x) {
  const i = (x.i || "").trim();
  if (!i || i.startsWith("data:") || /^https?:\/\//i.test(i)) return { ok: true };
  return fs.existsSync(i) ? { ok: true } : { ok: false, name: i };
}

let rend = null;
async function renderer() {
  if (rend === null) {
    try {
      rend = await (await import("./render-box.mjs")).openRenderer();
    } catch (e) {
      console.log("Рендер коробки недоступен:", e.message.split("\n")[0]);
      rend = false;
    }
  }
  return rend;
}

async function post(x) {
  const { text: cap, fits } = build(x, CAP);
  let media = null; // { method, fd, ... }
  const r = await renderer();
  if (r) {
    try {
      const out = path.join(os.tmpdir(), "box_" + Date.now() + ".mp4");
      await r.render(x, BG, out);
      const { W, H } = await import("./render-box.mjs");
      media = (c) => call("sendAnimation", form("animation", out, c, { width: W, height: H }));
    } catch (e) {
      console.log("  ролик не получился:", e.message.split("\n")[0]);
    }
  }
  if (!media && x.i) {
    const i = x.i.trim();
    if (/^https?:\/\//i.test(i)) media = (c) => call("sendPhoto", { chat_id: CHAT, photo: i, ...(c ? { caption: c, parse_mode: "HTML" } : {}) });
    else if (fs.existsSync(i)) media = (c) => call("sendPhoto", form("photo", i, c));
  }
  if (media) {
    try {
      if (fits) return (await media(cap)).message_id;
      const id = (await media("")).message_id;
      await text(build(x, MAX).text, { reply_parameters: { message_id: id } });
      return id;
    } catch (e) {
      console.log("  медиа не ушло (" + e.message + "), шлю текстом");
    }
  }
  return (await text(build(x, MAX).text)).message_id;
}

let failed = 0;
for (const x of queue) {
  try {
    const c = coverLocal(x);
    if (!c.ok) {
      console.log(`Пропуск «${x.t}»: в репозитории ещё нет файла ${c.name}, повторю при следующем запуске`);
      continue;
    }
    console.log("Отправляю:", x.t);
    const id = await post(x);
    state.sent[String(x.tg)] = id;
    fs.writeFileSync(STATE, JSON.stringify(state, null, 1) + "\n"); // сохраняем сразу после каждого поста
    console.log(`  готово, сообщение #${id}`);
  } catch (e) {
    failed++;
    console.error(`Ошибка «${x.t}»: ${e.message}`);
  }
  await sleep(process.env.TG_API ? 0 : 3500); // лимит Телеграма ~20 постов в минуту в канал
}
if (rend) await rend.close();
process.exit(failed ? 1 : 0);
