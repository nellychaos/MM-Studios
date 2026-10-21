// Name checks for handles and club names. Basic on purpose: a short block list, the brand and cast names,
// and a report path later. Names are compared with case, spaces, digits and underscores removed.
const squash = s => String(s).toLowerCase().replace(/[0@]/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[4]/g, 'a').replace(/[5$]/g, 's').replace(/[^a-z]/g, '');

// brand, staff-like and game cast names nobody may take
const RESERVED_PARTS = ['magicmarkets', 'mmstudios', 'scoutsixes', 'scoutsmash', 'admin', 'moderator', 'official', 'support', 'staff'];
const RESERVED_EXACT = ['scout', 'mm', 'system', 'guest', 'null', 'undefined'];
const CAST_PARTS = ['bunnyborg', 'navrabbitova', 'michaelchomp', 'petehopras', 'steffigrass', 'dustywarren'];
// a short list of words that are never acceptable in a public name
const BLOCKED_PARTS = ['fuck', 'shit', 'cunt', 'bitch', 'nigg', 'fagg', 'rape', 'nazi', 'hitler', 'porn', 'whore', 'slut', 'dick', 'cock', 'pussy', 'wank', 'twat', 'retard', 'kike', 'spic', 'chink'];

function textProblem(s) {
  const q = squash(s);
  if (BLOCKED_PARTS.some(w => q.includes(w))) return 'Choose a different name';
  return null;
}
function handleProblem(h) {
  const q = squash(h);
  if (RESERVED_EXACT.includes(q) || RESERVED_PARTS.some(w => q.includes(w)) || CAST_PARTS.some(w => q.includes(w))) return 'That name is reserved';
  return textProblem(h);
}

module.exports = { textProblem, handleProblem, squash };
