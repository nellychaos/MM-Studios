// mm-studios-ui: the shared MM Studios screens and parts, built on mm-studios-core and core/brand/mm-studios.css.
// Title screen, daily card, result card with the percentile line, boards (Today, Friends, Clubs, Week), account,
// clubs, sheets, toasts, and sharing (text plus an image card). No framework. Browser global: window.MMStudiosUI.
(function (root) {
  const M = root.MMStudios, G = root.MMStudiosGames, doc = root.document;
  const BASE = (doc.currentScript && doc.currentScript.src.replace(/[^/]*$/, '')) || '/core/';
  const asset = p => BASE + 'brand/' + p;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = html => { const t = doc.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const on = (node, sel, ev, fn) => node.addEventListener(ev, e => { const t = e.target.closest(sel); if (t && node.contains(t)) fn(e, t); });
  const DOT = ' \u00B7 ';

  // ---- toast ----
  let toastEl = null, toastT = 0;
  function toast(text, ms) {
    if (!toastEl) { toastEl = el('<div class="mms mms-toast" role="status" aria-live="polite"></div>'); doc.body.appendChild(toastEl); }
    toastEl.textContent = text; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), ms || 2600);
  }
  async function copy(text, done) {
    try { await root.navigator.clipboard.writeText(text); toast(done || 'Copied'); return true; } catch (e) { /* fall back below */ }
    const ta = doc.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; doc.body.appendChild(ta); ta.select();
    let ok = false; try { ok = doc.execCommand('copy'); } catch (e) { ok = false; } ta.remove(); toast(ok ? done || 'Copied' : 'Copy failed. Select the text and copy it.'); return ok;
  }

  // ---- sheet: a dialog that is a bottom sheet on phones ----
  function sheet(o) {
    const back = doc.activeElement;
    const wrap = el(`<div class="mms mms-sheet-wrap"><div class="mms-sheet" role="dialog" aria-modal="true" aria-label="${esc(o.title)}">
      <div class="mms-sheet__head"><h2 class="mms-h2">${esc(o.title)}</h2><button class="mms-iconbtn" data-x aria-label="Close">${icon('close')}</button></div><div class="mms-col" style="width:100%"></div></div></div>`);
    const body = wrap.querySelector('.mms-col');
    let closed = false;
    const close = v => { if (closed) return; closed = true; wrap.remove(); doc.removeEventListener('keydown', key, true); if (back && back.focus) back.focus(); if (o.onClose) o.onClose(v); };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } if (e.key === 'Tab') { const f = [...wrap.querySelectorAll('button, input, a[href]')].filter(x => !x.disabled && x.offsetParent); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && doc.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && doc.activeElement === z) { e.preventDefault(); a.focus(); } } };
    wrap.addEventListener('pointerdown', e => { if (e.target === wrap) close(); });
    wrap.querySelector('[data-x]').onclick = () => close();
    doc.addEventListener('keydown', key, true);
    if (typeof o.body === 'function') o.body(body, close); else if (o.body) body.append(typeof o.body === 'string' ? el(o.body) : o.body);
    doc.body.appendChild(wrap);
    const first = body.querySelector('input, button'); if (first) first.focus(); // at once: a fast Tab must not land behind the sheet
    return { el: wrap, body, close };
  }
  const field = (id, label, o) => `<div class="mms-field"><label for="${id}">${esc(label)}</label><input class="mms-input" id="${id}" ${o || ''}><p class="mms-error" data-err="${id}"></p></div>`;

  // ---- the player's name ----
  function askHandle(conn, why) {
    return new Promise(done => {
      const cur = conn.identity.player();
      sheet({ title: 'Pick a name', onClose: v => done(v || null), body: (b, close) => {
        b.innerHTML = `<p class="mms-p">${esc(why || 'Your name shows on the boards. We keep it with your results and nothing else about you. No email.')}</p>
          ${field('mms-h', 'Name', `maxlength="16" autocomplete="nickname" autocapitalize="off" spellcheck="false" value="${esc(cur && cur.handle || '')}" placeholder="3-16 letters, numbers or _"`)}
          <button class="mms-cta" data-save>Save name</button>`;
        const inp = b.querySelector('#mms-h'), err = b.querySelector('[data-err]');
        const save = async () => { err.textContent = ''; try { const p = await conn.identity.setHandle(inp.value.trim()); toast('Saved. You are ' + p.handle); close(p.handle); } catch (e) { err.textContent = e.status === 0 ? 'No connection. Try again in a moment.' : e.message; } };
        b.querySelector('[data-save]').onclick = save; inp.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
      } });
    });
  }

  // ---- account: name, friend link, recovery code, delete ----
  function account(conn, o) {
    o = o || {};
    return sheet({ title: 'Your player', body: (b, close) => {
      const draw = () => {
        const p = conn.identity.player();
        if (!p) { b.innerHTML = '<p class="mms-p">You are offline. Your results stay on this device until the connection is back.</p>'; return; }
        b.innerHTML = `
          <div class="mms-plate mms-spread"><div><p class="mms-kicker">Name</p><p class="mms-h3">${esc(conn.identity.name())}</p></div><button class="mms-btn mms-btn--sm" data-name>${p.handle ? 'Change' : 'Pick a name'}</button></div>
          <div class="mms-plate"><p class="mms-kicker">Friends</p><p class="mms-p mms-small">Send your link. Anyone who opens it becomes your friend, and you see each other on the Friends board.</p>
            <div class="mms-row" style="margin-top:12px"><span class="mms-chip">Code ${esc(p.friendCode)}</span><button class="mms-btn mms-btn--sm" data-invite>Copy my link</button></div></div>
          <div class="mms-plate"><p class="mms-kicker">Another phone or browser</p><p class="mms-p mms-small">Your player lives on this device. A recovery code moves it, with your streaks and results.</p>
            <div data-code></div><div class="mms-row" style="margin-top:12px"><button class="mms-btn mms-btn--sm" data-show>Show my recovery code</button><button class="mms-btn mms-btn--sm" data-use>I have a code</button></div></div>
          <p class="mms-hint">We store your name, your results, the clubs you join and a random player id. No email, no phone number. <button class="mms-link" data-del>Delete my player</button></p>`;
      };
      draw();
      on(b, '[data-name]', 'click', async () => { await askHandle(conn); draw(); if (o.onChange) o.onChange(); });
      on(b, '[data-invite]', 'click', () => copy(conn.social.link(o.inviteUrl || root.location.href.split('?')[0]), 'Link copied. Send it to a friend.'));
      on(b, '[data-show]', 'click', async (e, t) => { t.disabled = true; try { const c = await conn.identity.recoveryCode(); b.querySelector('[data-code]').innerHTML = `<p class="mms-code" style="margin-top:12px">${esc(c)}</p><p class="mms-hint">Keep it private. A new code replaces this one.</p>`; } catch (err) { toast(err.message); } t.disabled = false; });
      on(b, '[data-use]', 'click', () => {
        b.querySelector('[data-code]').innerHTML = field('mms-rc', 'Recovery code', 'autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX"') + '<button class="mms-btn mms-btn--block" data-recover>Move my player here</button><p class="mms-hint">This replaces the player on this device.</p>';
        b.querySelector('#mms-rc').focus();
      });
      on(b, '[data-recover]', 'click', async () => { const err = b.querySelector('[data-err="mms-rc"]'); try { const p = await conn.identity.recover(b.querySelector('#mms-rc').value); toast('Welcome back, ' + (p.handle || 'player')); draw(); if (o.onChange) o.onChange(); } catch (e) { err.textContent = e.message; } });
      on(b, '[data-del]', 'click', async (e, t) => {
        if (t.dataset.sure !== '1') { t.dataset.sure = '1'; t.textContent = 'Tap again to delete your player and results'; return; }
        try { await conn.identity.remove(); toast('Deleted'); close(); if (o.onChange) o.onChange(); } catch (err) { toast(err.message); }
      });
    } });
  }

  // ---- open clubs (CLUBS.md): the picker, the swap when the player is in MAX already, and what a club link did ----
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  // the picker: the player's clubs with Leave, a search, the list with member counts. o.sport puts the game's sport first.
  // o.onChange(mine) after a join or a leave. Group clubs (a 6-character code) are one link away.
  function clubPicker(conn, o) {
    o = o || {}; const C = M.clubs;
    return sheet({ title: 'Clubs', onClose: o.onClose, body: (b, close) => {
      let list = null, mine = conn.social.myClubs(), text = '', busy = false;
      b.innerHTML = `<p class="mms-p mms-small">A club is a daily board for a community. Your ranked result counts on every club you are in. Pick up to ${C.MAX}.</p>
        <div data-mine></div>${field('mms-cs', 'Find a club', 'type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="cricket, tennis, games"')}
        <div class="mms-paper" style="padding:0;overflow:hidden" data-all></div>
        <p class="mms-hint">Only results checked by a replay count on a club board. <button class="mms-link" data-group>Have a group code?</button></p>`;
      const count = slug => { const c = list && list.find(x => x.slug === slug); return c ? c.members : null; };
      const draw = () => {
        const full = mine.length >= C.MAX;
        b.querySelector('[data-mine]').innerHTML = `<p class="mms-kicker" style="margin:4px 0 8px">Your clubs${DOT}${mine.length} of ${C.MAX}</p>` + (mine.length
          ? `<div class="mms-paper" style="padding:0;overflow:hidden">${mine.map(s => `<div class="mms-prow"><span><b>${esc(C.get(s).name)}</b>${count(s) != null ? `<br><span class="mms-tiny mms-ink-2">${esc(plural(count(s), 'member'))}</span>` : ''}</span><button class="mms-btn mms-btn--sm" data-leave="${esc(s)}">Leave club</button></div>`).join('')}</div>`
          : '<p class="mms-hint">None yet. Join one below, or open a club link.</p>');
        const rowsC = C.find(text, o.sport).filter(c => !mine.includes(c.slug));
        b.querySelector('[data-all]').innerHTML = rowsC.length ? rowsC.map(c => `<div class="mms-prow"><span><b>${esc(c.name)}</b><br><span class="mms-tiny mms-ink-2">${count(c.slug) != null ? esc(plural(count(c.slug), 'member')) : '&nbsp;'}</span></span><button class="mms-btn mms-btn--sm" data-join="${esc(c.slug)}"${full ? ' disabled' : ''}>Join</button></div>`).join('')
          : `<div class="mms-empty"><p>No club matches "${esc(text)}". Clubs come from a short list we check by hand.</p></div>`;
      };
      const act = async fn => { if (busy) return; busy = true; try { const r = await fn(); mine = r.mine || conn.social.myClubs(); draw(); if (o.onChange) o.onChange(mine); } catch (e) { toast(e.status === 0 ? 'No connection. Try again in a moment.' : e.message); } busy = false; };
      on(b, '[data-join]', 'click', (e, t) => act(async () => { const r = await conn.social.joinOpen(t.dataset.join, 'picker'); toast('You joined ' + r.name); return r; }));
      on(b, '[data-leave]', 'click', (e, t) => act(() => conn.social.leaveOpen(t.dataset.leave)));
      on(b, '[data-group]', 'click', () => { close(); clubSheet(conn, 'join', () => o.onChange && o.onChange(mine)); });
      b.querySelector('#mms-cs').addEventListener('input', e => { text = e.target.value; draw(); });
      draw();
      conn.social.openClubs().then(r => { list = r.clubs; if (r.mine) mine = r.mine; draw(); }).catch(() => {}).finally(() => { b.dataset.loaded = '1'; }); // the counts are in (tests wait for it)
    } });
  }
  // a club link when the player is in MAX clubs already: swap one, or keep them all
  function clubSwap(conn, club, o) {
    o = o || {};
    return sheet({ title: 'Swap a club', onClose: o.onClose, body: (b, close) => {
      const mine = conn.social.myClubs();
      b.innerHTML = `<p class="mms-p">You are in ${M.clubs.MAX} clubs. Leave one to join ${esc(club.name)}.</p>
        <div class="mms-paper" style="padding:0;overflow:hidden">${mine.map(s => `<div class="mms-prow"><b>${esc(M.clubs.get(s).name)}</b><button class="mms-btn mms-btn--sm" data-swap="${esc(s)}">Swap</button></div>`).join('')}</div>
        <button class="mms-btn mms-btn--block" data-keep>Keep my clubs</button>`;
      on(b, '[data-swap]', 'click', async (e, t) => {
        try { await conn.social.leaveOpen(t.dataset.swap); const r = await conn.social.joinOpen(club.slug, 'link'); toast('You joined ' + r.name); close(r); if (o.onChange) o.onChange(r.mine); }
        catch (err) { toast(err.message); }
      });
      b.querySelector('[data-keep]').onclick = () => close();
    } });
  }
  // the game calls this once at load: it acts on ?f= and ?club= and tells the player what happened. Returns what acceptLinks did
  async function acceptLinks(conn, o) {
    o = o || {}; let got = {}; try { got = await conn.social.acceptLinks(); } catch (e) { return got; }
    // (club links do nothing since 2026-11-03: the clubs are off the menus, CLUBS.md)
    if (got.friend) toast(`${got.friend.name} is in your friends and rivals`);
    if (got.challenge) challengeSheet(conn, got.challenge, { onPlay: o.onChallenge, onBoard: o.onBoard });
    else if (got.challengeError) toast(got.challengeError, 4000);
    if (got.league) toast(`You joined ${got.league.name}. Its board is in Boards, Week.`, 4000);
    else if (got.leagueError) toast(got.leagueError, 4000);
    if ((got.league || got.challenge) && o.onChange) o.onChange();
    return got;
  }

  // ---- challenges (SOCIAL.md): "beat my score". The sheet a challenge link opens, and the head-to-head after the go ----
  const vsRows = (v, mineSummary) => `<div class="mms-paper" style="padding:0;overflow:hidden">${[['You', mineSummary || (v.mine && v.mine.summary) || 'Not played yet'], [v.from.name, v.target.summary]]
    .map(([n, sm]) => `<div class="mms-prow"><b>${esc(n)}</b><span class="mms-ink-2" style="font-weight:600">${esc(sm)}</span></div>`).join('')}</div>`;
  const repliesList = v => (v.replies && v.replies.length ? `<p class="mms-kicker" style="margin:4px 0 8px">Taken on by ${esc(plural(v.taken, 'player'))}${DOT}${v.beaten} beat the target</p>
    <div class="mms-paper" style="padding:0;overflow:hidden">${v.replies.map(r => `<div class="mms-prow"><span>${esc(r.name)}${r.me ? ' <span class="mms-ink-2">(you)</span>' : ''}<br><span class="mms-tiny mms-ink-2" style="font-weight:400">${r.source === 'practice' ? 'Practice round' : 'Ranked go'}</span></span><span class="mms-ink-2" style="font-weight:600">${esc(r.summary)}${r.outcome === 'win' ? ` ${icon('check')}` : ''}</span></div>`).join('')}</div>` : '');
  function challengeSheet(conn, v, o) {
    o = o || {}; const g = G.get(v.game), what = g.same || (g.sport === 'tennis' ? 'opponent' : 'deliveries');
    return sheet({ title: v.from.me ? 'Your challenge' : `Beat ${v.from.name}`, body: (b, close) => {
      const target = `<div class="mms-ch"><p class="mms-kicker">${esc(g.name)}${DOT}No. ${v.no}${v.target.verified ? `${DOT}checked` : ''}</p><p class="mms-ch__h">${esc(v.target.headline)}</p>
        <p class="mms-p mms-small">${esc(v.target.context)}</p>${v.target.moment ? `<p class="mms-ch__m">${esc(v.target.moment)}</p>` : ''}</div>`;
      const say = { daily: `Your ranked go today is your answer. The same ${what} for everyone, one go.`, practice: `This challenge was for No. ${v.no}. Play that day in a practice round. A replay checks it.`,
        // sent to this player after their ranked go today (a Rematch or Send it back): a Challenge round answers it (api/_lib/social.js)
        round: `${v.from.name} sent you ${v.invite && v.invite.kind === 'back' ? 'their winning go' : 'a rematch'} after your ranked go. Play a challenge round: the same ${what}, checked by a replay. It counts in your head-to-head, not on the board.`,
        done: v.mine && v.mine.line ? v.mine.line + '.' : '', own: `${plural(v.taken, 'player')} took it on. ${v.beaten} beat you.` }[v.play] || '';
      const btn = v.play === 'daily' ? '<button class="mms-cta" data-go>Take it on</button>' : v.play === 'practice' ? '<button class="mms-cta" data-go>Play the round</button>'
        : v.play === 'round' ? '<button class="mms-cta" data-go>Play the challenge round</button>'
        : '<button class="mms-cta" data-board>See the board</button>';
      b.innerHTML = target + `<p class="mms-p">${esc(say)}</p>` + (v.play === 'done' ? vsRows(v) : '') + btn + (v.play === 'own' || v.play === 'done' ? repliesList(v) : '');
      // the first challenge taken on a device asks for a name: the sender sees it in their list (2026-11-17)
      on(b, '[data-go]', 'click', () => { close(); nameFirst(conn, `${v.from.name} sees you as ${conn.identity.name()}. Pick a name?`).then(() => { if (o.onPlay) o.onPlay(v); }); });
      on(b, '[data-board]', 'click', () => { close(); if (o.onBoard) o.onBoard(); });
    } });
  }
  // the head-to-head on a result card: the challenge this player took for this game and day, against their go
  // o: { conn, rec, url, onAgain }. Rematch: the next round of that day (Play again) goes to the sender as a challenge. Send it back:
  // after a win, the reader's go goes to the sender, with the card (SOCIAL.md "Rivals")
  function vsBlock(node, v, o) {
    if (!v || !v.mine || !v.mine.source) { node.hidden = true; return; }
    node.hidden = false; o = o || {};
    node.innerHTML = `<p class="mms-kicker">Challenge${DOT}${esc(v.mine.round ? 'challenge round' : v.mine.source === 'practice' ? 'practice round' : 'ranked go')}</p><p class="mms-ch__vs">${esc(v.mine.line)}</p>${vsRows(v, v.mine.summary)}`
      + (v.h2h && v.h2h.line ? `<p class="mms-p mms-small" data-h2h>Head-to-head with ${esc(v.from.name)}, every game: <b>${esc(v.h2h.line)}</b></p>` : '');
    const conn = o.conn; if (!conn || conn.noApi || v.from.me || !v.from.code || v.mine.outcome === 'review') return;
    const win = v.mine.outcome === 'win', acts = el(`<div class="mms-row">${win ? `<button class="mms-btn mms-btn--sm" data-back>${icon('share')}Send it back</button>` : ''}<button class="mms-btn mms-btn--sm" data-rematch>${icon('again')}${v.invite ? 'Rematch again' : 'Rematch'}</button></div>`);
    node.append(acts);
    acts.querySelector('[data-rematch]').onclick = () => { conn.social.startRematch(v); toast(`Rematch: play the round, then it goes to ${v.from.name}.`, 3500); if (o.onAgain) o.onAgain(); };
    if (!win) return;
    const back = acts.querySelector('[data-back]'); let ready = null;
    conn.social.createChallenge(null, null, { reply: v.code }).then(ch => prepareFrom(conn, ch, o.url)).then(x => { ready = x; }).catch(() => { back.remove(); });
    back.onclick = () => {
      if (!ready) { toast('One moment. The card is on its way.'); return; }
      share({ game: v.game, rec: o.rec, result: null, conn, url: o.url, prepared: ready });
      conn.social.invite(ready.code, { to: v.from.code, kind: 'back', parent: v.code }).then(() => toast(`Sent to ${v.from.name}. It waits in their Rivals list.`, 3500)).catch(() => {});
    };
  }

  // ---- friends and rivals (SOCIAL.md "Friends and rivals", 2026-11-17): one group. A friend link, or a reply to a challenge, puts a
  // player in it; no friend request. Shown where players look: a strip on each game's title and on the hub, a badge on the Boards tab,
  // and the Friends and rivals tab in Boards (waiting challenges, the replies since the last look, the list with Challenge, the board) ----
  const gname = id => (G.get(id) || { name: id }).name, gshort = id => gname(id).replace(/^Scout /, '');
  const said = i => i.say || `${i.from} ${i.kind === 'back' ? 'sent a win back' : i.kind === 'challenge' ? 'sent a challenge' : 'wants a rematch'}`; // i.say: the server's words (branch social-rematch)
  const dayNo = (game, day) => { try { return M.daily(game).pick(day).no; } catch (e) { return ''; } };
  const goTo = (game, query) => { const g = G.get(game); root.location.href = new URL((M.gameHref ? M.gameHref(g) : g.path) + (query || ''), root.location.href).href; };
  // pulse: /rivals and /rivals/activity together, kept for 30 s in the page (a title redraws when the server answers). Each tab bar
  // shows the count of challenges waiting and replies since the last look on its Boards tab. hooks: this page's game, from its title
  let pulseP = null, pulseAt = 0, pulseLast = null; const tabBars = [], hooks = {}, boardNext = { scope: null };
  const badgeCount = () => (pulseLast ? pulseLast.waiting.length + pulseLast.fresh.length : 0);
  const setBadges = () => tabBars.forEach(f => f(badgeCount()));
  function pulse(conn, force) {
    if (!conn || conn.noApi || conn.local || !conn.social || !conn.social.activity || !conn.identity.player()) return Promise.resolve(null);
    if (!force && pulseP && Date.now() - pulseAt < 30000) return pulseP;
    pulseAt = Date.now();
    pulseP = Promise.all([conn.social.rivals(), conn.social.activity().catch(() => ({ items: [], now: null }))]).then(([r, a]) => {
      pulseLast = { rivals: r.rivals, invites: r.invites, waiting: r.invites.filter(i => i.status === 'waiting'), fresh: (a.items || []).filter(i => i.outcome !== 'review'), now: a.now };
      setBadges(); return pulseLast;
    }).catch(() => { pulseP = null; return pulseLast; });
    return pulseP;
  }
  // the player looked at the whole list (or acted on a reply): the replies so far are not new any more (the time is the server's)
  function seen(conn) { if (!pulseLast || !pulseLast.now) return; conn.social.markSeen(pulseLast.now); pulseLast.fresh = []; setBadges(); }

  // a name before the first share or challenge, asked once on a device: otherwise the friend sees "Guest 98KT" (2026-11-17).
  // o.next { label, ready(), run() }: after a saved name the sheet offers that action (Share), enabled when ready() settles; Not now runs it
  const needsName = conn => !!conn && !conn.noApi && !!conn.identity.player() && !conn.identity.player().handle && !conn.backend('mms.nameAsked');
  function nameFirst(conn, why, o) {
    o = o || {};
    if (!needsName(conn)) return Promise.resolve(null);
    conn.backend('mms.nameAsked', '1');
    return new Promise(done => {
      sheet({ title: 'Pick a name?', onClose: v => done(v || null), body: (b, close) => {
        b.innerHTML = `<p class="mms-p">${esc(why)}</p>${field('mms-hn', 'Name', 'maxlength="16" autocomplete="nickname" autocapitalize="off" spellcheck="false" placeholder="3-16 letters, numbers or _"')}
          <button class="mms-cta" data-save>Save name</button><button class="mms-btn mms-btn--block" data-skip>${esc(o.skip || 'Not now')}</button>`;
        const inp = b.querySelector('#mms-hn'), err = b.querySelector('[data-err]');
        const save = async () => { err.textContent = ''; let p;
          try { p = await conn.identity.setHandle(inp.value.trim()); } catch (e) { err.textContent = e.status === 0 ? 'No connection. Try again in a moment.' : e.message; return; }
          if (!o.next) { toast('Saved. You are ' + p.handle); close(p.handle); return; }
          b.innerHTML = `<p class="mms-p">Saved. You are <b>${esc(p.handle)}</b>.</p><button class="mms-cta" data-next disabled>${icon('share')}${esc(o.next.label)}</button>`;
          const nx = b.querySelector('[data-next]'); Promise.resolve(o.next.ready ? o.next.ready() : null).catch(() => {}).then(() => { nx.disabled = false; nx.focus(); });
          nx.onclick = () => { close(p.handle); o.next.run(); }; };
        b.querySelector('[data-save]').onclick = save; inp.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
        b.querySelector('[data-skip]').onclick = () => { close(null); if (o.next) o.next.run(); };
      } });
    });
  }

  // the actions: play a challenge sent to you (in this page when it is this game, else in its own game, as a challenge link does)
  async function playInvite(conn, code, game) {
    const h = hooks[game];
    if (!h) { goTo(game, `?challenge=${encodeURIComponent(code)}`); return; }
    try { const v = await conn.social.takeChallenge(code); challengeSheet(conn, v, { onPlay: () => h.play && h.play(), onBoard: h.board }); } catch (e) { toast(e.status === 0 ? 'No connection. Try again in a moment.' : e.message); }
  }
  // play the rematch the player asked for: the next round of that day goes to the rival as a challenge (core reply(), SOCIAL.md)
  function playRematch(conn, r) {
    const h = hooks[r.game], key = M.dateKey(); if (!h) { goTo(r.game); return; }
    if (r.day === key) (h.store && h.store.record(key) && h.replay ? h.replay : h.play)(); else if (h.archive) h.archive(r.day); else h.play();
  }
  // Reply to a friend who beat my score: a rematch round of that day, sent to them
  function replyTo(conn, i) {
    conn.social.startRematch({ code: i.code, game: i.game, day: i.day, no: i.no, from: { code: i.rival, name: i.name, me: false }, target: { summary: i.theirs, headline: i.theirs } });
    seen(conn); toast(`Rematch: play the round, then it goes to ${i.name}.`, 3500);
    playRematch(conn, conn.social.rematchOpen(i.game));
  }
  // Challenge, from the list: today's ranked go in this game goes to that friend or rival. With no go yet, the device keeps the wish, the
  // Daily starts (in its game), and the result sends the go once the server has it (result(), sendLaterFor)
  async function sendGo(conn, game, r) {
    await nameFirst(conn, `${r.name} sees you as ${conn.identity.name()}. Pick a name?`);
    const key = M.dateKey();
    try { await conn.social.sendGo(game, key, r.code); toast(`Your ${gshort(game)} go is on its way to ${r.name}. It waits in their list.`, 3500); pulse(conn, true); }
    catch (e) {
      if (e.code === 'not_played') { conn.social.sendLater(game, key, r.code, r.name); toast(`Play today's ${gshort(game)} Daily. Then your go goes to ${r.name}.`, 3500); const h = hooks[game]; if (h && h.play) h.play(); else goTo(game); }
      else toast(e.code === 'under_review' ? 'Your go is under review, so it cannot be a challenge.' : e.status === 0 ? 'No connection. Try again in a moment.' : e.message);
    }
  }

  // the rows: what waits for the player first, then the replies since the last look. o.game: this page's game (its rematch and go to send)
  const rvRow = (text, sub, act) => `<div class="mms-rv__row">${icon('flag')}<span class="mms-rv__t"><b>${esc(text)}</b>${sub ? esc(sub) : ''}</span>${act || ''}</div>`;
  const smallBtn = (label, attrs) => `<button type="button" class="mms-btn mms-btn--sm" ${attrs}>${esc(label)}</button>`;
  const dropBtn = (attrs, label) => `<button type="button" class="mms-iconbtn mms-rv__x" ${attrs} aria-label="${esc(label)}">${icon('close')}</button>`;
  function rvRows(conn, d, o) {
    const out = [], key = M.dateKey(), rm = conn.social.rematchOpen ? conn.social.rematchOpen(o.game || undefined) : null, sl = o.game && conn.social.sendLaterFor ? conn.social.sendLaterFor(o.game, key) : null;
    if (rm) out.push(rvRow(`Rematch ${rm.toName}`, `${gname(rm.game)}${DOT}your next round of No. ${dayNo(rm.game, rm.day)} goes to them`, smallBtn('Play', 'data-rvrm') + dropBtn('data-rvrmx', 'Drop the rematch')));
    if (sl) out.push(rvRow(`Your ${gshort(sl.game)} go goes to ${sl.toName}`, 'Play today\'s Daily to send it', dropBtn('data-rvslx', 'Do not send it')));
    (d ? d.waiting : []).forEach(i => out.push(rvRow(`${said(i)}`, `${gname(i.game)}${DOT}No. ${i.no}${DOT}${i.summary}`, smallBtn('Play', `data-rvplay="${esc(i.code)}" data-g="${esc(i.game)}"`))));
    o.shown = d ? d.fresh.slice() : []; // the replies as drawn: a Reply tap finds its row after the look is marked
    o.shown.forEach((i, n) => out.push(rvRow(i.line, i.detail, i.outcome === 'win' ? smallBtn('Reply', `data-rvreply="${n}"`) : '')));
    return out;
  }
  function bindRv(node, conn, o) {
    const redraw = () => (o.redraw ? o.redraw() : null);
    on(node, '[data-rvplay]', 'click', (e, t) => playInvite(conn, t.dataset.rvplay, t.dataset.g));
    on(node, '[data-rvreply]', 'click', (e, t) => { const i = (o.shown || [])[+t.dataset.rvreply]; if (i) replyTo(conn, i); redraw(); });
    on(node, '[data-rvrm]', 'click', () => { const r = conn.social.rematchOpen(o.game || undefined); if (r) playRematch(conn, r); });
    on(node, '[data-rvrmx]', 'click', () => { conn.social.dropRematch(); redraw(); });
    on(node, '[data-rvslx]', 'click', () => { conn.social.dropSendLater(); redraw(); });
    on(node, '[data-rvall]', 'click', () => (o.onOpen ? o.onOpen() : rivalsSheet(conn, { onClose: redraw })));
  }
  // the strip on a game's title and on the hub: nothing when nothing waits. o: { game, max, onOpen } (onOpen: the whole list)
  function rivalStrip(mount, conn, o) {
    o = o || {}; if (!conn || conn.noApi || conn.local || !conn.social || !conn.social.activity) return { refresh() {} };
    const draw = d => {
      const rows = rvRows(conn, d, opts), max = o.max || 2, more = rows.length - max;
      mount.innerHTML = rows.length ? `<section class="mms mms-rv" aria-label="Friends and rivals"><div class="mms-rv__hd"><span class="mms-kicker">Friends and rivals</span><button type="button" class="mms-link mms-rv__all" data-rvall>${more > 0 ? `${more} more` : 'See all'}</button></div>${rows.slice(0, max).join('')}</section>` : '';
      if (o.onDraw) o.onDraw(rows.length);
    };
    const opts = Object.assign({}, o, { redraw: () => draw(pulseLast) }); bindRv(mount, conn, opts);
    draw(pulseLast); pulse(conn).then(d => draw(d)).catch(() => {});
    return { refresh: force => pulse(conn, force).then(d => draw(d)) };
  }
  // the whole group: waiting, new since the last look, then each friend and rival with the record and Challenge (o.game: the game
  // Challenge sends; with none, Challenge opens the detail sheet to pick one), then the friend link. Shown in Boards and in the sheet
  function circle(node, conn, o) {
    o = o || {};
    const draw = d => {
      if (!d) { node.innerHTML = `<div class="mms-empty"><p>${conn.noApi ? 'Friends and rivals are not in this build yet.' : 'Friends and rivals need a connection.'}</p></div>`; return; }
      const rows = rvRows(conn, d, opts), box = items => `<div class="mms-paper" style="padding:0;overflow:hidden">${items.join('')}</div>`;
      const list = d.rivals.map(x => `<div class="mms-prow"><button type="button" class="mms-rv__who" data-rvwho="${esc(x.code)}"><b>${esc(x.name)}</b><span>${esc(x.line)}</span></button>${smallBtn('Challenge', `data-rvch="${esc(x.code)}"`)}</div>`);
      node.innerHTML = (rows.length ? `<section class="mms mms-rv" aria-label="For you">${rows.join('')}</section>` : '')
        + (list.length ? `<p class="mms-kicker" style="margin:12px 0 8px">Your friends and rivals${DOT}every game</p>` + box(list)
          : `<p class="mms-p mms-small" style="margin:8px 0">Friends and rivals are one group, with no friend request. A friend who opens your link joins it, and so does anyone who answers your challenge. Each week the group is your league in Boards, Week.</p>`)
        + `<div class="mms-row" style="margin-top:8px"><button type="button" class="mms-btn mms-btn--sm" data-rvinvite>Copy my link</button></div>`;
    };
    const opts = Object.assign({}, o, { redraw: () => draw(pulseLast) }); bindRv(node, conn, opts);
    on(node, '[data-rvwho]', 'click', (e, t) => rivalSheet(conn, t.dataset.rvwho, { game: o.game }));
    on(node, '[data-rvch]', 'click', (e, t) => { const r = pulseLast && pulseLast.rivals.find(x => x.code === t.dataset.rvch); if (!r) return; if (o.game) sendGo(conn, o.game, r); else rivalSheet(conn, r.code, {}); });
    on(node, '[data-rvinvite]', 'click', () => copy(conn.social.link(o.inviteUrl || root.location.href.split('?')[0]), 'Link copied. A friend who opens it joins your friends and rivals.'));
    node.innerHTML = '<div class="mms-empty"><div class="mms-skel" style="width:70%"></div><div class="mms-skel" style="width:55%"></div></div>';
    pulse(conn, true).then(d => { draw(d); if (d) seen(conn); }).catch(() => draw(null));
  }
  // one friend or rival: the record in each game, the last games, and Challenge in each game (o.game: only that game's)
  function rivalSheet(conn, code, o) {
    o = o || {};
    return sheet({ title: 'Friend or rival', body: (b, close) => {
      b.innerHTML = '<div class="mms-empty"><div class="mms-skel" style="width:70%"></div><div class="mms-skel" style="width:55%"></div></div>';
      conn.social.rival(code).then(r => {
        b.closest('.mms-sheet').querySelector('.mms-h2').textContent = r.name;
        const games = (o.game ? [o.game] : G.list().map(g => g.id));
        b.innerHTML = `<p class="mms-ch__vs">${esc(r.line)}</p><p class="mms-p mms-small">${r.friend ? 'Your friend' : 'Your rival'}. Every game counts.</p>
          <div class="mms-paper" style="padding:0;overflow:hidden">${r.games.map(x => `<div class="mms-prow"><b>${esc(x.name)}</b><span class="mms-ink-2" style="font-weight:600">${esc(x.won + x.lost + x.tied ? `${x.won}-${x.lost}${x.tied ? '-' + x.tied : ''}` : 'No games yet')}</span></div>`).join('')}</div>
          ${r.last.length ? `<p class="mms-kicker" style="margin:12px 0 8px">The last games</p><div class="mms-paper" style="padding:0;overflow:hidden">${r.last.map(m => `<div class="mms-prow"><span>${esc(gname(m.game))}${DOT}No. ${m.no}<br><span class="mms-tiny mms-ink-2" style="font-weight:400">You: ${esc(m.mine)}${DOT}${esc(r.name)}: ${esc(m.theirs)}</span></span><span class="mms-chip${m.outcome === 'win' ? ' mms-chip--good' : ''}">${m.outcome === 'win' ? 'Won' : m.outcome === 'loss' ? 'Lost' : 'Level'}</span></div>`).join('')}</div>` : ''}
          <div class="mms-col" style="gap:8px;margin-top:12px">${games.map((g, n) => `<button type="button" class="${n === 0 ? 'mms-cta' : 'mms-btn mms-btn--block'}" data-rvgo="${esc(g)}">${icon('flag')}Challenge in ${esc(gshort(g))}</button>`).join('')}</div>`;
        on(b, '[data-rvgo]', 'click', (e, t) => { close(); sendGo(conn, t.dataset.rvgo, r); });
      }).catch(e => { b.innerHTML = `<div class="mms-empty"><p>${e.status === 0 ? 'This needs a connection.' : esc(e.message)}</p></div>`; });
    } });
  }
  // the group as a sheet (the hub, and Boards, Week): the same parts as the Boards tab, then the answered challenges
  function rivalsSheet(conn, o) {
    o = o || {};
    return sheet({ title: 'Friends and rivals', onClose: o.onClose, body: (b) => {
      const top = el('<div></div>'), done = el('<div></div>'); b.append(top, done);
      circle(top, conn, { game: o.game, inviteUrl: o.inviteUrl });
      pulse(conn).then(d => { const recent = d ? d.invites.filter(i => i.status === 'answered') : []; if (!recent.length) return;
        done.innerHTML = `<p class="mms-kicker" style="margin:12px 0 8px">Answered</p><div class="mms-paper" style="padding:0;overflow:hidden">${recent.map(i => `<div class="mms-prow"><span><b>${esc(said(i))}</b><br><span class="mms-tiny mms-ink-2" style="font-weight:400">${esc(gname(i.game))}${DOT}No. ${i.no}</span></span><span class="mms-ink-2" style="font-weight:600">${esc(i.line || '')}</span></div>`).join('')}</div>`; }).catch(() => {});
    } });
  }
  const rivalsRow = (conn, attrs) => { const c = conn.social.rivalsSeen ? conn.social.rivalsSeen() : null;
    return { icon: 'flag', title: 'Rivals', value: c && c.waiting ? `${c.waiting} waiting` : c && c.rivals ? plural(c.rivals, 'rival') : 'From challenges', chevron: true, attrs: attrs || 'data-rivals' }; };

  // ---- friend leagues (SOCIAL.md): a private week board for up to 20 players, made from a link ----
  function leagueSheet(conn, o) {
    o = o || {};
    return sheet({ title: 'Leagues', onClose: o.onClose, body: (b, close) => {
      let list = conn.social.myLeagues();
      const draw = () => {
        b.innerHTML = `<p class="mms-p mms-small">A league is a private week board for you and up to 19 friends, in every game. The board starts again each Monday. Send the link to your group.</p>
          ${list.length ? `<div class="mms-paper" style="padding:0;overflow:hidden">${list.map(l => `<div class="mms-prow"><span><b>${esc(l.name)}</b>${l.members != null ? `<br><span class="mms-tiny mms-ink-2" style="font-weight:400">${esc(plural(l.members, 'player'))}</span>` : ''}</span>
            <span class="mms-row" style="flex-wrap:nowrap"><button class="mms-btn mms-btn--sm" data-lcopy="${esc(l.code)}">Copy link</button><button class="mms-btn mms-btn--sm" data-lleave="${esc(l.code)}">Leave</button></span></div>`).join('')}</div>` : ''}
          ${field('mms-ln', 'Start a league', 'maxlength="24" placeholder="Tuesday Nets"')}<button class="mms-cta" data-lnew>Start the league</button>`;
        const inp = b.querySelector('#mms-ln'); inp.addEventListener('keydown', e => { if (e.key === 'Enter') make(); });
      };
      const link = code => conn.social.link(o.url || root.location.href.split('?')[0], { league: code });
      const make = async () => { const inp = b.querySelector('#mms-ln'), err = b.querySelector('[data-err="mms-ln"]'); err.textContent = '';
        try { const l = await conn.social.createLeague(inp.value); list = conn.social.myLeagues(); await refresh(); copy(link(l.code), `${l.name} is ready. Link copied: send it to your group.`); if (o.onChange) o.onChange(); }
        catch (e) { err.textContent = e.status === 0 ? 'No connection. Try again in a moment.' : e.message; } };
      const refresh = async () => { try { list = (await conn.social.leagues()).leagues; } catch (e) { /* the device copy */ } draw(); };
      on(b, '[data-lnew]', 'click', make);
      on(b, '[data-lcopy]', 'click', (e, t) => copy(link(t.dataset.lcopy), 'League link copied'));
      on(b, '[data-lleave]', 'click', async (e, t) => { try { await conn.social.leaveLeague(t.dataset.lleave); await refresh(); if (o.onChange) o.onChange(); } catch (err) { toast(err.message); } });
      draw(); refresh();
    } });
  }
  const leaguesRow = (conn, attrs) => { const mine = conn.social.myLeagues().map(l => l.name);
    return { icon: 'trophy', title: 'Leagues', value: !mine.length ? 'Start one' : mine.length < 3 ? mine.join(', ') : `${mine[0]} and ${mine.length - 1} more`, chevron: true, attrs: attrs || 'data-leagues' }; };
  // the You tab row for a game's settings list: "Clubs", with the player's clubs as the value
  const clubsRow = (conn, attrs) => { const mine = conn.social.myClubs().map(s => M.clubs.get(s).name);
    return { icon: 'flag', title: 'Clubs', value: !mine.length ? 'Join one' : mine.length < 3 ? mine.join(', ') : `${mine[0]} and ${mine.length - 1} more`, chevron: true, attrs: attrs || 'data-clubs' }; };

  // ---- group clubs: a private board with a 6-character code ----
  function clubSheet(conn, mode, done) {
    return sheet({ title: mode === 'create' ? 'Start a group club' : 'Join with a group code', onClose: done, body: (b, close) => {
      b.innerHTML = mode === 'create'
        ? `<p class="mms-p">A group club is a private board for your group chat. You get a code and a link to share.</p>${field('mms-cn', 'Club name', 'maxlength="30" placeholder="Tuesday Hitters"')}<button class="mms-cta" data-go>Start the club</button>`
        : `<p class="mms-p">Enter the 6-character code from your group.</p>${field('mms-cc', 'Club code', 'maxlength="6" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABC234"')}<button class="mms-cta" data-go>Join</button>`;
      const go = async () => {
        const inp = b.querySelector('input'), err = b.querySelector('.mms-error'); err.textContent = '';
        try {
          await conn.identity.ensure();
          const c = mode === 'create' ? await conn.social.createClub(inp.value) : await conn.social.joinClub(inp.value.trim());
          if (mode === 'create') {
            b.innerHTML = `<p class="mms-p">${esc(c.name)} is ready. Share the code or the link in your group chat.</p><p class="mms-code">${esc(c.code)}</p><button class="mms-cta" data-link>Copy the club link</button><button class="mms-btn mms-btn--block" data-done>Done</button>`;
            b.querySelector('[data-link]').onclick = () => copy(conn.social.link(root.location.href.split('?')[0], { club: c.code }), 'Club link copied');
            b.querySelector('[data-done]').onclick = () => close(c);
          } else { toast('You joined ' + c.name); close(c); }
        } catch (e) { err.textContent = e.status === 0 ? 'No connection. Try again in a moment.' : e.message; }
      };
      b.querySelector('[data-go]').onclick = go; b.querySelector('input').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    } });
  }

  // ---- the percentile line ----
  function pline(res, conn) {
    const node = el('<div class="mms-pline"><div class="mms-pline__track"><div class="mms-pline__fill"></div><div class="mms-pline__dot"></div></div><div class="mms-pline__ticks"><span>0%</span><span>50%</span><span>100%</span></div><p class="mms-pline__text"></p></div>');
    node.set = r => {
      const fill = node.querySelector('.mms-pline__fill'), dot = node.querySelector('.mms-pline__dot'), text = node.querySelector('.mms-pline__text');
      const pending = r === undefined, show = r && r.status !== 'flagged' && r.status !== 'practice' && r.total;
      node.classList.toggle('mms-pline--pending', pending);
      node.querySelector('.mms-pline__track').hidden = !(pending || show); node.querySelector('.mms-pline__ticks').hidden = !(pending || show);
      const p = show ? r.percentile : 0; fill.style.width = p + '%'; dot.style.left = p + '%';
      text.textContent = pending ? 'Checking the board' : M.share.percentileLine(r, conn);
    };
    node.set(res);
    return node;
  }

  // ---- the daily card (title screen and hub) ----
  function dailyCard(o) {
    const g = G.get(o.game), t = G.today(o.game, o.key), rec = o.record, done = rec ? `<div class="mms-daily__done"><span class="mms-chip mms-chip--good">Played</span><span>${esc(g.summary(rec))}</span><span data-standing></span></div>` : '';
    return el(`<section class="mms-plate mms-daily" data-game="${g.id}" aria-label="Today's daily">
      <div class="mms-daily__head"><p class="mms-kicker">${esc(t.label)} #${t.no}</p><h2 class="mms-daily__title">${esc(t.headline)}</h2>
        <p class="mms-p mms-small">${esc(t.context)}</p><p class="mms-tiny mms-ink-3">${esc(g.tagline)}. One ranked go.</p>${done}</div>
      <div class="mms-streak${o.streak ? '' : ' mms-streak--off'}"><b>${o.streak || 0}</b><span>Day<br>streak</span></div></section>`);
  }

  // the challenge this player took, on the daily card: the target to beat (a challenge from an earlier day is a practice round)
  function chStrip(conn, game, key) {
    const ch = conn && conn.social && conn.social.activeChallenge(game); if (!ch) return '';
    return `<p class="mms-l3__ch">${icon('flag')}<span><b>Beat ${esc(ch.from)}</b>${DOT}${esc(ch.target)}${ch.day !== key ? `${DOT}a practice round of No. ${ch.no}` : ''}</span><button class="mms-iconbtn" data-dropch aria-label="Drop the challenge">${icon('close')}</button></p>`;
  }
  // ---- title screen (Matchday, core/MENUS-REDESIGN.md): logo and the player at the top, the daily as a lower third at the bottom.
  // The card holds the facts (o.facts, icons), the streak, the game's own row (o.inCard, for example the helper) and the one orange
  // button. The guided first match is one row above it (o.newTo). The game draws its own tab bar (MMStudiosUI.tabbar).
  function title(mount, o) {
    const g = G.get(o.game), store = o.store, conn = o.conn || (store && store.conn);
    const born = Date.now(); let acted = false; // when this screen was made; set once the player taps an action on it
    function draw() {
      // the keyboard focus survives a redraw: note the focused control by its data-* key and focus the same one after
      const fa = doc.activeElement, fkey = fa && mount.contains(fa) ? [...fa.attributes].filter(x => x.name.startsWith('data-')).map(x => `[${x.name}${x.value ? `="${CSS.escape(x.value)}"` : ''}]`).join('') : '';
      try { drawNow(); } finally { if (fkey) { const n = mount.querySelector(fkey); if (n) n.focus(); } }
    }
    function drawNow() {
      const key = M.dateKey();
      let live = !!store && store.state(key) === 'live';
      // A ranked go that is not running in this page (a reload, a new page, a quit) cannot resume: it ends now, as it stood.
      // A game that shows this screen as a pause menu passes onResume, and the main button goes back to the match.
      const resumable = live && o.onResume && store.running && store.running(key);
      // a go that started after this screen was made was started from it (the late redraw after store.sync): never end that one
      const L = live ? (store.live ? store.live() : store.local && store.local.live ? store.local.live() : null) : null, startedHere = !!L && L.at >= born;
      if (live && !resumable && !startedHere && store.leave) { store.leave(key); live = false; }
      const rec = store ? store.record(key) : null, t = G.today(g.id, key), streak = store ? store.streak(key) : 0;
      // the streak freeze, quietly in the cell: how many are held, or that one kept the streak in the last two days (docs/systems-design.md 2.4)
      const fz = store && store.freeze ? store.freeze(key) : null, fzText = !fz ? '' : fz.have ? `${fz.have} ${fz.have === 1 ? 'freeze' : 'freezes'}` : fz.used && fz.used >= M.addDays(key, -2) ? 'Freeze used' : '';
      mount.innerHTML = '';
      const col = el(`<div class="mms mms-col mms-tl" data-game="${g.id}"></div>`);
      const me = conn && !conn.noApi ? `<button class="mms-x" data-me aria-label="${esc(conn.identity.player() && conn.identity.player().handle ? 'Your player: ' + conn.identity.name() : 'Your player')}">${icon('you')}</button>` : '';
      col.append(el(`<div class="mms-tl__top">${o.logo ? `<img class="mms-logo" src="${esc(o.logo.src)}" alt="${esc(o.logo.alt || g.name)}">` : `<h1 class="mms-wordmark">${esc(g.name)}</h1>`}${me}</div>`));
      const low = el('<div class="mms-tl__low"></div>'); col.append(low);
      if (o.newTo && !rec) low.append(el(`<button class="mms-first" data-new><b>${esc(o.newTo.title || 'Your first match')}</b><span>${esc(o.newTo.text || '')}</span>${icon('next')}</button>`));
      const facts = (o.facts ? o.facts(t) : [{ text: t.context }]).filter(Boolean).map(f => `<li>${f.swatch ? `<i class="mms-swatch${f.ball ? ' mms-swatch--ball' : ''}" style="background:${esc(f.swatch)}"></i>` : f.pip ? `<i class="mms-pip mms-pip--${esc(f.pip)}" aria-hidden="true"></i>` : f.icon ? icon(f.icon) : ''}${esc(f.text)}</li>`).join('');
      const seed = o.seed ? o.seed(t) : '';
      const ctaLabel = rec ? 'See the board' : resumable ? 'Back to the match' : o.cta || g.cta;
      const card = el(`<section class="mms-l3" data-game="${g.id}" aria-label="Today's daily">
        <div class="mms-l3__hd"><div><p class="mms-kicker">${esc(t.label)}${DOT}No. ${t.no}</p><h2 class="mms-l3__title">${esc(o.headline ? o.headline(t) : t.headline)}${seed ? `<span class="mms-l3__seed">${esc(seed)}</span>` : ''}</h2></div>
          <div class="mms-cell${streak ? '' : ' mms-cell--off'}${fzText ? ' mms-cell--fz' : ''}" role="img" aria-label="Day streak ${streak}${fzText ? `, ${fzText === 'Freeze used' ? 'a streak freeze kept it' : fzText.replace('freeze', 'streak freeze')}` : ''}"><b>${streak}</b><span>Streak</span>${fzText ? `<span>${esc(fzText)}</span>` : ''}</div></div>
        ${facts ? `<ul class="mms-facts">${facts}</ul>` : ''}
        ${rec ? `<p class="mms-l3__done"><span class="mms-chip mms-chip--good">${rec.abandoned ? 'Left early' : 'Played'}</span><span>${esc(g.summary(rec))}</span><span data-standing></span></p>` : ''}
        ${chStrip(conn, g.id, key)}
        <div class="mms-slot" data-slot="in-card"></div>
        <button class="mms-cta" data-play>${icon(rec ? 'boards' : 'play')}${esc(ctaLabel)}</button>
        ${rec ? '<button class="mms-qb mms-qb--ghost" data-replay>Practice replay</button>' : ''}</section>`);
      // friends and rivals (2026-11-17): what waits for the player and the replies since the last look, above the daily card
      hooks[g.id] = { play: o.onPlay, replay: o.onReplay, archive: o.onArchive, board: o.onBoard, store };
      if (conn && !conn.noApi) { const rv = el('<div class="mms-slot" data-slot="rivals"></div>'); low.append(rv); rivalStrip(rv, conn, { game: g.id, max: 2, onOpen: () => { boardNext.scope = 'friends'; if (o.onBoard) o.onBoard(); } }); }
      low.append(card);
      // the game's row in the card (the helper picker), and the old slot under it. Called on every draw, because the title redraws
      // when the server answers; the game fills the slot again each time.
      const slot = card.querySelector('[data-slot="in-card"]');
      if (o.inCard) o.inCard(slot, { key, record: rec, live, game: g.id }); if (!slot.childNodes.length) slot.remove();
      if (o.afterCard) { const s2 = el('<div class="mms-slot" data-slot="after-card"></div>'); low.append(s2); o.afterCard(s2, { key, record: rec, live, game: g.id }); if (!s2.childNodes.length) s2.remove(); }
      // the Daily loop (docs/systems-design.md 2.4): every earlier Daily as practice (o.onArchive). The "Today's goals" row is hidden
      // (Nelson, 2026-11-16): the goals still run, give points and show their messages; goalsSheet() stays for a later return
      if (o.onArchive) low.append(el(rows([{ icon: 'today', title: 'Earlier Dailies', attrs: 'data-archive' }])));
      if (o.secondary && o.secondary.length) { const trio = el('<div class="mms-trio"></div>'); o.secondary.forEach((b, i) => trio.append(el(`<button class="mms-btn" data-sec="${i}">${esc(b.label)}</button>`))); low.append(trio); }
      if (o.links && o.links.length) { const lk = el('<nav class="mms-links"></nav>'); o.links.forEach((b, i) => lk.append(el(`<button class="mms-link" data-link="${i}">${esc(b.label)}</button>`))); low.append(lk); }
      mount.append(col);
      on(col, '[data-play]', 'click', () => (rec ? o.onBoard && o.onBoard() : resumable ? o.onResume() : o.onPlay && o.onPlay()));
      on(col, '[data-replay]', 'click', () => (o.onReplay || o.onPlay)());
      on(col, '[data-dropch]', 'click', () => { conn.social.dropChallenge(o.game); draw(); }); // this game's challenges only (one game's x never drops another's)
      on(col, '[data-new]', 'click', () => o.newTo.onClick && o.newTo.onClick());
      on(col, '[data-sec]', 'click', (e, t2) => o.secondary[+t2.dataset.sec].onClick());
      on(col, '[data-link]', 'click', (e, t2) => o.links[+t2.dataset.link].onClick());
      on(col, '[data-me]', 'click', () => account(conn, { onChange: draw }));
      on(col, '[data-goals]', 'click', () => goalsSheet(conn ? conn.backend : M.browserBackend()));
      on(col, '[data-archive]', 'click', () => archiveSheet(g.id, store, o.onArchive, o.headline));
      if (rec && store && store.result) store.result(key).then(r => { const s = card.querySelector('[data-standing]'); if (s && r && r.total > 1) s.textContent = `beat ${r.percentile}%`; });
    }
    draw();
    // an archive link (?day=YYYY-MM-DD): that day's Daily as a practice round, one tap away; asked once a page
    const linkDay = o.onArchive && !title.linked && M.archive.fromLink(g.id); if (linkDay) { title.linked = true; dayLinkSheet(g.id, store, linkDay, o.onArchive); }
    // the server's answer can arrive after the player has acted (up to the request timeout): then the screen is no longer theirs
    mount.addEventListener('click', e => { if (e.target.closest('[data-play], [data-replay], [data-sec], [data-link], [data-new]')) acted = true; }, true);
    if (store && store.sync) store.sync(M.dateKey()).then(() => { if (!acted) draw(); }).catch(() => {});
    return { refresh: draw };
  }

  // ---- the Daily loop sheets (docs/systems-design.md 2.4): light, no pressure ----
  const dayLabel = key => new Date(Date.parse(key)).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  // today's goals: one from each game, where each stands, and the experience points they gave
  function goalsSheet(be) {
    const GL = M.goals.today(be);
    return sheet({ title: "Today's goals", body: b => {
      b.innerHTML = rows(GL.map(x => ({ title: x.text, sub: x.gameName, value: x.done ? 'Done' : `${x.n} of ${x.need}` })))
        + `<p class="mms-hint">New goals at 00:00 UTC. Each gives ${M.goals.XP} experience points.${M.xp.total(be) ? ` You have ${M.xp.total(be)}.` : ''}</p>`;
    } });
  }
  // every earlier Daily of a game, newest first, with your result; a tap plays it as practice (onPick(day))
  function archiveSheet(game, store, onPick, headline) { // headline(t): the game's own words for a day (the title's o.headline), else the registry's
    const g = G.get(game), list = M.archive.days(game, M.dateKey(), 60);
    return sheet({ title: 'Earlier Dailies', body: (b, close) => {
      b.innerHTML = `<p class="mms-kicker" style="color:var(--mms-ink-2)">Practice rounds. Your ranked results stay as they are.</p>`
        + (list.length ? rows(list.map(d => { const r = store && store.record(d.key), t = G.today(game, d.key);
          return { title: `No. ${d.no}${DOT}${headline ? headline(t) : t.headline}`, sub: dayLabel(d.key), value: r ? g.summary(r) : 'Not played', attrs: `data-day="${d.key}"` }; })) : '<p class="mms-p">The first Daily is today. Earlier ones appear here from tomorrow.</p>');
      b.querySelectorAll('[data-day]').forEach(x => x.onclick = () => { close('nav'); onPick(x.dataset.day); });
    } });
  }
  // an archive link: the day, what it was, and one action
  function dayLinkSheet(game, store, day, onPick) {
    const g = G.get(game), t = G.today(game, day), r = store && store.record(day);
    try { const u = new URL(root.location.href); u.searchParams.delete('day'); root.history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) { /* no history API */ }
    return sheet({ title: `${t.label}${DOT}No. ${t.no}`, body: (b, close) => {
      b.innerHTML = `<p class="mms-kicker" style="color:var(--mms-ink-2)">${esc(dayLabel(day))}${r ? `${DOT}You: ${esc(g.summary(r))}` : ''}</p><p class="mms-h3">${esc(t.headline)}</p><p class="mms-p">${esc(t.context || '')}</p>
        <button class="mms-cta" data-go>${icon('play')}Play the practice round</button>`;
      b.querySelector('[data-go]').onclick = () => { close('nav'); onPick(day); };
    } });
  }

  // ---- the shared words (CONSISTENCY.md): one word for one thing in every game. The games use these for their own buttons too ----
  const WORDS = { play: 'Play', again: 'Play again', share: 'Share', boards: 'Boards', practice: 'Practice', stats: 'Stats', settings: 'Settings',
    howto: 'How to play', paused: 'Paused', resume: 'Resume', leave: 'Leave', leaveSure: 'Tap again to leave', menu: 'Menu', feedback: 'Send feedback',
    copied: 'Copied. Paste it into your message.', helper: 'Assist' };
  // the level a result was played at, for a result's meta line: "Amateur level" (a record keeps its old helper id; games.js maps it)
  // the assist a result was played at, for a result's meta line: "Assist: Amateur". One word for one meaning (Nelson 2026-11-09): "Assist" is
  // the setting (Beginner, Amateur, Pro, Elite), "Level" only the player level from the rewards ("Level 7"). levelText is the old name
  const assistText = h => { const n = G.levelName ? G.levelName(h) : h; return n ? `Assist: ${n}` : ''; }, levelText = assistText;

  // ---- the result card (Matchday): every result in every game, the daily and the rest. The kicker with a close button, the headline,
  // the game's score panel, a meta line, then one orange action (o.cta) and up to two quiet ones (o.quiet). o.before: a node or trusted
  // markup above the card. o.status: a node or trusted markup under the panel, for where a tour stop or a weekly event stands (the stars,
  // the week's best), the same place in every game. o.earned: new awards ({ list, label }), listed under the buttons. Buttons: { label, icon, attrs (trusted; default data-cta / data-q), onClick } ----
  function resultCard(mount, o) {
    const q = (o.quiet || []).slice(0, 2), meta = o.meta || [];
    mount.innerHTML = '';
    if (o.before) mount.append(typeof o.before === 'string' ? el(`<div>${o.before}</div>`) : o.before);
    const col = el(`<div class="mms mms-col mms-res" data-game="${esc(o.game)}" data-core="result">
      <div class="mms-res__hd"><p class="mms-kicker">${esc(o.kicker || '')}</p><button class="mms-x" data-home aria-label="${WORDS.menu}">${icon('close')}</button></div>
      <section class="mms-res__body" aria-live="polite" style="display:flex;flex-direction:column;gap:12px">
        <h1 class="mms-res__h" tabindex="-1">${esc(o.head || '')}</h1>
        <div data-panel></div>
        <div data-status hidden></div>
        ${o.sr ? `<p class="mms-sr">${esc(o.sr)}</p>` : ''}
        <div class="mms-res__meta" data-meta><span class="mms-kicker">${esc(meta[0] || '')}</span><span class="mms-kicker">${esc(meta[1] || '')}</span></div>
        <div data-extra hidden></div></section>
      <div class="mms-res__acts"><button class="mms-cta" ${o.cta.attrs || 'data-cta'}>${icon(o.cta.icon || 'again')}${esc(o.cta.label)}</button>
        ${q.length ? `<div class="mms-duo">${q.map((b, i) => `<button class="mms-qb" ${b.attrs || `data-q="${i}"`}>${b.icon ? icon(b.icon) : ''}${esc(b.label)}</button>`).join('')}</div>` : ''}</div></div>`);
    mount.append(col);
    const panel = col.querySelector('[data-panel]'), acts = col.querySelectorAll('.mms-res__acts button');
    if (typeof o.panel === 'function') o.panel(panel); else if (typeof o.panel === 'string') panel.innerHTML = o.panel; else if (o.panel) panel.append(o.panel);
    const status = col.querySelector('[data-status]');
    if (o.status) { status.hidden = false; if (typeof o.status === 'string') status.innerHTML = o.status; else status.append(o.status); } else status.remove();
    const aw = o.earned && earned(o.earned.list, { label: o.earned.label }); if (aw) col.querySelector('.mms-res__acts').after(aw);
    // the player level (REWARDS.md): the points this result earns arrive with the server's answer, so the strip counts from now
    const lv = o.level !== false && levelStrip({ since: o.levelSince }); if (lv) (aw || col.querySelector('.mms-res__acts')).after(lv);
    if (o.cta.onClick) acts[0].onclick = () => o.cta.onClick();
    q.forEach((b, i) => { if (b.onClick) acts[i + 1].onclick = () => b.onClick(); });
    col.querySelector('[data-home]').onclick = () => o.onHome && o.onHome();
    const [left, right] = col.querySelectorAll('[data-meta] .mms-kicker');
    return { el: col, panel, extra: col.querySelector('[data-extra]'), left, right, cta: acts[0] };
  }

  // ---- the daily result: the result card with the streaks, the board and the percentile line, Share as the one orange action,
  // then Boards and Play again. o.shareLine: one more line for the share text (Scout Swing's
  // matchplay result, "Beat Alba_Tross 2 and 1"); o.status: the result card's status slot (that match, under the panel) ----
  function result(mount, o) {
    const g = G.get(o.game), rec = o.rec, store = o.store, conn = o.conn || (store && store.conn), key = rec.key, T = G.today(g.id, key);
    const head = o.head || (g.headline ? g.headline(rec) : g.summary(rec)), sub = g.subline ? g.subline(rec) : ''; // o.head: the game's verdict when its panel carries the score
    let res = null, prepared = null; // prepared: the challenge link and card, made before the tap (SOCIAL.md)
    const card = resultCard(mount, { game: g.id, kicker: `${T.label}${DOT}No. ${rec.no}${DOT}${o.practice ? 'Practice' : 'Final'}`, head, sr: g.stripText ? g.stripText(rec) : '', before: o.before,
      cta: { label: o.practice && store && store.record(key) ? 'Share the ranked result' : WORDS.share, /* an earlier day with no ranked go (the archive): plain Share */ icon: 'share', attrs: 'data-share', onClick: () => { const ranked = o.practice && store ? store.record(key) : rec; share({ line: o.practice && ranked ? undefined : o.shareLine, /* the ranked go's share does not carry a practice round's match */ game: g.id, rec: ranked || rec, result: res, conn, url: o.url, prepared }); } },
      quiet: [{ label: WORDS.boards, icon: 'boards', attrs: 'data-board', onClick: () => o.onBoard && o.onBoard() }, { label: WORDS.again, icon: 'again', attrs: 'data-again', onClick: () => o.onAgain && o.onAgain() }],
      onHome: o.onHome, status: o.status, earned: o.earned });
    const col = card.el, panel = card.panel;
    if (o.panel) o.panel(panel, rec); else panel.append(el(`<div style="display:flex;flex-direction:column;gap:8px"><p class="mms-p">${esc([sub, g.context(rec)].filter(Boolean).join(DOT))}</p><p class="mms-result__strip" aria-hidden="true">${esc(g.strip(rec))}</p></div>`));
    card.extra.hidden = false; card.extra.style.display = 'contents';
    card.extra.innerHTML = '<div data-pl></div><p class="mms-pline__text mms-res__club" data-rivals hidden></p><div class="mms-vs" data-vs hidden></div><div class="mms-paper" style="padding:0;overflow:hidden" data-waiting hidden></div><p class="mms-p mms-small" data-open hidden></p><section class="mms-paper" data-dayboard hidden></section>';
    const pl = pline(o.practice ? { status: 'practice' } : undefined, conn); col.querySelector('[data-pl]').append(pl);
    if (o.practice) pl.querySelector('.mms-pline__text').textContent = 'Practice. The board keeps your ranked go.';
    const today = M.dateKey(), left = card.left, right = card.right;
    left.textContent = `Day streak ${store ? store.streak(today) : 0}${DOT}MM Studios ${M.studioStreak(conn ? conn.backend : M.browserBackend(), today)}`;
    right.textContent = o.metaRight || (rec.helper && G.levelOf && G.levelOf(rec.helper) ? assistText(rec.helper) : ''); // the assist ("Assist: Amateur"), never the old helper name
    if (!o.practice && store && store.result) store.result(key).then(r => { res = r; pl.set(r); }); else if (!o.practice) pl.set(null);
    // the day in one place (docs/systems-design.md 2.4): today's other Dailies not played yet on this device, as links. Nothing when all are done
    if (key === today) { const be = conn ? conn.backend : M.browserBackend(), open = M.openToday(be, today).filter(x => x.id !== g.id), n = col.querySelector('[data-open]');
      if (open.length) { n.hidden = false; n.innerHTML = `Still open today: ${open.map(x => `<a href="${esc(M.gameHref(x))}" style="color:inherit">${esc(x.name)}</a>`).join(', ')}`; } }
    // an earlier day played as practice (the archive): that day's board, the top five
    if (o.practice && key < today && conn && !conn.noApi && conn.social) { const n = col.querySelector('[data-dayboard]');
      conn.social.board(g.id, { day: key }).then(b => { if (!b || !b.rows || !b.rows.length) return; n.hidden = false;
        n.innerHTML = `<div class="mms-board__head"><span class="mms-kicker" style="color:var(--mms-paper-ink-2)">The board for No. ${b.no}</span><span class="mms-tiny mms-ink-2">${esc(plural(b.total, 'player'))}</span></div>
          <ol class="mms-board">${b.rows.slice(0, 5).map(r => `<li class="mms-board__row"><span class="mms-board__rank">${r.rank}</span><span class="mms-board__name">${esc(r.name)}</span><span class="mms-board__sum">${esc(r.summary)}</span></li>`).join('')}</ol>`; }).catch(() => {}); }
    // a challenge this player took for this day: the head-to-head, once the server has the go (SOCIAL.md)
    const ch = conn && conn.social && conn.social.activeChallenge(g.id, key), vsNode = col.querySelector('[data-vs]');
    if (ch && !conn.noApi) (o.practice && store && store.challengeResult ? store.challengeResult(key) : store && store.result ? store.result(key).then(() => conn.social.challenge(ch.code)) : Promise.resolve(null))
      .then(v => vsBlock(vsNode, v, { conn, rec: o.practice && store && store.lastRound && store.lastRound(key) ? store.lastRound(key).rec : rec, url: o.url, onAgain: o.onAgain })).catch(() => {});
    // challenges sent to this player in this game that still wait (a Rematch, Send it back): "Bogey_Man sent you a rematch" with Play.
    // After the reply to this day's challenge, so the one just played is not in the list
    if (conn && !conn.noApi && conn.social && conn.social.rivals && conn.identity && conn.identity.player && conn.identity.player()) {
      const after = o.practice && store && store.challengeResult ? store.challengeResult(key) : store && store.result ? store.result(key) : Promise.resolve(null), wn = col.querySelector('[data-waiting]');
      after.catch(() => null).then(() => conn.social.rivals()).then(r => { const w = (r.invites || []).filter(i => i.status === 'waiting' && i.game === g.id).slice(0, 2); if (!w.length || !wn) return;
        wn.hidden = false; wn.innerHTML = w.map(i => `<div class="mms-prow"><span><b>${esc(i.say || i.from)}</b><br><span class="mms-tiny mms-ink-2" style="font-weight:400">No. ${i.no}${DOT}${esc(i.summary)}${i.round ? `${DOT}a challenge round` : ''}</span></span>
          <button class="mms-btn mms-btn--sm" data-playch="${esc(i.code)}">Play</button></div>`).join('');
        on(wn, '[data-playch]', 'click', (e, t) => { root.location.href = new URL(`${g.path || '/'}?challenge=${encodeURIComponent(t.dataset.playch)}`, root.location.href).href; }); }).catch(() => {}); }
    // today against your rivals, for a ranked go: "You beat 3 of your 5 rivals today" (SOCIAL.md "Rivals")
    if (!o.practice && conn && !conn.noApi && conn.social.rivalsToday && store && store.result) store.result(key).then(r => (r && r.status !== 'flagged' ? conn.social.rivalsToday(g.id, key) : null))
      .then(t => { const n = col.querySelector('[data-rivals]'); if (!t || !t.line || !n) return; n.hidden = false; n.innerHTML = `${icon('flag')}<span><b>${esc(t.line)}</b></span>`; }).catch(() => {});
    // a practice or archive round: "Make a challenge" from this round (two taps: make it, then share it, because a phone shares only
    // straight from a tap). A rematch round is a challenge already: it went to the rival, and Share sends its link too
    const lr = o.practice && store && store.lastRound ? store.lastRound(key) : null, ctaSet = (label, ic) => { card.cta.innerHTML = `${icon(ic || 'share')}${esc(label)}`; };
    if (lr && conn && !conn.noApi) {
      ctaSet('Make a challenge', 'flag');
      card.cta.onclick = async () => {
        if (prepared) return share({ line: o.shareLine, game: g.id, rec: lr.rec, result: null, conn, url: o.url, prepared });
        card.cta.disabled = true;
        try { const made = await conn.social.createChallenge(g.id, null, { round: { record: lr.rec, inputs: lr.inputs } }); prepared = await prepareFrom(conn, made, o.url); ctaSet('Share the challenge'); toast('Your challenge is ready.'); }
        catch (e) { toast(e.code === 'under_review' ? 'This round is under review, so it cannot be a challenge.' : e.status === 0 ? 'No connection. Try again in a moment.' : e.message); }
        card.cta.disabled = false;
      };
      if (store.rematchResult) store.rematchResult(key).then(rm => { if (!rm) return;
        vsNode.hidden = false; vsNode.append(el(`<p class="mms-ch__vs">Rematch sent to ${esc(rm.toName || rm.sentTo)}. It waits in their Rivals list.</p>`));
        return prepareFrom(conn, rm, o.url).then(x => { prepared = x; ctaSet('Share the rematch'); }); }).catch(() => {});
    }
    // the share link and card: a challenge for the ranked go, made before the tap (a phone shares only straight from the tap)
    if (!lr && conn && !conn.noApi && store && store.result && key === M.dateKey()) store.result(key).then(r => (r && r.status !== 'flagged' ? prepareShare(conn, g.id, key, o.url) : null)).then(x => { prepared = x; }).catch(() => {});
    // friends and rivals (2026-11-17). The first share on a device asks for a name first ("Your friend sees Guest 98KT"); the share then
    // runs from the sheet's own tap, with the card made again under the new name (a phone shares only straight from a tap)
    if (conn && !conn.noApi) card.cta.addEventListener('click', e => {
      if (!needsName(conn)) return;
      e.stopImmediatePropagation();
      nameFirst(conn, `Your friend sees ${conn.identity.name()}. Pick a name, and the challenge shows it.`, { skip: `Share as ${conn.identity.name()}`,
        next: { label: 'Share', run: () => card.cta.click(), ready: () => (prepared ? prepareFrom(conn, { code: prepared.code }, o.url).then(x => { prepared = x; }) : null) } });
    }, true);
    // a go the player chose to send from Friends and rivals before playing it: it goes once the server has it
    const later = !o.practice && conn && !conn.noApi && conn.social.sendLaterFor ? conn.social.sendLaterFor(g.id, key) : null;
    if (later && store && store.result) store.result(key).then(r => (r && r.status !== 'flagged' ? conn.social.sendGo(g.id, key, later.to) : null))
      .then(x => { if (!x) return; conn.social.dropSendLater(); vsNode.hidden = false; vsNode.append(el(`<p class="mms-ch__vs">Sent to ${esc(later.toName)}. It waits in their list.</p>`)); }).catch(() => {});
    return { el: col, panel };
  }

  // ---- the pause sheet (every game): where the match stands, Resume as the one orange action, Settings and How to play, then Leave.
  // Leaving a ranked go asks twice and says it counts as it stands (o.ranked, o.standing). o.onClose(v): v is 'resume' (Resume, Close,
  // Escape or a tap outside count as resume too: v is undefined), 'nav' (Settings, How to play or the extra action) or 'quit'.
  // o.extra: one action of the game's own, a quiet button under Resume ({ label, icon, disabled, onClick }: Swing's Restart or Re-tee) ----
  function pause(o) {
    const s = sheet({ title: WORDS.paused, onClose: v => o.onClose && o.onClose(v), body: (b, close) => {
      b.innerHTML = `${o.where ? `<p class="mms-kicker" style="color:var(--mms-ink-2)" data-where>${esc(o.where)}</p>` : ''}
        <button class="mms-cta" data-resume>${icon('play')}${WORDS.resume}</button>
        ${o.extra ? qb(o.extra.label, o.extra.icon || 'again', 'data-extra' + (o.extra.disabled ? ' disabled' : '')) : ''}
        <div class="mms-duo">${qb(WORDS.settings, 'gear', 'data-set')}${qb(WORDS.howto, 'help', 'data-help')}</div>
        ${qb(WORDS.leave, '', 'data-quit', 'mms-qb--ghost')}<p class="mms-hint" data-note style="text-align:center" hidden></p>`;
      b.querySelector('[data-resume]').onclick = () => close('resume');
      if (o.extra) b.querySelector('[data-extra]').onclick = () => { close('nav'); o.extra.onClick(); }; // the game's own action
      b.querySelector('[data-set]').onclick = () => { close('nav'); if (o.onSettings) o.onSettings(); };
      b.querySelector('[data-help]').onclick = () => { close('nav'); if (o.onHelp) o.onHelp(); };
      const q = b.querySelector('[data-quit]');
      q.onclick = () => {
        if (o.ranked && q.dataset.sure !== '1') { q.dataset.sure = '1'; q.textContent = WORDS.leaveSure; q.classList.replace('mms-qb--ghost', 'mms-qb--danger'); const n = b.querySelector('[data-note]'); n.hidden = false; n.textContent = `Your ranked go counts as it stands: ${o.standing || ''}.`; return; }
        close('quit'); if (o.onLeave) o.onLeave();
      };
    } });
    s.el.dataset.core = 'pause';
    return s;
  }

  // ---- How to play (every game): the header with the Touch and Desktop choice, the game's drawn cards (o.cards(mode) gives
  // howCards items), then the game's own block (o.after(box, mode)). The choice redraws the cards here; o.onMode(mode) keeps it ----
  function howto(mount, o) {
    let mode = o.mode === 'keys' ? 'keys' : 'touch';
    const col = el('<div class="mms-col" data-core="howto" style="width:100%"></div>'), bar = appbar({ title: WORDS.howto, onBack: o.onBack });
    const seg = segmented({ label: 'Controls', items: [{ id: 'touch', label: 'Touch' }, { id: 'keys', label: 'Desktop' }], value: mode, onChange: m => { mode = m; draw(); if (o.onMode) o.onMode(m); } });
    seg.classList.add('mms-tabs--sm'); seg.addEventListener('keydown', e => { if (/^Arrow/.test(e.key)) e.stopPropagation(); }); // the arrows are handled here; a game's own roving keys must not move twice
    bar.append(seg);
    const body = el('<div class="mms-col" style="width:100%" data-howbody></div>');
    function draw() {
      body.innerHTML = howCards(o.cards(mode));
      if (o.after) { const box = el('<div class="mms-col" style="width:100%" data-howafter></div>'); body.append(box); o.after(box, mode); if (!box.childNodes.length) box.remove(); }
    }
    draw(); col.append(bar, body); mount.innerHTML = ''; mount.append(col);
    return { el: col, get mode() { return mode; } };
  }

  // ---- the settings panel (the You tab, every game), in one order: Play (the game's rows), Sound (the game's sound rows, as given),
  // Access (the three core switches), More (How to play, the game's lab, Your player, Clubs, Leagues, Send feedback, Privacy), then the
  // publisher line and the build. The core binds its own rows; the game binds the rows it passed. o.onChange() redraws; o.onAccess(P) gets
  // the new access settings; o.details() gives this device's details for a report (or a promise of them); o.feedback() gives the feedback
  // sheet's { screen, device }. Send feedback opens the telemetry sheet (core/TELEMETRY.md), with Copy details in it; with no telemetry
  // module it copies the details ----
  function settings(mount, o) {
    const conn = o.conn, api = !!conn && !conn.noApi, AC = M.access, A = AC ? AC.init() : null;
    const sect = (t, items) => { const it = (items || []).filter(Boolean); return it.length ? `<p class="mms-sect">${esc(t)}</p>${rows(it)}` : ''; };
    const acc = (k, t, ic, on) => ({ icon: ic, title: t, value: A.chosen[k] ? '' : 'Auto', html: switchHtml(on, t, `data-acc="${k}"`) });
    const col = el(`<div class="mms-col" data-core="settings" style="width:100%">${sect('Play', o.play)}${sect('Sound', o.sound)}
      ${A ? sect('Access', [acc('motion', 'Reduce motion', 'motion', A.reduceMotion), acc('text', 'Larger text', 'text', A.largeText), acc('contrast', 'High-contrast HUD', 'contrast', A.highContrast)]) : ''}
      ${sect('More', [{ icon: 'help', title: WORDS.howto, attrs: 'data-go="howto"' }, o.lab ? { icon: 'lab', title: o.lab.title, attrs: 'data-go="lab"' } : null,
        rwStore() ? { icon: 'bag', title: 'Kit and upgrades', value: `Level ${rwStore().view().level}`, attrs: 'data-go="kit"' } : null,
        api ? { icon: 'you', title: 'Your player', attrs: 'data-go="me"' } : null, api ? leaguesRow(conn, 'data-go="leagues"') : null, /* Rivals moved to Boards, Friends and rivals (2026-11-17) */
        { icon: 'report', title: WORDS.feedback, attrs: 'data-go="feedback"' }, { icon: 'flag', title: 'Privacy', attrs: 'data-go="privacy"' }])}
      ${foot(o.foot || [])}</div>`);
    mount.innerHTML = ''; mount.append(col);
    const changed = sel => { if (o.onChange) o.onChange(); root.requestAnimationFrame(() => { const n = doc.querySelector(`[data-core="settings"] ${sel}`); if (n) n.focus({ preventScroll: true }); }); }; // the focus stays on the same control
    on(col, '[data-acc]', 'click', (e, t) => { const k = t.dataset.acc, now = AC.init(), cur = { motion: now.reduceMotion, text: now.largeText, contrast: now.highContrast }[k];
      AC.set(null, k, !cur); const P = AC.init(); if (o.onAccess) o.onAccess(P); changed(`[data-acc="${k}"]`); });
    on(col, '[data-go]', 'click', async (e, t) => {
      const g = t.dataset.go;
      if (g === 'howto' && o.onHowto) o.onHowto();
      else if (g === 'lab' && o.lab) o.lab.onClick();
      else if (g === 'me') account(conn, { onChange: o.onChange });
      else if (g === 'kit') kitSheet({ onClose: o.onChange }); // the rewards (REWARDS.md)
      else if (g === 'leagues') leagueSheet(conn, { url: o.leagueUrl, onClose: o.onChange }); // friend leagues (SOCIAL.md)
      else if (g === 'rivals') rivalsSheet(conn, { onClose: o.onChange }); // rivals (SOCIAL.md)
      else if (g === 'feedback') {
        const details = async () => { let text = ''; try { text = o.details ? await o.details() : ''; } catch (err) { text = ''; } return text || root.location.href; };
        const TM = root.MMStudiosTelemetry;
        if (TM && TM.openFeedback) TM.openFeedback(Object.assign({ screen: 'settings' }, o.feedback ? o.feedback() : {}, { details }));
        else copy(await details(), WORDS.copied);
      } else if (g === 'privacy') root.open('https://mmstudios.games/privacy/', '_blank', 'noopener');
    });
    return col;
  }

  // ---- boards: Today (with "Your clubs" under it), Clubs, Friends, Week ----
  // st.club is an open club slug ('r-cricket', CLUBS.md) or a group club code ('ABC234'). An open club board shows the top ten
  // verified results; a group club board shows every result, as before.
  function board(mount, o) {
    const conn = o.conn, games = o.games || [o.game];
    const st = { game: o.game || games[0], scope: o.scope || boardNext.scope || 'today', club: o.club || null, league: o.league || null, division: o.division || 'all', weekGame: games.length > 1 ? 'all' : games[0] };
    boardNext.scope = null; // used once: the title strip's See all opens Friends and rivals
    let leaguesSynced = false; // the Week tab: Everyone, the rival league, then the player's friend leagues (SOCIAL.md)
    st.period = o.period || 'week'; // 'week' (the best 5 days) or 'month' (the best 3 weeks), Nelson 2026-11-03
    const col = el('<div class="mms mms-col" style="width:100%"></div>'); mount.innerHTML = ''; mount.append(col);
    const tabs = (items, cur, attr, sub) => `<div class="mms-tabs${sub ? ' mms-tabs--sub' : ''}" role="tablist">${items.map(([id, label]) => `<button class="mms-tab" role="tab" aria-selected="${id === cur}" data-${attr}="${esc(id)}">${esc(label)}</button>`).join('')}</div>`;
    // the level a result was played at (docs/systems-design.md 1.2), as a small badge on its own line under the name (the name keeps its width)
    const levelBadge = lv => (lv ? `<span class="mms-lvl" title="Assist: ${esc(lv)}">${esc(lv)}</span>` : '');
    const chipLabel = id => ((G.BOARD_CHIPS || []).concat(G.HELPER_DIVISIONS || []).find(c => c.id === id) || {}).label || '';
    const rowsHtml = (rows, week) => rows.map(r => `<li class="mms-board__row${r.me ? ' mms-board__row--me' : ''}"><span class="mms-board__rank">${r.rank}</span><span class="mms-board__name">${esc(r.name)}${r.me ? ' <span class="mms-ink-2">(you)</span>' : ''}${week ? '' : levelBadge(r.level)}</span><span class="mms-board__sum">${week ? `${r.points} pts${DOT}${r.weeks != null ? plural(r.weeks, 'week') : plural(r.days, 'day')}` : esc(r.summary) + (r.verified ? ` <span class="mms-verified" title="Score checked by a replay">${icon('check')}<span class="mms-sr">checked</span></span>` : '')}</span></li>`).join('');
    const sport = () => (G.get(st.game) || {}).sport;
    const pick = () => clubPicker(conn, { sport: sport(), onChange: () => { clubs = null; }, onClose: () => { const mine = conn.social.myClubs(); if (M.clubs.get(st.club) && !mine.includes(st.club)) st.club = null; if (!st.club && mine.length) st.club = mine[0]; draw(); } });
    let clubs = null, openSynced = false;
    async function draw() {
      const g = st.scope === 'week' ? null : G.get(st.game), player = conn.identity.player();
      let html = '';
      if (games.length > 1 && st.scope !== 'week') html += tabs(games.map(id => [id, G.get(id).name]), st.game, 'game', true);
      // no Clubs tab since 2026-11-03 (Nelson): rivals and the rival league are the social layer; the club code stays for later (CLUBS.md)
      // Friends and rivals: one group since 2026-11-17 (the scope keeps its old id, friends). Rivals left You, Settings for this tab
      html += tabs([['today', 'Today'], ['friends', 'Friends and rivals'], ['week', 'Week']], st.scope, 'scope').replace('class="mms-tabs"', 'class="mms-tabs mms-tabs--fit"');
      if (st.scope === 'friends' && !conn.noApi) html += '<div data-circle></div>'; // the group first, then its board for the day
      if (st.scope === 'week' && games.length > 1) html += tabs([['all', 'All games']].concat(games.map(id => [id, G.get(id).name])), st.weekGame, 'wgame', true);
      if (st.scope === 'week' && !conn.noApi) {
        if (!leaguesSynced) { leaguesSynced = true; try { await conn.social.leagues(); } catch (e) { /* the device copy */ } }
        const ls = conn.social.myLeagues(); if (st.league && st.league !== '@rivals' && !ls.some(l => l.code === st.league)) st.league = null;
        const chip = (id, label, on) => `<button class="mms-chip" aria-pressed="${on}" data-league="${esc(id)}" style="text-transform:none;letter-spacing:0;font-size:13px;${on ? 'background:var(--mms-cream);color:var(--mms-brown)' : ''}">${esc(label)}</button>`;
        html += tabs([['week', 'This week'], ['month', 'This month']], st.period, 'period', true);
        html += `<div class="mms-row">${chip('', 'Everyone', !st.league)}${chip('@rivals', 'Friends and rivals', st.league === '@rivals')}${ls.map(l => chip(l.code, l.name, l.code === st.league)).join('')}<button class="mms-chip" data-leagues style="text-transform:none;letter-spacing:0;font-size:13px">+ League</button></div>`;
      }
      // one board per Daily with two chips (docs/systems-design.md 1.2): Everyone, and Pro and Elite (ranked among those levels only)
      if (g && g.divisions) { const chip = (id, label) => `<button class="mms-chip" aria-pressed="${st.division === id}" data-div="${esc(id)}" style="text-transform:none;letter-spacing:0;font-size:13px;${st.division === id ? 'background:var(--mms-cream);color:var(--mms-brown)' : ''}">${esc(label)}</button>`;
        html += `<div class="mms-row" role="group" aria-label="Who to rank">${(G.BOARD_CHIPS || []).map(c => chip(c.id, c.label)).join('')}</div>`; }
      if (st.scope === 'club') {
        if (!openSynced && !conn.noApi) { openSynced = true; try { await conn.social.openClubs(); } catch (e) { /* the device copy */ } }
        if (!clubs) { try { clubs = (await conn.social.clubs()).clubs; } catch (e) { clubs = []; } }
        const all = conn.social.myClubs().map(s => ({ id: s, name: M.clubs.get(s).name })).concat(clubs.map(c => ({ id: c.code, name: c.name })));
        if (!all.some(c => c.id === st.club)) st.club = all.length ? all[0].id : null;
        if (all.length) html += `<div class="mms-row">${all.map(c => `<button class="mms-chip" aria-pressed="${c.id === st.club}" data-club="${esc(c.id)}" style="text-transform:none;letter-spacing:0;font-size:13px;${c.id === st.club ? 'background:var(--mms-cream);color:var(--mms-brown)' : ''}">${esc(c.name)}</button>`).join('')}<button class="mms-chip" data-pick style="text-transform:none;letter-spacing:0;font-size:13px">+ Join</button></div>`;
      }
      // "Your clubs" sits above the global list when the player has clubs (short, and theirs), and under it as a prompt when not
      const yoursBox = '', yoursFirst = false; // "Your clubs" left with the Clubs tab (2026-11-03)
      if (yoursFirst) html += yoursBox;
      html += '<section class="mms-paper" aria-live="polite"><div data-list><div class="mms-empty"><div class="mms-skel" style="width:70%"></div><div class="mms-skel" style="width:55%"></div><div class="mms-skel" style="width:62%"></div></div></div></section>';
      if (!yoursFirst) html += yoursBox;
      col.innerHTML = html;
      const list = col.querySelector('[data-list]'), cir = col.querySelector('[data-circle]');
      if (cir) circle(cir, conn, { game: st.game, inviteUrl: o.inviteUrl });
      if (st.scope === 'club' && !st.club) { list.innerHTML = `<div class="mms-empty"><p>A club is a daily board for a community, like r/Cricket. Your ranked result counts on every club you are in.</p><button class="mms-btn" data-pick>Find a club</button><button class="mms-link" data-joinclub>Have a group code?</button></div>`; return; }
      const open = st.scope === 'club' && !!M.clubs.get(st.club);
      try {
        await conn.identity.ensure();
        if (st.scope === 'week') {
          // the board: Everyone, the rival league (scope rivals) or a friend league; this week or this month
          const month = st.period === 'month', rivals = st.league === '@rivals', lgc = !rivals && st.league;
          const w = month ? await conn.social.month({ game: st.weekGame, scope: rivals ? 'rivals' : lgc ? 'league' : 'today', league: lgc || undefined })
            : rivals ? await conn.social.week({ game: st.weekGame, scope: 'rivals' }) : lgc ? await conn.social.leagueWeek(lgc, { game: st.weekGame }) : await conn.social.week({ game: st.weekGame, scope: 'today' });
          const when = month ? 'this month' : 'this week', title = rivals ? 'Friends and rivals' : w.league ? w.league.name : '';
          const sub = rivals ? (w.total > 1 ? 'You, your friends, and everyone who answered a challenge with you.' : 'Send your link, or share a result, to start your group.')
            : w.league ? (w.lastWeek && !month ? `Last week: ${esc(w.lastWeek.name)} won with ${w.lastWeek.points} pts` : 'A private board. It starts again each Monday.') : '';
          const lgHead = title ? `<div class="mms-board__head" style="flex-wrap:wrap;row-gap:2px"><b style="font:700 19px/1.2 var(--mms-font-ui)">${esc(title)}</b><span class="mms-tiny mms-ink-2">${esc(plural(w.total, 'player'))} ${when}</span>
              <span class="mms-tiny mms-ink-2" style="flex-basis:100%">${sub}</span></div>` : '';
          const mName = month ? new Date(Date.parse(w.month + '-01')).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
          list.innerHTML = lgHead + `<div class="mms-board__head"><span class="mms-kicker" style="color:var(--mms-paper-ink-2)">${month ? `${esc(mName)}${DOT}${plural(w.weeks.length, 'week')}` : `Week of ${esc(w.week)}`}</span><span class="mms-tiny mms-ink-2">${month ? `Your best ${w.best} weeks count. Max ${w.max}` : `Your best ${w.best} days count. Max ${w.max}`}</span></div>` +
            (w.rows.length ? `<ol class="mms-board">${rowsHtml(w.rows, true)}${w.me && !w.rows.some(r => r.me) ? '<li class="mms-board__gap">...</li>' + rowsHtml([w.me], true) : ''}</ol>` : `<div class="mms-empty"><p>No dailies played ${when} yet.</p></div>`);
          if (lgc) list.append(el(`<div class="mms-empty" style="padding-top:8px"><div class="mms-row"><button class="mms-btn mms-btn--sm" data-leaguelink>Copy the league link</button><button class="mms-btn mms-btn--sm" data-leaveleague>Leave league</button></div></div>`));
          if (rivals) list.append(el(`<div class="mms-empty" style="padding-top:8px"><button class="mms-btn mms-btn--sm" data-rivalsheet>Records and challenges</button></div>`));
        } else {
          const b = await conn.social.board(st.game, { scope: open ? 'open' : st.scope, club: st.club, division: st.division });
          st.division = b.division;
          // an open club board: the club's name as the heading (a subreddit keeps its case), then the game, the played and member counts
          const head = open ? `<div class="mms-board__head" style="flex-wrap:wrap;row-gap:2px"><b style="font:700 19px/1.2 var(--mms-font-ui)">${esc(b.name)}</b><span class="mms-tiny mms-ink-2">${esc(plural(b.total, 'player'))} today</span>
              <span class="mms-kicker" style="color:var(--mms-paper-ink-2);flex-basis:100%">${esc(g.name)} #${b.no}${b.division && g.divisions ? DOT + esc(chipLabel(b.division)) : ''}${DOT}${esc(plural(b.members, 'member'))}</span></div>`
            : `<div class="mms-board__head"><span class="mms-kicker" style="color:var(--mms-paper-ink-2)">${esc(g.name)} #${b.no}${b.division && g.divisions ? DOT + esc(chipLabel(b.division)) : ''}</span><span class="mms-tiny mms-ink-2">${esc(plural(b.total, 'player'))}</span></div>`;
          const meRow = b.me && !b.rows.some(r => r.me) ? '<li class="mms-board__gap">...</li>' + rowsHtml(b.near.length ? b.near : [b.me]) : '';
          const empty = st.scope === 'friends' ? `<div class="mms-empty"><p>Nobody from your friends and rivals has played today's ${esc(g.name)} yet.</p></div>`
            : open ? `<div class="mms-empty"><p>No checked result in ${esc(b.name)} today yet. The first one sets the mark.</p></div>` : `<div class="mms-empty"><p>Nobody has played today's daily yet. The first result sets the mark.</p></div>`;
          list.innerHTML = head + (b.rows.length ? `<ol class="mms-board">${rowsHtml(b.rows)}${meRow}</ol>` : empty);
          if (b.me && player && !player.handle) list.append(el('<div class="mms-empty" style="padding-top:8px"><button class="mms-btn" data-name>Pick a name for the board</button></div>'));
          if (open) list.append(el(`<div class="mms-empty" style="padding-top:8px"><p class="mms-tiny">Top ten today. Only results checked by a replay count here.</p><div class="mms-row"><button class="mms-btn mms-btn--sm" data-clublink>Copy the club link</button><button class="mms-btn mms-btn--sm" data-leaveopen>Leave club</button></div></div>`));
          else if (st.scope === 'club' && st.club) list.append(el(`<div class="mms-empty" style="padding-top:8px"><div class="mms-row"><span class="mms-chip">Code ${esc(st.club)}</span><button class="mms-btn mms-btn--sm" data-clublink>Copy the club link</button></div></div>`));
          if (st.scope === 'today') yours();
        }
      } catch (e) {
        list.innerHTML = e.code === 'no_api' ? '<div class="mms-empty"><p>Boards are not in this build yet. Your results and streak are saved on this device.</p></div>'
          : `<div class="mms-empty"><p>${e.status === 0 ? 'The board needs a connection. Your results are safe on this device.' : esc(e.message)}</p><button class="mms-btn" data-retry>Try again</button></div>`;
      }
    }
    // "Your clubs" under the global board: your rank in each club today, a tap opens that club's board
    async function yours() {
      const box = col.querySelector('[data-yours]'); if (!box) return;
      let r = null; try { r = await conn.social.clubBoards(st.game); } catch (e) { return; }
      if (!box.isConnected) return;
      box.hidden = false;
      box.innerHTML = `<div class="mms-board__head"><span class="mms-kicker" style="color:var(--mms-paper-ink-2)">Your clubs</span><span class="mms-tiny mms-ink-2">${r.clubs.length} of ${M.clubs.MAX}</span></div>` + (r.clubs.length
        ? `<ol class="mms-board">${r.clubs.map(c => `<li><button type="button" class="mms-board__row mms-board__row--btn" data-goclub="${esc(c.slug)}" style="width:100%;background:none;border-left:0;border-right:0;border-top:0;font:inherit;color:inherit;text-align:left;cursor:pointer">
            <span class="mms-board__rank">${c.me ? esc(M.clubs.ordinal(c.me.rank)) : '-'}</span><span class="mms-board__name">${esc(c.name)}<br><span class="mms-tiny mms-ink-2" style="font-weight:400">${esc(plural(c.members, 'member'))}</span></span>
            <span class="mms-board__sum">${c.me ? `of ${c.total}` : `${c.total} played`} ${icon('next')}</span></button></li>`).join('')}</ol>`
        : `<div class="mms-empty" style="padding-top:4px"><p>Play for your community. Join a club like r/Cricket, and your result counts on its board too.</p><button class="mms-btn mms-btn--sm" data-pick>Find a club</button></div>`);
    }
    on(col, '[data-scope]', 'click', (e, t) => { st.scope = t.dataset.scope; draw(); });
    on(col, '[data-game]', 'click', (e, t) => { st.game = t.dataset.game; st.division = 'all'; draw(); });
    on(col, '[data-wgame]', 'click', (e, t) => { st.weekGame = t.dataset.wgame; draw(); });
    on(col, '[data-div]', 'click', (e, t) => { st.division = t.dataset.div; draw(); });
    on(col, '[data-club]', 'click', (e, t) => { st.club = t.dataset.club; draw(); });
    on(col, '[data-goclub]', 'click', (e, t) => { st.scope = 'club'; st.club = t.dataset.goclub; draw(); });
    on(col, '[data-pick]', 'click', () => pick());
    on(col, '[data-leaveopen]', 'click', async () => { try { await conn.social.leaveOpen(st.club); toast('You left ' + M.clubs.get(st.club).name); st.club = null; draw(); } catch (e) { toast(e.message); } });
    on(col, '[data-newclub]', 'click', () => clubSheet(conn, 'create', c => { if (c) { clubs = null; st.club = c.code; } draw(); }));
    on(col, '[data-joinclub]', 'click', () => clubSheet(conn, 'join', c => { if (c) { clubs = null; st.club = c.code; } draw(); }));
    on(col, '[data-invite]', 'click', () => copy(conn.social.link(o.inviteUrl || root.location.href.split('?')[0]), 'Link copied. Send it to a friend.'));
    on(col, '[data-clublink]', 'click', () => copy(conn.social.link(o.inviteUrl || root.location.href.split('?')[0], { club: st.club }), 'Club link copied'));
    on(col, '[data-name]', 'click', async () => { await askHandle(conn); draw(); });
    on(col, '[data-retry]', 'click', () => draw());
    on(col, '[data-league]', 'click', (e, t) => { st.league = t.dataset.league || null; draw(); });
    on(col, '[data-period]', 'click', (e, t) => { st.period = t.dataset.period; draw(); });
    on(col, '[data-rivalsheet]', 'click', () => rivalsSheet(conn, { game: games.length === 1 ? games[0] : null, inviteUrl: o.inviteUrl }));
    on(col, '[data-leagues]', 'click', () => leagueSheet(conn, { url: o.inviteUrl, onClose: () => { leaguesSynced = false; draw(); } }));
    on(col, '[data-leaguelink]', 'click', () => copy(conn.social.link(o.inviteUrl || root.location.href.split('?')[0], { league: st.league }), 'League link copied'));
    on(col, '[data-leaveleague]', 'click', async () => { try { await conn.social.leaveLeague(st.league); st.league = null; draw(); } catch (e) { toast(e.message); } });
    draw();
    return { refresh: () => { clubs = null; openSynced = false; leaguesSynced = false; return draw(); }, set(o2) { Object.assign(st, o2); return draw(); } };
  }

  // ---- sharing: the text (copy rules checked by the core) plus an image card where the phone can take one ----
  // the challenge link (/c/<code>, with the club and the friend code) and the API's card, made before the player taps Share
  // a challenge made already (a round, a send-back, a rematch): its link page and the API card, ready for the tap
  async function prepareFrom(conn, ch, url) {
    const at = new URL(url || root.location.href);
    let blob = null; try { const r = await fetch(new URL(`${conn.base}/cards/${ch.code}.png?n=${encodeURIComponent(conn.identity.name())}`, root.location.href).href) /* the name in the address: a new name is a new card, not a cached one */; if (r.ok) blob = await r.blob(); } catch (e) { /* the canvas card */ }
    return { code: ch.code, page: new URL(ch.path || '/c/' + ch.code, at.origin).href, blob };
  }
  async function prepareShare(conn, game, key, url) {
    const ch = await conn.social.createChallenge(game, key), at = new URL(url || root.location.href);
    let blob = null; try { const r = await fetch(new URL(`${conn.base}/cards/${ch.code}.png?n=${encodeURIComponent(conn.identity.name())}`, root.location.href).href) /* the name in the address: a new name is a new card, not a cached one */; if (r.ok) blob = await r.blob(); } catch (e) { /* the canvas card */ }
    return { code: ch.code, page: new URL(ch.path, at.origin).href, blob };
  }
  // the link carries the club the result names, else the player's first club, so a friend joins the same board (CLUBS.md)
  function shareClub() { return undefined; } // no club in a shared link since 2026-11-03 (the clubs are off the menus)
  async function share(o) {
    const conn = o.conn, pre = o.prepared || null, club = shareClub(conn, o.result);
    const url = conn ? conn.social.link(pre ? pre.page : o.url || root.location.href.split('?')[0], club) : o.url;
    let text; try { text = M.share.forGame(o.game, o.rec, { result: o.result, url, line: o.line }); } catch (e) { toast(e.message); return 'error'; }
    const nav = root.navigator;
    if (nav.share) {
      try {
        let file = null; if (nav.canShare && o.image !== false) { const blob = pre && pre.blob ? pre.blob : await shareImage(o); file = new File([blob], `${o.game}-${o.rec.key}.png`, { type: 'image/png' }); }
        if (file && nav.canShare({ files: [file] })) { await nav.share({ text, files: [file] }); return 'image'; }
        await nav.share({ text }); return 'text';
      } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
    }
    await copy(text, 'Copied. Paste it in your group chat.'); return 'copied';
  }
  const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  // a 1080 x 1350 card: Easter Brown ground, cream type, one orange note (the strip, the line and Scout)
  async function shareImage(o) {
    const g = G.get(o.game), r = o.rec, res = o.result, W = 1080, H = 1350, c = doc.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    try { await Promise.all(['400 120px "MMS Display"', '600 40px "MMS Inter"', '800 40px "MMS Inter"'].map(f => doc.fonts.load(f))); } catch (e) { /* fallback fonts */ }
    const DISP = '"MMS Display", Georgia, serif', UI = '"MMS Inter", Inter, system-ui, sans-serif';
    x.fillStyle = '#0A0805'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#FF5408'; x.fillRect(0, 0, W, 14);
    try { const ears = await loadImg(asset('mm-ears-cream.png')); x.drawImage(ears, 80, 80, 38, 50); } catch (e) { /* no mark */ }
    x.fillStyle = '#877A78'; x.font = `600 30px ${UI}`; x.textBaseline = 'alphabetic'; x.fillText('MM STUDIOS', 136, 118);
    x.fillStyle = '#C2BAB8'; x.font = `600 34px ${UI}`; x.fillText(`${g.name.toUpperCase()} #${r.no}${DOT}DAILY ${g.mode.toUpperCase()}`, 80, 250);
    x.fillStyle = '#F2EBE8'; x.font = `400 200px ${DISP}`; x.fillText(g.headline ? g.headline(r) : g.summary(r), 72, 450);
    x.fillStyle = '#C2BAB8'; x.font = `400 44px ${UI}`; x.fillText(g.subline ? g.subline(r) : '', 80, 530); x.fillText(g.context(r), 80, 600);
    x.fillStyle = '#FF5408'; x.font = `600 46px ui-monospace, Menlo, monospace`; const strip = g.strip(r); x.fillText(strip.length > 34 ? strip.slice(0, 34) : strip, 80, 720);
    if (res && res.total > 1 && res.status !== 'flagged') {
      x.fillStyle = '#2E2421'; x.beginPath(); x.roundRect(80, 820, 920, 16, 8); x.fill();
      x.fillStyle = '#FF5408'; x.beginPath(); x.roundRect(80, 820, Math.max(16, 920 * res.percentile / 100), 16, 8); x.fill();
      x.beginPath(); x.arc(80 + 920 * res.percentile / 100, 828, 22, 0, Math.PI * 2); x.fill(); x.strokeStyle = '#0A0805'; x.lineWidth = 6; x.stroke();
      x.fillStyle = '#F2EBE8'; x.font = `600 44px ${UI}`; x.fillText(`Beat ${res.percentile}% of today's players`, 80, 920);
    }
    try { const scout = await loadImg(asset('scout-silhouette.svg')); const sh = 330, sw = sh * 0.441; x.drawImage(scout, W - sw - 80, H - sh - 90, sw, sh); } catch (e) { /* no Scout */ }
    x.fillStyle = '#877A78'; x.font = `600 30px ${UI}`; x.fillText(`Same ${g.same || (g.sport === 'tennis' ? 'opponent' : 'deliveries')} for everyone today. One ranked go.`, 80, H - 140); x.fillText('Published by MM Studios', 80, H - 92);
    return new Promise(ok => c.toBlob(ok, 'image/png'));
  }

  // ---- the scorebug numbers for a game that draws its HUD on a canvas (the same values as the --mms-bug-* tokens) ----
  const BUG = { plate: 'rgba(10,8,5,0.86)', line: 'rgba(242,235,232,0.14)', divider: 'rgba(242,235,232,0.1)', radius: 10, cellRadius: 7, tagRadius: 8, lineWidth: 1,
    cream: '#F2EBE8', brown: '#0A0805', orange: '#FF5408', ink2: '#C2BAB8', ink3: '#A0938F', /* ink3: 4.8:1 on the plate over a bright court */ font: '"MMS HUD", "Barlow Condensed", "Arial Narrow", sans-serif', tagFont: '"MMS Inter", Inter, system-ui, sans-serif' };

  // ---- shared parts for game screens (classes in mm-studios.css) ----
  const ICONS = { back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18', menu: 'M4 7h16M4 12h16M4 17h16', next: 'M9 5l7 7-7 7', check: 'M5 12l5 5 9-10',
    sound: 'M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12', mute: 'M4 9v6h4l5 4V5L8 9H4zM17 9l5 6M22 9l-5 6',
    camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', share: 'M12 3v12M7.5 7.5L12 3l4.5 4.5M5 13v7h14v-7', help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01' };
  // Matchday icons (2026-10-23): the tab bar, the facts, the settings rows. One stroke weight, round caps, a 24 px grid
  Object.assign(ICONS, { play: 'M7 4.5v15l13-7.5z', today: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', practice: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    boards: 'M4 20h16M6 20v-5h3v5M10.5 20V9h3v11M15 20v-8h3v8', you: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0', again: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4v4h4',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8',
    flag: 'M5 21V4h11l-2 4 2 4H5', ball: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.5 6.5c3 2 3 9 0 11M18.5 6.5c-3 2-3 9 0 11', wkt: 'M8 5v15M12 5v15M16 5v15M7 5h10',
    court: 'M4 4h16v16H4zM4 12h16M8 4v16M16 4v16', racquet: 'M14.5 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM10.6 11.9L4 18.5l1.5 1.5 6.6-6.6', bat: 'M15.5 3.5l5 5-9.5 9.5-5-5zM8.5 15.5L4 20',
    nets: 'M4 20V5M20 20V5M4 5h16M4 10h16M4 15h16M9 5v15M15 5v15', trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7',
    motion: 'M4 12h4l2-5 4 10 2-5h4', text: 'M4 19L9 5l5 14M6 14h6M15 19l2.5-7 2.5 7M16 17h3', contrast: 'M12 21a9 9 0 1 0 0-18v18zM12 3a9 9 0 0 1 0 18', cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5L12 12l8-4.5M12 12v9',
    star: 'M12 3l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.4l-5.3 2.7 1-5.8-4.2-4.1 5.9-.9z', report: 'M5 20V4h10l-1.5 3.5L15 11H5', lab: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3M7 15h10',
    mix: 'M5 4v16M12 4v16M19 4v16M3 15h4M10 9h4M17 13h4', music: 'M9 18V5l10-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', voice: 'M4 5h16v11H10l-4 4v-4H4z', hand: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11V4.5a1.5 1.5 0 0 1 3 0V12M14 11.5V6a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-.5A5.5 5.5 0 0 1 6 17l-2.3-4a1.5 1.5 0 0 1 2.6-1.5L8 14' });
  // the rewards (REWARDS.md): a kit bag with its handle, and a spool of thread
  Object.assign(ICONS, { bag: 'M4 9h16l-1.5 11h-13zM9 9V7a3 3 0 0 1 6 0v2M4 13h16', thread: 'M7 4h10M7 20h10M8 4v16M16 4v16M8 8l8 3M8 12l8 3M8 16l8-1' });
  const icon = (name, cls) => `<svg class="mms-icon${name === 'play' ? ' mms-icon--fill' : ''}${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name] || ''}"/></svg>`;
  // screen header: an optional back button, the kicker, the headline on its own line
  function head(o) {
    const n = el(`<header class="mms-head">${o.onBack ? `<button class="mms-back" aria-label="${esc(o.backLabel || 'Back')}">${icon('back')}</button>` : ''}<p class="mms-kicker">${esc(o.kicker || '')}</p>${o.right || ''}<h${o.level || 1} class="mms-h${o.level || 1}">${esc(o.title || '')}</h${o.level || 1}></header>`);
    if (o.onBack) n.querySelector('.mms-back').onclick = o.onBack;
    return n;
  }
  // a radio list on paper. items: [{ id, title, meta, desc, right, badge, html }] (html: trusted game markup, for example stars).
  // Arrow keys move and choose, as in a native radio group; only the chosen row is in the tab order.
  function options(mount, o) {
    let value = o.value;
    const list = el(`<div class="mms mms-list" role="radiogroup" aria-label="${esc(o.label || '')}"></div>`);
    const draw = () => {
      const has = o.items.some(it => it.id === value);
      list.innerHTML = o.items.map((it, i) => `<button type="button" class="mms-opt" role="radio" aria-checked="${it.id === value}" tabindex="${it.id === value || (!has && i === 0) ? 0 : -1}" data-id="${esc(it.id)}"${it.disabled ? ' disabled' : ''}>
        <span class="mms-opt__t">${esc(it.title)}${it.badge ? ` <span class="mms-chip">${esc(it.badge)}</span>` : ''}</span>${it.meta ? `<span class="mms-opt__m">${esc(it.meta)}</span>` : ''}${it.desc && (!o.descOnlyChosen || it.id === value) ? `<span class="mms-opt__d">${esc(it.desc)}</span>` : ''}
        <span class="mms-opt__r">${it.right ? esc(it.right) : ''}${it.html || ''}<span class="mms-radio" aria-hidden="true"></span></span></button>`).join('');
    };
    const pick = (id, focus) => { if (id === value) return; value = id; draw(); if (focus) { const b = list.querySelector(`[data-id="${CSS.escape(id)}"]`); if (b) b.focus(); } if (o.onChange) o.onChange(id); };
    list.addEventListener('click', e => { const b = e.target.closest('.mms-opt'); if (b && !b.disabled) pick(b.dataset.id); });
    list.addEventListener('keydown', e => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!step) return; e.preventDefault();
      const ids = o.items.filter(it => !it.disabled).map(it => it.id), i = ids.indexOf(e.target.closest('.mms-opt') && e.target.closest('.mms-opt').dataset.id);
      pick(ids[(i + step + ids.length) % ids.length], true);
    });
    draw(); if (mount) { mount.innerHTML = ''; mount.append(list); }
    return { el: list, get value() { return value; }, set(v) { value = v; draw(); } };
  }
  // step dots for a stepped flow; done steps can be revisited
  function steps(o) {
    const n = el(`<nav class="mms-steps" aria-label="${esc(o.label || 'Steps')}">${Array.from({ length: o.count }, (_, i) => `<button type="button" class="${i < o.current ? 'done' : ''}" ${i === o.current ? 'aria-current="step"' : ''} ${i > o.current && !o.free ? 'disabled' : ''} aria-label="Step ${i + 1} of ${o.count}${o.names && o.names[i] ? ': ' + esc(o.names[i]) : ''}" data-step="${i}"></button>`).join('')}</nav>`);
    n.addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b && !b.disabled && o.onStep) o.onStep(+b.dataset.step); });
    return n;
  }
  // a segmented choice with no tab panel (On/Off, 3D/2D): a radio group that looks like the tabs; arrow keys move and choose
  function segmented(o) {
    let value = o.value;
    const n = el(`<div class="mms-tabs${o.sub ? ' mms-tabs--sub' : ''}" role="radiogroup" aria-label="${esc(o.label || '')}"></div>`);
    const draw = () => { n.innerHTML = o.items.map(it => `<button type="button" class="mms-tab" role="radio" aria-checked="${it.id === value}" tabindex="${it.id === value ? 0 : -1}" data-seg="${esc(it.id)}">${esc(it.label)}</button>`).join(''); };
    const pick = (id, focus) => { if (id === value) return; value = id; draw(); if (focus) n.querySelector(`[data-seg="${CSS.escape(id)}"]`).focus(); if (o.onChange) o.onChange(id); };
    n.addEventListener('click', e => { const b = e.target.closest('[data-seg]'); if (b) pick(b.dataset.seg); });
    n.addEventListener('keydown', e => { const s = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!s) return; e.preventDefault();
      const ids = o.items.map(it => it.id), i = ids.indexOf(value); pick(ids[(i + s + ids.length) % ids.length], true); });
    draw(); Object.defineProperty(n, 'value', { get: () => value }); return n;
  }
  // stat tiles: statTiles([[value, label], ...]) builds the .mms-stats grid (three to a row)
  const statTiles = items => el(`<section class="mms-stats">${items.map(([v, l]) => `<div class="mms-stat"><b>${esc(v == null ? '-' : v)}</b><span>${esc(l)}</span></div>`).join('')}</section>`);
  // a daily calendar from store.stats(today).cal: one square per day, a legend with only the states the game uses
  function calendar(cal, o) {
    o = o || {}; const g = o.game ? G.get(o.game) : null, today = o.today || M.dateKey();
    const NAME = { won: 'won', lost: 'lost', left: 'left early', played: 'played', none: 'not played' };
    const states = g && !g.hasWins ? ['played', 'left', 'none'] : ['won', 'lost', 'left', 'none'], counts = {};
    cal.forEach(c => { counts[c.state] = (counts[c.state] || 0) + 1; });
    const day = k => new Date(Date.parse(k)).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const summary = states.filter(s => counts[s]).map(s => `${counts[s]} ${NAME[s]}`).join(', ');
    return el(`<div class="mms-calp"><div class="mms-cal" role="img" aria-label="Last ${cal.length} days: ${esc(summary)}">${cal.map(c => `<i class="${c.state}${c.key === today ? ' today' : ''}" title="${esc(day(c.key))}: ${NAME[c.state]}${c.rec && g ? DOT + esc(g.summary(c.rec)) : ''}"></i>`).join('')}</div>
      <p class="mms-legend" aria-hidden="true">${states.map(s => `<span><i class="${s}"></i>${NAME[s][0].toUpperCase() + NAME[s].slice(1)}</span>`).join('')}</p></div>`);
  }
  // drawn stars (no glyphs): stars(2) = two of three lit
  const stars = (on, of, big) => el(`<span class="mms-stars${big ? ' mms-stars--big' : ''}" role="img" aria-label="${on} of ${of || 3} stars">${Array.from({ length: of || 3 }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</span>`);

  // ---- Matchday parts (core/MENUS-REDESIGN.md) ----
  // the screen header: back (optional), the title (it takes the focus on a new screen), one thing on the right (trusted markup)
  function appbar(o) {
    const n = el(`<header class="mms-appbar">${o.onBack ? `<button class="mms-back" data-appback aria-label="${esc(o.backLabel || 'Back')}">${icon('back')}</button>` : ''}<h${o.level || 1} class="mms-appbar__t" tabindex="-1">${esc(o.title || '')}</h${o.level || 1}>${o.right || ''}</header>`);
    if (o.onBack) n.querySelector('[data-appback]').onclick = o.onBack;
    return n;
  }
  // a row: { icon, title, sub, value, html (a control, trusted), chevron, attrs (trusted, makes the row a button) }
  const row = it => { const tag = it.attrs ? 'button' : 'div';
    return `<${tag} class="mms-r"${it.attrs ? ` type="button" ${it.attrs}` : ''}>${it.icon ? icon(it.icon, 'mms-r__i') : ''}<span class="mms-r__t">${esc(it.title)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>${it.value != null && it.value !== '' ? `<span class="mms-r__v">${esc(it.value)}</span>` : ''}${it.html || ''}${it.chevron || it.attrs ? icon('next', 'mms-r__c') : ''}</${tag}>`; };
  const rows = items => `<div class="mms-rows">${items.filter(Boolean).map(row).join('')}</div>`;
  // an on/off switch for a row (role=switch); the game binds the click and redraws
  const switchHtml = (on, label, attrs) => `<button type="button" class="mms-switch" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" ${attrs || ''}></button>`;
  // a quiet button with an icon
  const qb = (label, ic, attrs, cls) => `<button type="button" class="mms-qb${cls ? ' ' + cls : ''}" ${attrs || ''}>${ic ? icon(ic) : ''}${esc(label)}</button>`;
  // tier bars (1-4), drawn
  const bars = (n, label) => `<span class="mms-bars"${label ? ` role="img" aria-label="${esc(label)}"` : ' aria-hidden="true"'}>${[1, 2, 3, 4].map(t => `<i class="${t <= n ? 'on' : ''}"></i>`).join('')}</span>`;
  // the tab bar: items [{ id, label, icon }]. A navigation bar, so the current tab has aria-current="page"
  function tabbar(o) {
    const n = el(`<nav class="mms mms-tabbar" aria-label="${esc(o.label || 'Main')}">${o.items.map(it => `<button type="button" data-tab="${esc(it.id)}">${icon(it.icon)}<span>${esc(it.label)}</span></button>`).join('')}</nav>`);
    const set = id => n.querySelectorAll('[data-tab]').forEach(b => { if (b.dataset.tab === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    n.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b && o.onPick) o.onPick(b.dataset.tab); });
    // friends and rivals (2026-11-17): the challenges waiting and the replies since the last look, as a count on the Boards tab
    const bt = o.items.find(it => it.icon === 'boards'), bb = bt && n.querySelector(`[data-tab="${CSS.escape(bt.id)}"]`);
    if (bb) { const dot = el('<span class="mms-tabbar__badge" data-badge hidden></span>'); bb.append(dot);
      const f = c => { dot.hidden = !c; dot.textContent = c > 9 ? '9+' : String(c); bb.setAttribute('aria-label', c ? `${bt.label}, ${c} new from friends and rivals` : bt.label); }; tabBars.push(f); f(badgeCount()); }
    set(o.current); return { el: n, set, show(v) { n.hidden = !v; } };
  }
  // a picker: a sheet with a radio list; the chosen row shows its description. Picking closes it unless o.stay
  function picker(o) {
    return sheet({ title: o.title, onClose: o.onClose, body: (b, close) => {
      if (o.before) b.append(typeof o.before === 'string' ? el(o.before) : o.before);
      const list = options(null, { label: o.title, items: o.items, value: o.value, descOnlyChosen: o.descOnlyChosen !== false, onChange: id => { if (o.onPick) o.onPick(id); if (!o.stay) setTimeout(() => close('pick'), 140); } });
      b.append(list.el);
      if (o.after) b.append(typeof o.after === 'string' ? el(o.after) : o.after);
      const cur = list.el.querySelector('[aria-checked="true"]') || list.el.querySelector('.mms-opt'); if (cur) cur.focus();
    } });
  }
  // the big scorebug for the pause and the result: rows [{ name, scout, sets: [done scores], cell, on (the cream cell), extra }]
  const bigbug = (rws, o) => { o = o || {};
    return el(`<div class="mms-bigbug${o.sm ? ' mms-bigbug--sm' : ''}" role="img" aria-label="${esc(o.label || '')}">${rws.map(r => `<div class="mms-bigbug__r">${r.name != null ? `<span class="mms-bigbug__n${r.scout ? ' mms-bigbug__n--scout' : ''}">${esc(r.name)}</span>` : ''}${(r.sets || []).map(x => `<span class="mms-bigbug__s">${esc(x)}</span>`).join('')}${r.cell != null ? `<span class="mms-bigbug__p${r.on ? ' mms-bigbug__p--on' : ''}">${esc(r.cell)}</span>` : ''}${r.extra ? `<span class="mms-bigbug__x">${esc(r.extra)}</span>` : ''}</div>`).join('')}</div>`); };
  // drawn help cards: [{ svg (trusted), title, text }]
  const howCards = cards => `<div class="mms-how">${cards.map(c => `<div class="mms-howc">${c.svg}<b>${esc(c.title)}</b><span>${esc(c.text)}</span></div>`).join('')}</div>`;
  const foot = lines => `<div class="mms-foot"><p class="mms-publisher"><img src="${asset('mm-ears-cream.png')}" alt="">Published by MM Studios</p>${(lines || []).map(l => `<p>${esc(l)}</p>`).join('')}</div>`;

  // ---- progression (mm-studios-progress.js, PROGRESSION.md): the tour ladder, the achievements list, the locker, new awards ----
  const dayShort = at => new Date(Date.parse(at)).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  // the tour: rows [{ id, no, title, meta, desc, stars (0-3), state: 'won' | 'next' | 'locked', lock (why it is locked), chip }].
  // Every row is a button; a locked row says what opens it and calls onLocked. The next stop has the orange edge.
  function ladder(rows, o) {
    o = o || {};
    const n = el(`<ol class="mms-list mms-ladder" aria-label="${esc(o.label || 'Stops')}">${rows.map(r => `<li><button type="button" class="mms-opt mms-ladder__row mms-ladder__row--${r.state}" data-stop="${esc(r.id)}"${r.state === 'locked' ? ' aria-disabled="true"' : ''}${r.state === 'next' ? ' aria-current="step"' : ''}>
        <span class="mms-ladder__no" aria-hidden="true">${esc(r.no)}</span>
        <span class="mms-opt__t">${esc(r.title)}${r.chip ? `<span class="mms-ladder__chip">${esc(r.chip)}</span>` : ''}</span>
        ${r.meta ? `<span class="mms-opt__m">${esc(r.meta)}</span>` : ''}
        <span class="mms-opt__d">${esc(r.state === 'locked' && r.lock ? r.lock : r.desc || '')}</span>
        <span class="mms-opt__r">${r.state === 'locked' ? '<span class="mms-ladder__lock">Locked</span>' : stars(r.stars || 0).outerHTML}</span></button></li>`).join('')}</ol>`);
    on(n, '[data-stop]', 'click', (e, t) => { const r = rows.find(x => String(x.id) === t.dataset.stop); if (!r) return; if (r.state === 'locked') { if (o.onLocked) o.onLocked(r); } else if (o.onPick) o.onPick(r); });
    return n;
  }
  // achievements: list from progress.list(): [{ id, name, text, secret, at }]. Earned ones first, then the rest in their order;
  // a secret one shows as "Secret" until it is earned
  function achievements(list, o) {
    o = o || {}; const got = list.filter(a => a.at), rest = list.filter(a => !a.at);
    const medal = on => `<span class="mms-medal${on ? ' on' : ''}" aria-hidden="true">${on ? icon('check') : ''}</span>`;
    const row = a => { const hide = a.secret && !a.at;
      return `<li class="mms-ach__row${a.at ? ' mms-ach__row--on' : ''}">${medal(!!a.at)}<span class="mms-ach__t"><b>${esc(hide ? 'Secret' : a.name)}</b><span>${esc(hide ? (o.secretText || 'Keep playing. This one is a surprise.') : a.text)}</span></span><span class="mms-ach__d">${a.at ? esc(dayShort(a.at)) : '<span class="mms-sr">Not earned yet</span>'}</span></li>`; };
    return el(`<section class="mms-paper mms-ach"><div class="mms-board__head"><span class="mms-kicker" style="color:var(--mms-paper-ink-2)">${esc(o.label || 'Achievements')}</span><span class="mms-tiny mms-ink-2">${got.length} of ${list.length}</span></div>
      <ol class="mms-ach__list">${got.concat(rest).map(row).join('')}</ol></section>`);
  }
  // the locker: groups [{ slot, label, none (a label for "wear nothing", or omit), items: progress.locker() items }].
  // Each group is a radio list; a locked item says how to earn it. onWear(slot, id or null).
  function locker(groups, o) {
    o = o || {};
    const n = el('<div class="mms-locker"></div>');
    groups.forEach(g => {
      const items = (g.none ? [{ id: '', name: g.none, text: g.noneText || '', have: true, worn: !g.items.some(i => i.worn) }] : []).concat(g.items);
      const box = el(`<div><p class="mms-kicker mms-locker__label">${esc(g.label)}<span class="mms-tiny">${g.items.filter(i => i.have).length} of ${g.items.length}</span></p>
        <div class="mms-list" role="radiogroup" aria-label="${esc(g.label)}">${items.map(it => `<button type="button" class="mms-opt${it.have ? '' : ' mms-locker__locked'}" role="radio" aria-checked="${!!it.worn}" data-wear="${esc(it.id)}"${it.have ? '' : ' aria-disabled="true"'}>
          <span class="mms-opt__t">${it.swatch ? `<span class="mms-locker__swatch" style="background:${esc(it.swatch)}" aria-hidden="true"></span>` : ''}${esc(it.name)}</span>
          ${(it.have ? it.text : it.how) ? `<span class="mms-opt__d">${esc(it.have ? it.text : it.how)}</span>` : ''}
          <span class="mms-opt__r">${it.have ? '<span class="mms-radio"></span>' : '<span class="mms-ladder__lock">Locked</span>'}</span></button>`).join('')}</div></div>`);
      on(box, '[data-wear]', 'click', (e, t) => { const it = items.find(x => String(x.id) === t.dataset.wear); if (!it) return; if (!it.have) { if (o.onLocked) o.onLocked(it); return; } if (o.onWear) o.onWear(g.slot, it.id || null); });
      box.querySelector('[role=radiogroup]').addEventListener('keydown', e => { const s = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!s) return; e.preventDefault();
        const bs = [...box.querySelectorAll('[data-wear]:not([aria-disabled])')], i = bs.indexOf(e.target.closest('[data-wear]')); const t = bs[(i + s + bs.length) % bs.length]; if (t) { t.focus(); t.click(); } });
      const bs = [...box.querySelectorAll('[data-wear]')], cur = bs.find(b => b.getAttribute('aria-checked') === 'true') || bs.find(b => !b.hasAttribute('aria-disabled')); bs.forEach(b => { b.tabIndex = b === cur ? 0 : -1; });
      n.append(box);
    });
    return n;
  }
  // new awards for a result card: [{ unlock (true for an unlock), name, text }]
  function earned(list, o) {
    o = o || {}; if (!list || !list.length) return null;
    return el(`<section class="mms-plate mms-earned" aria-label="${esc(o.label || 'New')}"><p class="mms-kicker">${esc(o.label || 'New')}</p>${list.map(a => `<div class="mms-earned__row"><span class="mms-chip${a.unlock ? '' : ' mms-chip--warn'}">${esc(a.chip || (a.unlock ? 'Unlocked' : 'Achievement'))}</span><div><b>${esc(a.name)}</b><p class="mms-p mms-small mms-ink-2">${esc(a.text || '')}</p></div></div>`).join('')}</section>`);
  }

  // ---- rewards (core/mm-studios-rewards.js, REWARDS.md): the player level, kit bags, and the locker of equipment and upgrades.
  // Each part reads the page's one rewards store (MMStudiosRewards.shared()) and draws again when it changes. No rewards module: null ----
  const RWM = () => root.MMStudiosRewards, rwStore = o => (o && o.rewards) || (RWM() && RWM().shared && RWM().shared()) || null;
  const rarityN = r => ({ common: 1, rare: 2, epic: 3, legend: 4 }[r] || 1);
  const pctText = x => `${Math.round(x * 1000) / 10}%`;
  const GAME_NAMES = { smash: 'Scout Smash', sixes: 'Scout Sixes', swing: 'Scout Swing', studio: 'MM Studios' };
  const CAT_NAMES = { equipment: 'Equipment', kit: 'Kit', colours: 'Colours', celebration: 'Celebration', title: 'Title' };
  const rarityTag = r => `<span class="mms-rar mms-rar--${esc(r)}">${bars(rarityN(r), RWM().RARITY_NAMES[r])}<span>${esc(RWM().RARITY_NAMES[r])}</span></span>`;
  // the level strip (the hub, every result card, the kit sheet): the level and title, the bar to the next level, the points just
  // earned (since the strip was drawn), the unopened kit bags. o.kit: a button to the kit sheet
  function levelStrip(o) {
    o = o || {}; const R = rwStore(o); if (!R) return null;
    const n = el('<section class="mms-plate mms-level" aria-label="Your player level"></section>'), start = o.since != null ? o.since : R.view().xp;
    const draw = v => {
      const gained = o.gain === false ? 0 : Math.max(0, v.xp - start), w = v.need ? Math.round(100 * v.into / v.need) : 100, bags = v.unopened.length;
      n.innerHTML = `<div class="mms-level__top"><span class="mms-level__n" aria-hidden="true">${v.level}</span>
        <span class="mms-level__t"><b>Level ${v.level}${v.title ? DOT + esc(v.title) : ''}</b><small>${v.need ? `${v.need - v.into} points to level ${v.level + 1}` : 'The top level'}</small></span>
        ${gained ? `<span class="mms-level__plus">+${gained}</span>` : ''}</div>
        <div class="mms-level__bar" role="progressbar" aria-label="Points to the next level" aria-valuemin="0" aria-valuemax="${v.need}" aria-valuenow="${v.into}"><i style="width:${w}%"></i></div>
        ${bags || o.kit ? `<div class="mms-level__acts">${bags ? qb(bags === 1 ? 'Open your kit bag' : `Open your kit bags (${bags})`, 'bag', 'data-rw-bag', 'mms-qb--hot') : ''}${o.kit ? qb('Kit and upgrades', 'racquet', 'data-rw-kit') : ''}</div>` : ''}`;
    };
    draw(R.view());
    const off = R.on(v => { if (!n.isConnected && n.dataset.drawn) { off(); return; } n.dataset.drawn = 1; draw(v); }); n.dataset.drawn = '';
    on(n, '[data-rw-bag]', 'click', () => { const b = R.view().unopened[0]; if (b) bagSheet({ rewards: R, id: b.id }); });
    on(n, '[data-rw-kit]', 'click', () => kitSheet({ rewards: R }));
    return n;
  }
  // the kit bag: the odds first, then the opening (short, skippable; at once with reduced motion), then the three items
  function bagSheet(o) {
    const R = rwStore(o), RW = RWM(); if (!R) return null;
    const b = R.bags().find(x => x.id === o.id); if (!b) return null;
    return sheet({ title: b.name || 'Kit bag', onClose: o.onClose, body: (box, close) => {
      const odds = `<div class="mms-odds"><p class="mms-kicker">The odds for each of the 3 items</p>${RW.RARITY.map(r => `<div class="mms-odds__r">${rarityTag(r)}<b>${pctText(RW.ODDS[r])}</b></div>`).join('')}
        <p class="mms-tiny mms-ink-2">Never an item you have. When a tier has nothing new for you, that item is thread. Kit bags are earned by playing, never bought.</p></div>`;
      const n = el(`<div class="mms-bag">${b.opened ? '' : odds}<div class="mms-bag__cards" aria-live="polite"></div>
        <div class="mms-col" style="width:100%;gap:8px"><button type="button" class="mms-cta" data-open>${icon('bag')}${b.opened ? 'Done' : 'Open the kit bag'}</button>${qb('Skip', 'next', 'data-skip hidden')}</div></div>`);
      box.append(n);
      const cards = n.querySelector('.mms-bag__cards'), go = n.querySelector('[data-open]'), skip = n.querySelector('[data-skip]');
      const card = x => { const it = x.dup ? null : RW.item(x.id);
        return `<div class="mms-bagc mms-bagc--${esc(x.rarity)}">${rarityTag(x.rarity)}${it ? `<b>${esc(it.name)}</b><span>${esc(GAME_NAMES[it.game] || '')}${DOT}${esc(CAT_NAMES[it.cat] || '')}</span>`
          : `<b>${icon('thread')}${x.thread} thread</b><span>${x.was && RW.item(x.was) ? `${esc(RW.item(x.was).name)} again` : 'Nothing new left in this tier'}</span>`}</div>`; };
      const reduce = doc.documentElement.dataset.mmsMotion === 'reduce' || (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
      let timers = [];
      const reveal = all => { cards.querySelectorAll('.mms-bagc').forEach((c, i) => { if (all || reduce) c.classList.add('on'); else timers.push(setTimeout(() => c.classList.add('on'), 250 + i * 420)); });
        const end = () => { skip.hidden = true; go.disabled = false; go.innerHTML = `${icon('check')}Done`; go.onclick = () => close('done'); go.focus(); };
        if (all || reduce) end(); else timers.push(setTimeout(end, 250 + 3 * 420)); };
      if (b.opened) { cards.innerHTML = (b.items || []).map(card).join(''); reveal(true); return; }
      go.onclick = async () => {
        go.disabled = true; let got;
        try { got = await R.openBag(b.id); } catch (e) { go.disabled = false; toast(e.message || 'The kit bag did not open. Try again.'); return; }
        const oddsEl = n.querySelector('.mms-odds'); if (oddsEl) oddsEl.remove();
        cards.innerHTML = got.map(card).join(''); skip.hidden = reduce; skip.onclick = () => { timers.forEach(clearTimeout); timers = []; reveal(true); };
        reveal(false);
      };
    } });
  }
  // the locker of the rewards: equipment with its upgrades, kit and colours, and titles. Thread buys a chosen item or a step
  function kitSheet(o) {
    const R = rwStore(o), RW = RWM(); if (!R) return null;
    let tab = o.tab || 'equipment';
    return sheet({ title: 'Kit and upgrades', onClose: o.onClose, body: box => {
      const act = async (fn, done) => { try { await fn(); if (done) toast(done); } catch (e) { toast(e.code === 'thread' || /thread/i.test(e.message || '') ? 'Not enough thread yet. Duplicates and level-ups give thread.' : e.message || 'That did not work. Try again.'); } draw(); };
      const draw = () => {
        const v = R.view(), L = R.locker(), scroll = box.scrollTop;
        box.innerHTML = '';
        box.append(levelStrip({ rewards: R }));
        box.append(el(`<div class="mms-spread"><span class="mms-tiny mms-ink-2">${icon('thread')} ${v.thread} thread</span><span class="mms-tiny mms-ink-2">${v.server && v.rankedEquip ? 'Your upgrades count in the Daily.' : 'Upgrades play in practice and the tours. The Daily uses the item without them for now.'}</span></div>`));
        box.append(segmented({ label: 'Show', items: [{ id: 'equipment', label: 'Equipment' }, { id: 'kit', label: 'Kit' }, { id: 'titles', label: 'Titles' }], value: tab, onChange: t => { tab = t; draw(); } }));
        const list = el('<div class="mms-col mms-kitlist" style="width:100%;gap:10px"></div>'); box.append(list);
        const priced = x => (x.have ? '' : qb(`Get it: ${x.price} thread`, 'thread', `data-buy="${esc(x.id)}"${v.thread < x.price ? ' aria-disabled="true"' : ''}`));
        if (tab === 'equipment') {
          for (const g of ['smash', 'sixes', 'swing']) {
            const items = L.filter(x => x.cat === 'equipment' && x.game === g); if (!items.length) continue;
            list.append(el(`<p class="mms-sect">${esc(GAME_NAMES[g])}</p>`));
            for (const x of items) {
              const slot = x.slot, used = R.equipped(g, slot) === x.id;
              const stats = x.have && x.stats ? x.stats.map(st => `<div class="mms-up"><span class="mms-up__t"><b>${esc(st.name)}</b><small>${esc(st.text)}${st.level ? `, +${st.pct}%` : ''}</small></span>
                <span class="mms-up__pips" role="img" aria-label="${st.level} of ${st.max} steps">${Array.from({ length: st.max }, (_, i) => `<i class="${i < st.level ? 'on' : ''}"></i>`).join('')}</span>
                ${st.cost == null ? '<span class="mms-tiny mms-ink-2">Full</span>' : qb(`+1: ${st.cost}`, 'thread', `data-up="${esc(x.id)}" data-stat="${esc(st.id)}" aria-label="Upgrade ${esc(st.name)} for ${st.cost} thread"${v.thread < st.cost ? ' aria-disabled="true"' : ''}`)}</div>`).join('') : '';
              list.append(el(`<div class="mms-kitc${x.have ? '' : ' mms-kitc--locked'}"><div class="mms-kitc__hd"><span class="mms-kitc__t"><b>${esc(x.name)}</b>${rarityTag(x.rarity)}</span>
                ${x.have ? (used ? '<span class="mms-chip mms-chip--good">In use</span>' : qb('Use', 'check', `data-use="${esc(x.id)}" data-slot="${esc(slot)}" data-game="${esc(g)}"`)) : priced(x)}</div>
                ${x.ranked === false ? '<p class="mms-tiny mms-ink-2">Practice and the Weekend 9 only. Not for the ranked Daily.</p>' : ''}${stats}</div>`));
            }
          }
        } else {
          const want = tab === 'titles' ? ['title'] : ['kit', 'colours', 'celebration'];
          for (const g of tab === 'titles' ? ['studio'] : ['smash', 'sixes']) {
            const items = L.filter(x => want.includes(x.cat) && x.game === g); if (!items.length) continue;
            list.append(el(`<p class="mms-sect">${esc(tab === 'titles' ? 'Shown with your level' : GAME_NAMES[g])}</p>`));
            for (const x of items) {
              const worn = tab === 'titles' && R.state().title === x.id;
              list.append(el(`<div class="mms-kitc${x.have ? '' : ' mms-kitc--locked'}"><div class="mms-kitc__hd"><span class="mms-kitc__t"><b>${esc(x.name)}</b>${rarityTag(x.rarity)}<small>${esc(CAT_NAMES[x.cat])}${x.have && tab !== 'titles' ? `${DOT}in the ${esc(GAME_NAMES[g])} locker` : ''}</small></span>
                ${x.have ? (tab === 'titles' ? (worn ? qb('Take off', 'close', `data-title=""`) : qb('Show', 'check', `data-title="${esc(x.id)}"`)) : '<span class="mms-chip mms-chip--good">Yours</span>') : priced(x)}</div></div>`));
            }
          }
        }
        box.scrollTop = scroll;
      };
      on(box, '[data-buy]', 'click', (e, t) => { if (t.getAttribute('aria-disabled')) { toast('Not enough thread yet. Duplicates and level-ups give thread.'); return; } const x = RW.item(t.dataset.buy); act(() => R.buy(x.id), `${x.name}: yours`); });
      on(box, '[data-up]', 'click', (e, t) => { if (t.getAttribute('aria-disabled')) { toast('Not enough thread yet. Duplicates and level-ups give thread.'); return; } const x = RW.item(t.dataset.up), st = RW.STATS[x.slot][t.dataset.stat];
        act(() => R.upgrade(x.id, t.dataset.stat), `${st.name}: step ${(R.upOf(x.id)[t.dataset.stat] || 0) + 1} of ${RW.MAX_STEP}`); });
      on(box, '[data-use]', 'click', (e, t) => { R.equip(t.dataset.game, t.dataset.slot, t.dataset.use); draw(); });
      on(box, '[data-title]', 'click', (e, t) => { R.setTitle(t.dataset.title || null); draw(); });
      draw();
    } });
  }

  root.MMStudiosUI = { goalsSheet, archiveSheet, dayLinkSheet, BASE, esc, el, toast, copy, sheet, askHandle, account, clubSheet, clubPicker, clubSwap, acceptLinks, clubsRow, challengeSheet, leagueSheet, leaguesRow, prepareShare, prepareFrom, rivalsSheet, rivalsRow, rivalSheet, rivalStrip, circle, pulse, nameFirst, pline, dailyCard, title, result, board, share, shareImage, icon, head, options, steps, stars, statTiles, calendar, segmented, BUG,
    appbar, row, rows, switchHtml, qb, bars, tabbar, picker, bigbug, howCards, foot, ICONS,
    WORDS, assistText, levelText, resultCard, pause, howto, settings, levelStrip, bagSheet, kitSheet, ladder, achievements, locker, earned };
})(typeof window !== 'undefined' ? window : globalThis);
