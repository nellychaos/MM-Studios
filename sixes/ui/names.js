// Scout Sixes UI: every person, team, place and brand name the game shows. Change a name here and nowhere else.
// The rabbit-pun player names are under legal review: keep them in this file only. Loads first of the ui/ scripts.
(function (root) {
  const NAMES = {
    team: 'Scout XI',
    // batting order: index = batter id (0 = Scout on strike at the start)
    batters: ['Scout', 'Partner', 'No. 3', 'No. 4', 'No. 5'],
    // bowler pun per sim bowler id (C.bowlers keys); a ground can override it below
    bowlers: { machine: 'Fred Truebun', trundler: 'Glenn McGrass', quick: 'Dale Burrow', offspin: 'Muttiah Muralibunny', express: 'Jasprit Bunrah', legspin: 'Shane Warren' },
    bowlersByGround: {
      kolkata: { offspin: 'Anil Bunble', quick: 'Wasim Hakram' },
      nw8: { trundler: 'Jimmy Hopperson', quick: 'Jimmy Hopperson' },
      mcg: { express: 'Curtly Ambrabbit' }
    },
    // fielding side, keyed by the sim fielding position name (C.fielders[i][0] and the "(position)" in result.how)
    fielders: {
      keeper: 'Adam Gilchrabbit', slip: 'Mark Waughren', point: 'Jonty Hopes', cover: 'Ricky Pawnting', 'mid-off': 'Kane Bunliamson',
      'mid-on': 'Virat Bunli', midwicket: 'Ben Strokes', 'sq leg': 'Brian Harea', 'fine leg': 'Mitchell Carrotson', 'third man': 'Jacques Kallhop',
      bowler: null, 'first slip': 'Mark Waughren', 'second slip': 'Rahul Dravidbun', 'third slip': 'Graeme Swun', 'leg slip': 'Steve Smiff',
      gully: 'Paul Collingwarren', 'short leg': 'Alastair Cookbun', 'silly point': 'Ian Bellbunny', 'backward point': 'AB de Hoppiers',
      'cover point': 'Herschelle Gibunny', 'extra cover': 'Ravi Jadhopa', 'square leg': 'Brian Harea', 'backward square leg': 'Glenn Maxwhisker',
      'short fine leg': 'Shane Warren', 'short third man': 'Joe Rootcarrot', 'long-off': 'Chris Hayle', 'long-on': 'MS Dhonibun',
      'deep extra cover': 'Babar Hazel', 'deep cover': 'Kevin Pietersniff', 'deep point': 'David Warrener', 'deep square leg': 'Andrew Flintfluff',
      'deep backward square leg': 'Jos Buttail', 'deep midwicket': 'Kieron Pawllard', 'cow corner': 'Shahid Afurdi'
    },
    // ground text: place names, format labels, the ball each ground plays with, the stadium board line, the menu blurb
    // hud = the format tab on the scorebug
    grounds: {
      nets: { city: 'Nets', region: 'Club ground', fmtLabel: 'Practice nets · bowling machine or rabbit', ballName: 'net ball', boardLine: 'NETS', hud: 'Practice',
        blurb: 'Practice nets. No fielders, no running. Ghost shot map after every ball.' },
      kolkata: { city: 'Kolkata', region: 'India', fmtLabel: 'T20 · under lights', ballName: 'white ball', boardLine: 'KOLKATA · T20', hud: 'T20',
        blurb: 'White ball under lights. Black sightscreens, 30-yard circle, spin on a dry deck.' },
      nw8: { city: 'London NW8', region: 'England', fmtLabel: 'Test · Bucks red ball', ballName: 'Bucks', boardLine: 'LONDON NW8 · TEST', hud: 'Test',
        blurb: 'Red-ball Test. Cloud cover, Bucks swing and seam, white sightscreens.' },
      mcg: { city: 'Melbourne', region: 'Australia', fmtLabel: 'Melbourne Test · Hopaburra', ballName: 'Hopaburra', boardLine: 'MELBOURNE TEST', hud: 'Melbourne Test',
        blurb: 'Melbourne Test. Hard deck, pace and bounce, 2/47 on the board.' }
    },
    // parody ball makers: the print on the 3D ball (renderer) and the labels the menu shows (SixesUI.ballStyle)
    ballBrands: {
      hopaburra: { brand: 'HOPABURRA', line2: 'TURF', line3: 'MADE IN AUSTRALIA', spec: '156g' },
      bucks: { brand: 'BUCKS', line2: 'SPECIAL TEST', line3: 'HAND STITCHED', spec: '5½ oz' },
      bg: { brand: 'BG', line2: 'TEST', line3: 'BURROW GREENLANDS', spec: 'HAND MADE' }
    },
    ballLabels: { pink: 'pink ball', t20: 'Hopaburra white', nw8: 'Bucks red', kolkata: 'BG Test red', nets: 'Hopaburra net ball', red: 'Hopaburra Turf red' }
  };
  root.SIXES_NAMES = NAMES;
})(typeof window !== 'undefined' ? window : globalThis);
