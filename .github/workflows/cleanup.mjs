// Удаляет из covers/ и bg/ файлы, которые нигде не используются.
// node scripts/cleanup.mjs --dry  только показывает список.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const DIRS = ["covers", "bg"];
const MIN_AGE = 24 * 3600;  // свежие файлы не трогаем: карточка может ещё сохраняться
const LIMIT = 150;          // больше за раз подозрительно: останавливаемся
const dry = process.argv.includes("--dry");

// если данные не читаются, JSON.parse уронит скрипт и ничего не удалится
const data = JSON.parse(fs.readFileSync("data.json", "utf8"));
const cards = ["games", "movies", "anime"].flatMap((k) => data[k]);
if (cards.length < 100) throw new Error("В data.json подозрительно мало записей");
const map = fs.existsSync("covers-map.json") ? JSON.parse(fs.readFileSync("covers-map.json", "utf8")) : {};

// covers-map: оставляем только ссылки, которые ещё стоят в карточках
const links = new Set(cards.map((x) => x.i));
const keep = Object.fromEntries(Object.entries(map).filter(([url]) => links.has(url)));

// всё, где может упоминаться файл: страницы, скрипты и json в корне
let text = fs.readdirSync(".")
  .filter((f) => /\.(html|js|json|css)$/.test(f) && f !== "covers-map.json")
  .map((f) => fs.readFileSync(f, "utf8"))
  .join("\n");
text += JSON.stringify(Object.values(keep));

const now = Date.now() / 1000;
const age = (f) => {
  const t = execFileSync("git", ["log", "-1", "--format=%ct", "--", f], { encoding: "utf8" }).trim();
  return t ? now - Number(t) : 0;
};

const unused = DIRS.filter((d) => fs.existsSync(d))
  .flatMap((d) => fs.readdirSync(d).map((name) => ({ name, file: path.posix.join(d, name) })))
  .filter((x) => !text.includes(x.name))
  .map((x) => x.file)
  .filter((f) => age(f) > MIN_AGE);

console.log(`Не используется: ${unused.length}`);
unused.forEach((f) => console.log("  " + f));
if (unused.length > LIMIT) throw new Error(`Больше ${LIMIT} файлов, проверь список вручную`);

if (!dry) {
  unused.forEach((f) => fs.unlinkSync(f));
  if (Object.keys(keep).length !== Object.keys(map).length)
    fs.writeFileSync("covers-map.json", JSON.stringify(keep, null, 1));
}
