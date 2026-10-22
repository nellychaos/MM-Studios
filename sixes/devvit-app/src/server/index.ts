import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createServer, getServerPort, reddit, context } from '@devvit/web/server';
import { api } from './routes/api';
import { menu } from './routes/menu';
import { triggers } from './routes/triggers';
import { scheduler } from './routes/scheduler';
import { setFlairSink } from './core/flair';
// import { setVerifier, SimReplayVerifier } from './core/verify';
// import { sim } from '../shared/sim'; // TODO: plug in the deterministic sim when it exists
// setVerifier(new SimReplayVerifier(sim));

// Flair hook: applies user flair in the current subreddit. Requires the app to have flair perms (mod).
setFlairSink({
  async apply(username, text) {
    if (!context.subredditName) return;
    await reddit.setUserFlair({ subredditName: context.subredditName, username, text, backgroundColor: '#ff7a1a', textColor: 'light' });
  },
});

const app = new Hono();
const internal = new Hono();
internal.route('/menu', menu);
internal.route('/triggers', triggers);
internal.route('/scheduler', scheduler);
app.route('/api', api);
app.route('/internal', internal);

serve({ fetch: app.fetch, createServer, port: getServerPort() });
