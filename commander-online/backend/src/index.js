import { route } from './api.js';
import { J, ApiError } from './util.js';
export { Matchmaker, Lobby } from './matchmaker.js';
export { MatchRoom } from './matchroom.js';

const CORS = (env, req) => ({ 'access-control-allow-origin': env.ALLOWED_ORIGIN || req.headers.get('origin') || '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS', 'access-control-max-age': '86400', vary: 'origin' });

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS(env, req) });
    if (!url.pathname.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(req) : new Response('Not found', { status: 404 });
    try {
      const res = await route(req, env, url, ctx);
      if (res.status === 101) return res;
      const h = new Headers(res.headers); for (const [k, v] of Object.entries(CORS(env, req))) h.set(k, v);
      return new Response(res.body, { status: res.status, headers: h });
    } catch (e) {
      if (e instanceof ApiError) return J({ error: e.code, message: e.message }, e.status, CORS(env, req));
      console.error('unhandled', e && e.stack || e);
      return J({ error: 'server_error', message: 'خطای سرور؛ دوباره تلاش کنید' }, 500, CORS(env, req));
    }
  },
};
