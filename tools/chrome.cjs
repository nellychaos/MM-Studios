// The one place for the flags of every headless Chrome the tests and tools start (tools/smoke.mjs and tools/mechanics/cdp.mjs launch(),
// and the few tools that spawn Chrome themselves). No test ever plays sound (Nelson, 2026-11-09): --mute-audio alone still opens the
// speaker (CoreAudio shows the Chrome helper's output stream, silent); --disable-audio-output keeps Chrome off every output device.
// The pages still run their Web Audio graphs on a fake output (the AudioContext runs and its clock moves), so the audio checks see the
// same nodes and levels. tools/mute_check.js (in npm test) fails on a Chrome started without these flags.
//   spawn(CHROME, [...HEADLESS, '--remote-debugging-port=0', ...])              a Chrome of its own
//   puppeteer.launch({ headless: 'new', args: [...MUTE, ...] })                 the old puppeteer scripts
exports.MUTE = ['--mute-audio', '--disable-audio-output'];
exports.HEADLESS = ['--headless=new', ...exports.MUTE];
