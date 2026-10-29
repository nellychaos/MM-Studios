// mm-studios-account: the platform account and the share kit, for every MM Studios game (core design page, 2026-10-29).
// Account: the anonymous device player stays the root. Sign in with Apple, Google or an email link (Better Auth on the API)
// attaches a person to it; on a second device the guest merges into the signed-in player after a preview. Once signed in,
// bests and progress sync. Share kit: X intent link, Reddit submit link, WhatsApp link, the Web Share sheet with files,
// copy link, and challenge links (/<game>/c/<id>). Nothing here ever posts for the player.
// Plain JS, no DOM needed (location and navigator are used when present). Browser global: window.MMStudiosAccount. Node: require().
(function (root) {
  const VERSION = '0.1.0';
  const PLAYER = 'mms.player', SIGNIN = 'mms_signin';
  const readJSON = (be, k, d) => { try { const v = be(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };

  function account(conn) {
    const be = conn.backend; let cfg = null;
    const save = p => { be(PLAYER, JSON.stringify(p)); return p; };
    const here = () => (root.location ? root.location.href : 'http://localhost/');
    // the page to come back to after a sign-in: this page, with mms_signin=1 so resume() finishes the link
    const back = url => { const u = new URL(url || here()); u.searchParams.set(SIGNIN, '1'); return u.pathname + u.search + u.hash; };
    const A = {
      VERSION,
      // which ways in this build has: { enabled, providers: { apple, google, email } }. All off when the server has no secrets.
      async config() { if (cfg) return cfg; try { cfg = await conn.request('GET', '/account/config', undefined, { anon: true }); } catch (e) { cfg = { enabled: false, providers: { apple: false, google: false, email: false }, offline: true }; } return cfg; },
      status: async () => { await conn.identity.ensure(); return conn.request('GET', '/account'); },
      signedIn: () => !!(conn.identity.player() && conn.identity.player().signedIn),
      setAge: ok => conn.request('POST', '/account/age', { ok: !!ok }),
      // Apple or Google: the browser goes to the provider and comes back to this page; resume() then links the player
      async signIn(provider, o) {
        o = o || {}; await conn.identity.ensure();
        const body = { provider, callbackURL: back(o.returnTo), errorCallbackURL: back(o.returnTo) };
        let r; try { r = await conn.request('POST', A.signedIn() ? '/auth/link-social' : '/auth/sign-in/social', body, { anon: true }); }
        catch (e) { if (!A.signedIn() || e.status !== 401) throw e; r = await conn.request('POST', '/auth/sign-in/social', body, { anon: true }); }
        if (r && r.url && root.location && !o.noRedirect) root.location.assign(r.url);
        return r;
      },
      // the email link: the server mails a one-time link that opens this page signed in
      async emailLink(email, o) {
        o = o || {}; await conn.identity.ensure();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim())) throw Object.assign(new Error('That email address does not look right'), { status: 400, code: 'bad_email' });
        return conn.request('POST', '/auth/sign-in/magic-link', { email: String(email).trim(), callbackURL: back(o.returnTo) }, { anon: true });
      },
      // call once at boot: finishes a sign-in that just came back. Returns null, { status: 'linked' }, { status: 'merged' }
      // or { status: 'merge', preview } for the game to ask about (an empty guest merges without asking)
      async resume(o) {
        o = o || {};
        const url = root.location ? new URL(root.location.href) : null, came = o.force || (url && url.searchParams.get(SIGNIN) === '1');
        if (!came) return null;
        if (url && root.history && root.history.replaceState) { url.searchParams.delete(SIGNIN); url.searchParams.delete('error'); root.history.replaceState(null, '', url.pathname + url.search + url.hash); }
        await conn.identity.ensure();
        let r; try { r = await conn.request('POST', '/account/link', {}); } catch (e) { return { status: 'error', code: e.code, message: e.message }; }
        if (r.status === 'merge' && r.preview && r.preview.empty) r = await A.merge();
        if (r.status === 'linked') save(Object.assign({}, conn.identity.player(), { signedIn: true, handle: r.handle || conn.identity.player().handle }));
        return r;
      },
      // the guest on this device joins the signed-in player: the device then plays as that player
      async merge() {
        const r = await conn.request('POST', '/account/merge', {});
        if (r.token) save({ id: r.id, handle: r.handle, friendCode: r.friendCode, createdAt: r.createdAt, signedIn: true, token: r.token });
        else if (r.status === 'linked') save(Object.assign({}, conn.identity.player(), { signedIn: true }));
        return r;
      },
      async signOut() {
        await conn.request('POST', '/account/sign-out', {});
        await conn.request('POST', '/auth/sign-out', {}, { anon: true }).catch(() => null);
        conn.identity.forget(); return conn.identity.ensure();
      },
      unlink: provider => conn.request('DELETE', `/account/logins/${encodeURIComponent(provider)}`),
      exportData: () => conn.request('GET', '/players/me/export'),
      inventory: () => conn.request('GET', '/inventory'),
      // bests and progress to the server and back, once signed in. store: { bests(): [{ key, best, low }], setBests(map),
      // progress(): doc, setProgress(doc) } (any part may be missing). Guests keep everything on the device.
      async sync(game, store) {
        if (!A.signedIn() || !store) return { skipped: true };
        const out = {};
        if (store.bests) { const r = await conn.request('PUT', `/bests/${game}`, { bests: store.bests() }); out.bests = r.bests; if (store.setBests) store.setBests(r.bests); }
        if (store.progress) { const d = store.progress(); if (d) { const r = await conn.request('PUT', `/progress/${game}`, { doc: d }); out.progress = r.doc; if (store.setProgress) store.setProgress(r.doc); } }
        return out;
      },
    };
    return A;
  }

  // ---- the share kit ----
  const enc = encodeURIComponent;
  const links = o => ({
    x: `https://x.com/intent/post?text=${enc(o.text || '')}${o.url ? '&url=' + enc(o.url) : ''}`,
    reddit: `https://www.reddit.com/submit?url=${enc(o.url || '')}&title=${enc(o.title || o.text || '')}`,
    whatsapp: `https://wa.me/?text=${enc((o.text || '') + (o.url ? ' ' + o.url : ''))}`,
  });
  const origin = () => (root.location && root.location.origin) || 'https://mmstudios.games';
  const challengeUrl = (path, id) => origin() + String(path || '/').replace(/\/?$/, '/') + 'c/' + id;
  // ?c=<id> on a game page (the challenge page sends the player there)
  const challengeFromUrl = href => { try { const v = new URL(href || root.location.href).searchParams.get('c'); return v && /^[A-Za-z0-9]{8}$/.test(v) ? v.toUpperCase() : null; } catch (e) { return null; } };
  const canShareFiles = files => { const n = root.navigator; try { return !!(n && n.share && n.canShare && n.canShare({ files })); } catch (e) { return false; } };
  const count = (conn, o, via) => { if (conn && !conn.noApi) conn.request('POST', '/shares', { game: o.game, kind: o.kind || 'challenge', via, challengeId: o.challengeId || null }).catch(() => {}); };
  // the share sheet with files when it can, else with text; returns the path used, or 'cancelled' / 'none'
  async function sheet(conn, o) {
    const n = root.navigator; if (!n || !n.share) return 'none';
    const files = (o.files || []).filter(Boolean);
    try {
      if (files.length && canShareFiles(files)) { await n.share({ text: o.text, url: o.url, title: o.title, files }); count(conn, o, 'sheet'); return 'sheet'; }
      await n.share({ text: o.text, url: o.url, title: o.title }); count(conn, o, 'sheet'); return 'sheet';
    } catch (e) { return e && e.name === 'AbortError' ? 'cancelled' : 'none'; }
  }
  function open(conn, o, via) { const l = links(o), u = via === 'x_intent' ? l.x : via === 'reddit_submit' ? l.reddit : l.whatsapp; count(conn, o, via); if (root.open) root.open(u, '_blank', 'noopener'); return u; }
  async function copyLink(conn, o) { const t = [o.text, o.url].filter(Boolean).join('\n'); try { await root.navigator.clipboard.writeText(t); count(conn, o, 'copy'); return true; } catch (e) { return false; } }
  // a finished round as a challenge: { game, attemptId } (a ranked daily on the server) or { game, record, inputs }
  async function challenge(conn, o) {
    await conn.identity.ensure();
    const c = await conn.request('POST', '/challenges', o.attemptId ? { game: o.game, attemptId: o.attemptId } : { game: o.game, record: o.record, inputs: o.inputs || null });
    const G = root.MMStudiosGames || (typeof module !== 'undefined' ? require('./games.js') : null), g = G && G.GAMES[o.game];
    return Object.assign(c, { url: challengeUrl(g ? g.path : '/', c.id) });
  }
  const loadChallenge = (conn, id) => conn.request('GET', `/challenges/${encodeURIComponent(id)}`);
  const replyChallenge = async (conn, id, record, inputs) => { await conn.identity.ensure(); return conn.request('POST', `/challenges/${encodeURIComponent(id)}/result`, { record, inputs: inputs || null }); };

  const API = { VERSION, account, share: { links, sheet, open, copyLink, canShareFiles, challenge, loadChallenge, replyChallenge, challengeUrl, challengeFromUrl } };
  root.MMStudiosAccount = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
