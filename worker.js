const ORIGIN = 'https://shishkidope.github.io';
const CLIENT = 'jzr9sz8wky4a5p92owgcswdnsiujyg';
const OWNER = 'shishki';

export default {
  async fetch(req, env, ctx) {
    const head = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Cache-Control': 'no-store' };
    const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...head, 'Content-Type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { headers: head });
    const url = new URL(req.url);
    if (url.pathname.startsWith('/chat')) return chat(req, env, ctx, url); // запросы от Twitch идут без Origin
    if (req.method === 'POST' && req.headers.get('Origin') !== ORIGIN) return out({ error: 'origin' }, 403);
    if (url.pathname.startsWith('/ach')) return ach(req, env, url, out);

    // опрос (как было)
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS ballots (voter TEXT, poll TEXT, winner TEXT, at TEXT DEFAULT CURRENT_TIMESTAMP)').run();
    if (req.method === 'POST') {
      const b = await req.json().catch(() => ({}));
      if (!/^[\w-]{16,64}$/.test(b.voter) || !/^[gv]:(all|20\d\d)$/.test(b.poll) || !/^(games|movies|anime):[\d.]{1,20}$/.test(b.winner)) return out({ error: 'bad' }, 400);
      await env.DB.prepare('INSERT INTO ballots (voter, poll, winner) VALUES (?1,?2,?3)').bind(b.voter, b.poll, b.winner).run();
    }
    const { results } = await env.DB.prepare('SELECT poll, winner, COUNT(*) AS n FROM ballots GROUP BY poll, winner').all();
    const stats = {};
    for (const r of results) {
      const p = stats[r.poll] ||= { total: 0, wins: {} };
      p.total += r.n; p.wins[r.winner] = r.n;
    }
    return out(stats);
  }
};

async function setup(db) {
  await db.batch([
    'CREATE TABLE IF NOT EXISTS ach (id TEXT PRIMARY KEY, name TEXT, descr TEXT, rarity INT, secret INT, uniq INT, auto TEXT, icon TEXT, img TEXT)',
    'CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, login TEXT)',
    'CREATE TABLE IF NOT EXISTS grants (ach TEXT, uid TEXT, login TEXT, batch TEXT, at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (ach, uid))',
    'CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY AUTOINCREMENT, ach TEXT, login TEXT, batch TEXT)'
  ].map(q => db.prepare(q)));
  // новые авто-ачивки добавляются один раз: удалённые не вернутся
  await db.prepare('CREATE TABLE IF NOT EXISTS seeds (k TEXT PRIMARY KEY)').run();
  const add = async () => {
    if (!(await db.prepare("INSERT OR IGNORE INTO seeds VALUES ('v2')").run()).meta.changes) return;
    await db.batch([['archive', 'Археолог', 'Долистал архив игр до самой первой записи', '🏺'], ['years', 'Летописец', 'Заглянул в итоги всех годов', '📜']]
      .map(([k, n, d, i]) => db.prepare("INSERT OR IGNORE INTO ach VALUES (?1,?2,?3,1,0,0,?1,?4,'')").bind(k, n, d, i)));
  };
  const add3 = async () => {
    if (!(await db.prepare("INSERT OR IGNORE INTO seeds VALUES ('v3')").run()).meta.changes) return;
    await db.batch([['zoom', 'Под лупой', 'Увеличил стилбокс или значок ачивки', '🔍'], ['tiles', 'Плиточник', 'Переключил достижения в режим плитки', '🧱']]
      .map(([k, n, d, i]) => db.prepare("INSERT OR IGNORE INTO ach VALUES (?1,?2,?3,1,0,0,?1,?4,'')").bind(k, n, d, i)));
  };
  const add4 = async () => {
    if (!(await db.prepare("INSERT OR IGNORE INTO seeds VALUES ('v4')").run()).meta.changes) return;
    await db.prepare("INSERT OR IGNORE INTO ach VALUES ('chat','Поисковик','Спросил у Хроник в чате командой !хроники',1,1,0,'chat','🧐','')").run();
  };
  if ((await db.prepare('SELECT COUNT(*) AS n FROM ach').first()).n) { await add(); await add3(); return add4(); }
  const A = [
    ['mecenat', 'Меценат', 'Выкупил игру на ауке', 3, '', '💰'],
    ['platina', 'Платиновый зритель', 'Был на получении платины', 3, '', '🏆'],
    ['login', 'Исследователь', 'Вошёл в Хроники через Twitch', 1, 'login', '🧭'],
    ['playlist', 'Вспомнить всё', 'Открыл плейлист игры', 0, 'playlist', '📼'],
    ['spin', 'Покрутись на стульчике', 'Несколько раз прокрутил стилбокс', 1, 'spin', '💺']
  ];
  for (const [k, name, icon, what] of [['g', 'Игровик', '🎮', 'игровой'], ['v', 'Просмотровое мясо', '🥩', 'просмотровый']])
    A.push([k + '16', name, `Прошёл ${what} опрос на 16 лотов`, 0, k + '16', icon],
      [k + '32', name, `Прошёл ${what} опрос на 32 лота`, 1, k + '32', icon],
      [k + 'all', name, `Прошёл общий ${what} опрос на все лоты`, 3, k + 'all', icon]);
  await db.batch(A.map(a => db.prepare("INSERT OR IGNORE INTO ach VALUES (?1,?2,?3,?4,0,0,?5,?6,'')").bind(...a)));
  await add();
  await add3();
  await add4();
}

// выдача: в ленту для OBS попадают только новые
async function grant(db, id, u, batch) {
  const r = await db.prepare('INSERT OR IGNORE INTO grants (ach, uid, login, batch) VALUES (?1,?2,?3,?4)').bind(id, u.id, u.login, batch).run();
  if (r.meta.changes) await db.prepare('INSERT INTO events (ach, login, batch) VALUES (?1,?2,?3)').bind(id, u.login, batch).run();
}

async function ach(req, env, url, out) {
  const db = env.DB, path = url.pathname;
  const all = async (q, ...v) => (await db.prepare(q).bind(...v).all()).results;
  await setup(db);

  // лента всплывашек для OBS, только по секретному ключу
  if (path === '/ach/events') {
    if (!env.OBS_KEY || url.searchParams.get('key') !== env.OBS_KEY) return out({ error: 'key' }, 403);
    const after = url.searchParams.get('after');
    if (after === null) return out({ last: (await db.prepare('SELECT MAX(seq) AS n FROM events').first()).n || 0, events: [] });
    const events = await all('SELECT e.seq, e.login, a.id, a.name, a.descr, a.rarity, a.icon, a.img FROM events e JOIN ach a ON a.id = e.ach WHERE e.seq > ?1 ORDER BY e.seq LIMIT 200', Number(after) || 0);
    return out({ events });
  }

  // кто пришёл: проверяем токен у Twitch
  let me = null;
  const auth = req.headers.get('Authorization') || '';
  if (auth.startsWith('Bearer ')) {
    const r = await fetch('https://id.twitch.tv/oauth2/validate', { headers: { Authorization: 'OAuth ' + auth.slice(7) } });
    const v = r.ok ? await r.json() : null;
    if (v && v.client_id === CLIENT) me = { id: v.user_id, login: v.login };
  }
  const owner = me?.login === OWNER;
  const b = req.method === 'POST' ? await req.json().catch(() => ({})) : {};

  if (req.method === 'POST') {
    if (!me) return out({ error: 'auth' }, 401);
    if (path === '/ach/event') {
      await db.prepare('INSERT OR REPLACE INTO users VALUES (?1,?2)').bind(me.id, me.login).run();
      let key = ['login', 'playlist', 'spin', 'archive', 'years', 'zoom', 'tiles'].includes(b.type) ? b.type : null;
      if (b.type === 'opros' && ['g', 'v'].includes(b.k)) {
        if (b.n === 16 || b.n === 32) key = b.k + b.n;
        else if (b.n === 0 && b.y === 'all') key = b.k + 'all';
      }
      if (key) for (const a of await all('SELECT id FROM ach WHERE auto = ?1', key)) await grant(db, a.id, me, crypto.randomUUID());
      return out({ ok: true });
    }
    if (!owner) return out({ error: 'owner' }, 403);
    if (path === '/ach/save') {
      if (!b.name || (b.img || '').length > 500000) return out({ error: 'bad' }, 400);
      const id = b.id || crypto.randomUUID();
      await db.prepare('INSERT INTO ach VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9) ON CONFLICT(id) DO UPDATE SET name=?2, descr=?3, rarity=?4, secret=?5, uniq=?6, icon=?8, img=?9')
        .bind(id, b.name, b.descr || '', b.rarity | 0, b.secret ? 1 : 0, b.uniq ? 1 : 0, '', b.icon || '⭐', b.img || '').run();
      return out({ id });
    }
    if (path === '/ach/delete') {
      await db.batch(['DELETE FROM ach WHERE id=?1', 'DELETE FROM grants WHERE ach=?1'].map(q => db.prepare(q).bind(b.id)));
      return out({ ok: true });
    }
    if (path === '/ach/grant') { // users: [{id, login}]
      const batch = crypto.randomUUID();
      for (const u of (b.users || []).slice(0, 500)) if (u.id && u.login) await grant(db, b.id, u, batch);
      return out({ batch });
    }
    if (path === '/ach/revoke') { // {batch} отменяет выдачу целиком, {id, uid} забирает у одного
      const [where, v] = b.batch ? ['batch=?1', [b.batch]] : ['ach=?1 AND uid=?2', [b.id, b.uid]];
      if (!b.batch) await db.prepare('DELETE FROM events WHERE ach=?1 AND login IN (SELECT login FROM grants WHERE ach=?1 AND uid=?2)').bind(...v).run();
      else await db.prepare('DELETE FROM events WHERE batch=?1').bind(...v).run();
      await db.prepare('DELETE FROM grants WHERE ' + where).bind(...v).run();
      return out({ ok: true });
    }
    return out({ error: 'path' }, 404);
  }

  // свои ачивки для всплывашки на сайте
  if (path === '/ach/mine') {
    if (!me) return out({ error: 'auth' }, 401);
    return out({ uid: me.id, list: await all('SELECT a.id, a.name, a.rarity, a.icon, a.img, g.at FROM grants g JOIN ach a ON a.id = g.ach WHERE g.uid = ?1 ORDER BY g.at', me.id) });
  }

  // список ачивок
  const list = await all('SELECT * FROM ach ORDER BY rowid');
  const grants = await all('SELECT g.ach, g.uid, g.login, g.at, u.id AS seen FROM grants g LEFT JOIN users u ON u.id = g.uid');
  const total = (await db.prepare('SELECT COUNT(*) AS n FROM users').first()).n;
  return out({ me, owner, list: list.map(a => {
    const h = grants.filter(g => g.ach === a.id);
    const my = me && h.find(g => g.uid === me.id);
    const o = { ...a, mine: !!my, at: my ? my.at : null, pct: total ? Math.round(h.filter(g => g.seen).length * 100 / total) : 0 };
    o.names = h.map(g => g.login); // кто получил: видно всем
    if (owner) o.holders = h.map(g => ({ uid: g.uid, login: g.login }));
    else if (!h.length) { o.descr = null; if (a.secret) { o.name = null; o.icon = '🔒'; o.img = ''; } }
    return o;
  }) });
}

// ───── команда !хроники в чате Twitch ─────
const DATA = 'https://shishkidope.github.io/hroniki/data.json';
// прозвища, которые транслитом не угадать: 'как пишут': 'как в архиве'
const ALIAS = { 'ведьмак': 'witcher', 'кс': 'counter strike', 'гта': 'gta', 'сталкер': 'stalker', 'ассасин': 'assassins creed', 'асасин': 'assassins creed', 'асасасин': 'assassins creed', 'вай сити': 'vice city', 'лайт': 'light' };

const RU = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'i',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sh',ъ:'',ы:'i',ь:'',э:'e',ю:'u',я:'ya' };
const ROMAN = { ii:2, iii:3, iv:4, v:5, vi:6, vii:7, viii:8, ix:9, x:10, xi:11, xii:12, xiii:13 };
// слово → «как звучит», чтобы «Max Payne» и «макс пэйн» совпали
const heard = new Map();
function sound(w) {
  let v = heard.get(w);
  if (v === undefined) heard.set(w, v = sounds(w));
  return v;
}
function sounds(w) {
  if (ROMAN[w]) return String(ROMAN[w]);
  if (/^\d+$/.test(w)) return w;
  if (/[a-z]/.test(w)) w = w.replace(/ph/g,'f').replace(/th/g,'t').replace(/ck/g,'k').replace(/c(?=[eiy])/g,'s').replace(/c(?!h)/g,'k').replace(/x/g,'ks').replace(/w/g,'v').replace(/i(?=[^aeiouy]e$)/,'ai').replace(/ee/g,'i').replace(/oo/g,'u').replace(/(\w{2})e$/,'$1');
  w = w.replace(/[а-яё]/g, c => RU[c] ?? c);
  return w.replace(/y(?!a)/g,'i').replace(/ai|ei/g,'e').replace(/z(?!h)/g,'s').replace(/iya$/,'ia').replace(/(.)\1+/g,'$1');
}
const bones = w => w.replace(/[aeiou]/g, '');
const words = s => s.toLowerCase().replace(/ё/g,'е').replace(/(?<=(?:^|[^a-zа-я])[a-zа-я])\.(?=[a-zа-я](?:[^a-zа-я]|$))/g,'').replace(/['’`]/g,'').split(/[^a-zа-я0-9]+/).filter(Boolean).map(sound);

function dist(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = [...Array(a.length + 1)].map((_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] !== b[j-1]));
    if (i > 1 && j > 1 && a[i-1] === b[j-2] && a[i-2] === b[j-1]) d[i][j] = Math.min(d[i][j], d[i-2][j-2] + 1);
  }
  return d[a.length][b.length];
}
function wordCost(q, t) {
  if (q === t) return 0;
  if (/\d/.test(q + t)) return 9;
  const d = dist(q, t), len = Math.max(q.length, t.length);
  // в коротких словах опечатки не прощаем: «чёрт» — это не «Честь»
  if (d <= (len >= 9 ? 2 : len >= 6 ? 1 : 0)) return d;
  if (q.length >= 4 && t.startsWith(q)) return 1;
  // те же согласные, разные гласные: «фоллаут» и Fallout, «ивел» и Evil
  return q.length >= 4 && q.length === t.length && bones(q).length >= 2 && bones(q) === bones(t) ? 2 : 9;
}

export function index(data) {
  const list = [];
  for (const kind of ['games', 'movies', 'anime']) for (const e of data[kind] || []) {
    const year = (e.t.match(/\((?:[^)]*?)((?:19|20)\d\d)[^)]*\)/) || [])[1];
    const name = e.t.replace(/\([^)]*\)/g, ' ');
    // «The Witcher / Ведьмак» и «Call of Pripyat С.Т.А.Л.К.Е.Р.: …» — это два названия
    const names = new Set([name, ...name.split('/'), ...name.split(/(?<=[a-z]\s)(?=[А-ЯЁ])/)]);
    for (const n of [...names]) if (/grand theft auto/i.test(n)) names.add(n.replace(/grand theft auto/i, 'GTA'));
    for (const n of names) { const w = words(n); if (w.length) list.push({ kind, e, year, w }); }
  }
  return list;
}

export function find(list, query) {
  let q = query.toLowerCase().replace(/ё/g,'е').trim();
  for (const [a, b] of Object.entries(ALIAS)) q = q.replace(new RegExp(`(^|\\s)${a}(?=\\s|$)`), `$1${b}`);
  if (/assassins creed creed|assassins creed крид/.test(q)) q = q.replace(/assassins creed (creed|крид)/, 'assassins creed');
  const year = (q.match(/\s\(((?:19|20)\d\d)\)$/) || [])[1];
  if (year) q = q.replace(/\s\((?:19|20)\d\d\)$/, '');
  const w = words(q);
  if (!w.length) return null;
  let best = [], score = Infinity;
  const memo = w.map(() => new Map());
  const cost = (i, t) => { let c = memo[i].get(t); if (c === undefined) memo[i].set(t, c = wordCost(w[i], t)); return c; };
  for (const x of list) {
    if (year && x.year && x.year !== year) continue;
    let s = Infinity;
    for (let at = 0; at + w.length <= x.w.length; at++) {
      if (at && w.join('').length < 4) break;
      const c = w.reduce((sum, v, i) => sum + cost(i, x.w[at + i]), 0);
      // чем меньше, тем лучше: опечатки, затем начало названия, затем полное совпадение
      if (c < 9 && (!at || !c || w.join('').length >= 6)) s = Math.min(s, c * 100 + (at ? 20 : 0) + (x.w.length > w.length ? 10 : 0));
    }
    if (w.join('') === x.w.join('')) s = 0;
    // «макс пейн 1» = «Max Payne»
    if (w.length > 1 && w.at(-1) === '1' && x.w.join(' ') === w.slice(0, -1).join(' ')) s = 0;
    if (s < score) { score = s; best = [x]; } else if (s === score && s < Infinity) best.push(x);
  }
  if (!best.length) return null;
  // есть базовое название серии без номера — это первая часть
  const base = best.find(a => !/\d/.test(a.w.join('')) && best.every(b => b.w.join(' ').startsWith(a.w.join(' '))));
  const last = x => (x.e.ds || [])[0] || '';
  // номер не назвали: части без номера важнее продолжений
  const plain = w.some(v => /\d/.test(v)) ? [] : best.filter(x => !/\d/.test(x.w.join('')));
  const same = base ? best.filter(x => x.w.join(' ') === base.w.join(' ')) : plain.length ? plain : best;
  return same.sort((a, b) => last(b).localeCompare(last(a)) || (b.e.ts || 0) - (a.e.ts || 0))[0];
}

export function answer(user, query, hit) {
  if (!hit) return `@${user} «${query}» на стриме не было или нет данных`;
  const { kind, e } = hit;
  const series = /сериал|сезон|сери[яий]/i.test(e.t + ' ' + (e.n || '').replace(/<[^>]*>/g, ''));
  const [word, was, done, drop] = kind === 'games' ? ['игра', 'была на стриме', 'была пройдена', 'дропнута']
    : kind === 'anime' ? ['аниме', 'было на стриме', 'было на стриме', 'дропнуто']
    : series ? ['сериал', 'был на стриме', 'был на стриме', 'дропнут']
    : ['фильм', 'был на стриме', 'был на стриме', 'дропнут'];
  const date = ((e.ds || [])[0] || '').split('-').reverse().join('.');
  const rated = e.r != null;
  let out = `@${user} ${word} «${e.t}» ${e.drop ? was : rated ? done : was}${date ? ' ' + date : ''}`;
  if (e.drop) out += `, ${drop}`;
  if (rated) out += `, оценка ${String(e.r).replace('.', ',')} из 10`;
  if (kind === 'games' && e.pl) out += `, плейлист: ${e.pl}`;
  return out;
}

const tw = async (url, opt) => { const r = await fetch(url, opt); if (!r.ok) throw new Error(url.split('?')[0] + ' ' + r.status + ' ' + await r.text()); return r.status === 204 ? null : r.json(); };
const appToken = async env => (await tw('https://id.twitch.tv/oauth2/token', { method: 'POST', body: new URLSearchParams({ client_id: env.TW_ID, client_secret: env.TW_SECRET, grant_type: 'client_credentials' }) })).access_token;
const helix = (env, token) => ({ 'Client-Id': env.TW_ID, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' });

let cache = { at: 0, list: [] };
const recent = new Map();
async function reply(env, ev) {
  const m = ev.message.text.match(/^\s*!хроники(?:\s+(.*))?$/i);
  if (!m) return;
  const who = ev.chatter_user_id, now = Date.now();
  if (now - (recent.get(who) || 0) < 5000) return; // не чаще раза в 5 секунд от одного зрителя
  recent.set(who, now);
  const query = (m[1] || '').replace(/[\u{E0000}\u034F]/gu, '').trim().slice(0, 100);
  const user = ev.chatter_user_name.toLowerCase() === ev.chatter_user_login ? ev.chatter_user_name : ev.chatter_user_login;
  let text = `@${user} напиши так: !хроники название`;
  if (query) {
    if (now - cache.at > 120000) cache = { at: now, list: index(await (await fetch(DATA, { cf: { cacheTtl: 60 } })).json()) };
    text = answer(user, query, find(cache.list, query));
  }
  const token = await appToken(env);
  await tw('https://api.twitch.tv/helix/chat/messages', { method: 'POST', headers: helix(env, token), body: JSON.stringify({ broadcaster_id: ev.broadcaster_user_id, sender_id: ev.broadcaster_user_id, message: text.slice(0, 500), reply_parent_message_id: ev.message_id }) });
  if (query) { // ачивка за команду с названием
    await setup(env.DB);
    const { results } = await env.DB.prepare("SELECT id FROM ach WHERE auto = 'chat'").all();
    for (const a of results) await grant(env.DB, a.id, { id: who, login: ev.chatter_user_login }, crypto.randomUUID());
  }
}

async function chat(req, env, ctx, url) {
  const page = (t, s = 200) => new Response(t, { status: s, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  if (!env.TW_ID || !env.TW_SECRET || !env.TW_HOOK) return page('Нет переменных TW_ID, TW_SECRET, TW_HOOK', 500);
  const back = url.origin + '/chat/auth';

  // один раз открыть в браузере: разрешение от твоего аккаунта и подписка на чат
  if (url.pathname === '/chat/setup') return Response.redirect('https://id.twitch.tv/oauth2/authorize?' + new URLSearchParams({ client_id: env.TW_ID, redirect_uri: back, response_type: 'code', scope: 'user:read:chat user:write:chat user:bot channel:bot', force_verify: 'true' }), 302);
  if (url.pathname === '/chat/auth') {
    try {
      const t = await tw('https://id.twitch.tv/oauth2/token', { method: 'POST', body: new URLSearchParams({ client_id: env.TW_ID, client_secret: env.TW_SECRET, code: url.searchParams.get('code') || '', grant_type: 'authorization_code', redirect_uri: back }) });
      const me = await tw('https://id.twitch.tv/oauth2/validate', { headers: { Authorization: 'OAuth ' + t.access_token } });
      if (me.login !== OWNER) return page('Войти нужно под аккаунтом ' + OWNER, 403);
      const h = helix(env, await appToken(env));
      const subs = await tw('https://api.twitch.tv/helix/eventsub/subscriptions?type=channel.chat.message', { headers: h });
      for (const s of subs.data) await tw('https://api.twitch.tv/helix/eventsub/subscriptions?id=' + s.id, { method: 'DELETE', headers: h });
      await tw('https://api.twitch.tv/helix/eventsub/subscriptions', { method: 'POST', headers: h, body: JSON.stringify({ type: 'channel.chat.message', version: '1', condition: { broadcaster_user_id: me.user_id, user_id: me.user_id }, transport: { method: 'webhook', callback: url.origin + '/chat/hook', secret: env.TW_HOOK } }) });
      return page('Готово! Напиши в чате: !хроники Max Payne');
    } catch (e) { return page('Ошибка: ' + e.message, 500); }
  }
  if (url.pathname === '/chat/hook' && req.method === 'POST') {
    const body = await req.text(), head = n => req.headers.get('Twitch-Eventsub-Message-' + n) || '';
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.TW_HOOK), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const sig = Uint8Array.from((head('Signature').slice(7).match(/../g) || []).map(x => parseInt(x, 16)));
    if (!await crypto.subtle.verify('HMAC', key, sig, new TextEncoder().encode(head('Id') + head('Timestamp') + body))) return page('signature', 403);
    if (Math.abs(Date.now() - Date.parse(head('Timestamp'))) > 600000) return page('old', 403);
    const j = JSON.parse(body);
    if (j.challenge) return page(j.challenge);
    if (head('Type') === 'notification') ctx.waitUntil(reply(env, j.event).catch(e => console.log(e.message)));
    return new Response(null, { status: 204 });
  }
  return page('нет такой страницы', 404);
}
