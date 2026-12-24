const ORIGIN = 'https://shishkidope.github.io';
export default {
  async fetch(req, env) {
    const head = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'Content-Type', 'Cache-Control': 'no-store' };
    const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...head, 'Content-Type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { headers: head });
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS votes (voter TEXT, poll TEXT, winner TEXT, PRIMARY KEY (voter, poll))').run();
    if (req.method === 'POST') {
      if (req.headers.get('Origin') !== ORIGIN) return out({ error: 'origin' }, 403);
      const b = await req.json().catch(() => ({}));
      if (!/^[\w-]{16,64}$/.test(b.voter) || !/^[gv]:(all|20\d\d)$/.test(b.poll) || !/^(games|movies|anime):[\d.]{1,20}$/.test(b.winner)) return out({ error: 'bad' }, 400);
      await env.DB.prepare('INSERT INTO votes VALUES (?1,?2,?3) ON CONFLICT(voter,poll) DO UPDATE SET winner=?3').bind(b.voter, b.poll, b.winner).run();
    }
    const { results } = await env.DB.prepare('SELECT poll, winner, COUNT(*) AS n FROM votes GROUP BY poll, winner').all();
    const stats = {};
    for (const r of results) {
      const p = stats[r.poll] ||= { total: 0, wins: {} };
      p.total += r.n; p.wins[r.winner] = r.n;
    }
    return out(stats);
  }
};
