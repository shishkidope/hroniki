const ORIGIN = 'https://shishkidope.github.io';
const CLIENT = 'jzr9sz8wky4a5p92owgcswdnsiujyg';
const OWNER = 'shishki';

export default {
  async fetch(req, env) {
    const head = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Cache-Control': 'no-store' };
    const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...head, 'Content-Type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { headers: head });
    const url = new URL(req.url);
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
  if ((await db.prepare('SELECT COUNT(*) AS n FROM ach').first()).n) { await add(); return add3(); }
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
    if (owner) o.holders = h.map(g => ({ uid: g.uid, login: g.login }));
    else if (!h.length) { o.descr = null; if (a.secret) { o.name = null; o.icon = '🔒'; o.img = ''; } }
    return o;
  }) });
}
