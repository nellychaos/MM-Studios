// Scout Golf config: everything here is presentation or wiring. The rules are in core/games.js (golf) and golf/rules.js;
// the physics knobs are in golf/flight.js TUNE (they change outcomes, so they are versioned there).
window.GOLF_CFG = {
  client: 'golf-0.2',
  api: false,                 // false: a static build with no API (dailies and boards on the device). '/api' with the platform server
  shareUrl: '',               // the public address for share text, once there is one
  swingLead: 0.42,            // s from the start of the swing clip to the strike (the stand-in clip 'straight')
  puttLead: 0.30,             // s from the start of the putt clip to the strike (stand-in 'fdef')
  playSpeed: 1,               // replay speed of the ball (tests use ?fast)
};
