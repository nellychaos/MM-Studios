"""Scout clip library: tennis and cricket, written as biomechanical key poses for scout_motion.py.

Conventions (clip space, metres, degrees): Scout starts at the origin facing -Y (the net, or the bowler);
+X is his left. He is right-handed: the racquet or bat is in the right paw (socket hand_R_prop).
Feet: (x, y, heading, heel, air, toe) for the ball of the foot. Heading 0 = facing -Y, + = toward +X.
Racquet socket: shaft = +Y toward the head, face = +Z the forehand face. Bat: shaft toward the blade, face = the blade face.

Rabbit adaptations (see RIGGING.md): legs reach only 0.30 m, so stances are narrower and deeper than a
human's and big moves become hops; arms reach 0.37 m to the paw centre, so the trunk and the racquet do
more of the reach; contact heights are scaled to Scout's shoulder (0.85 m).
"""
import math


def unit(v):
    n = math.sqrt(sum(x * x for x in v))
    return tuple(x / n for x in v)


def grip_from_contact(contact, shaft, sweet):
    s = unit(shaft)
    return tuple(c - sweet * x for c, x in zip(contact, s)), s


# ---------------------------------------------------------------------------
# tennis
# ---------------------------------------------------------------------------
READY = dict(footL=(0.27, -0.10, 25, 0, 0, 0), footR=(-0.27, -0.10, -25, 0, 0, 0), w=(0.5,), crouch=(0.075,),
             offset=(0.0, -0.01), pelvis=(0, 8, 0), trunk=(0, 10, 0), look=(-0.2, -6.0, 0.9), tilt=(0,),
             grip=(-0.09, -0.30, 0.60), shaft=(0.25, -0.45, 0.86), face=(0.95, 0.15, -0.2), pole=(-0.6, 0.4, -0.6),
             two=(0.22, 1.0), free=(0.10, -0.32, 0.70), freeDir=(-0.3, -0.4, 0.6), freePole=(0.6, 0.4, -0.5),
             ears=(0, -6, 0, -6))


def k(f, base=None, **kw):
    d = dict(base or {})
    d.update(kw)
    d['f'] = f
    return d


FH_C = (-0.60, -0.40, 0.70)
FH_GRIP, FH_SHAFT = grip_from_contact(FH_C, (-0.93, -0.20, -0.30), 0.48)

FOREHAND = dict(
    name='forehand', sport='tennis', frames=42, contact=22, face='focus', prop='racquet',
    notes='Open-stance topspin forehand. Load the right leg, unit turn (hips 45, shoulders 85), racquet drop, '
          'hips lead the shoulders by about 0.1 s, contact in front of the right hip with the eyes on the ball, '
          'pronation through contact, finish over the left shoulder, back toe drags.',
    chain=dict(window=(12, 27), lead=dict(pelvis=3.0, trunk=1.5)),
    keys=[
        k(0, READY),
        k(4, READY),
        k(8, footR=(-0.32, -0.06, -50, 0, 0.035, 0), w=(0.55,), pelvis=(-20, 8, 2), trunk=(-20, 10, 0),
          grip=(-0.24, -0.16, 0.74), shaft=(0.05, -0.05, 1.0), face=(-0.3, -0.95, 0.0), two=(0.22, 0.6)),
        k(12, footL=(0.24, -0.10, 20, 0, 0, 0), footR=(-0.33, -0.03, -70, 0, 0, 0), w=(0.66,), crouch=(0.11,),
          pelvis=(-45, 8, 5), trunk=(-40, 10, 2), look=(-0.6, -3.0, 0.8),
          grip=(-0.34, 0.04, 0.84), shaft=(-0.10, 0.25, 0.96), face=(-0.90, -0.30, 0.10), pole=(-0.6, 0.3, -0.7),
          two=(0.22, 0.0), free=(-0.08, -0.32, 0.82), freeDir=(-0.7, -0.6, 0.2), freePole=(0.4, 0.4, -0.7)),
        k(17, w=(0.64,), crouch=(0.115,), pelvis=(-32, 7, 4), trunk=(-38, 9, 2),
          grip=(-0.42, 0.08, 0.58), shaft=(-0.25, 0.85, -0.45), face=(-0.40, -0.15, -0.90), pole=(-0.5, 0.6, -0.6),
          free=(0.00, -0.30, 0.78), two=(0.22, 0.0)),
        k(22, footR=(-0.33, -0.03, -60, 15, 0, 0), w=(0.52,), crouch=(0.09,), pelvis=(10, 5, 0), trunk=(5, 7, -4),
          look=FH_C, grip=FH_GRIP, shaft=FH_SHAFT, face=(-0.05, -1.0, 0.10), pole=(-0.3, 0.8, -0.5),
          free=(0.15, -0.22, 0.72), freeDir=(0.3, -0.3, -0.9), two=(0.22, 0.0)),
        k(26, footR=(-0.32, -0.04, -50, 35, 0, 0), w=(0.40,), crouch=(0.075,), pelvis=(26, 3, -3), trunk=(12, 5, -6),
          grip=(-0.04, -0.33, 0.86), shaft=(-0.20, -0.55, 0.81), face=(0.10, -0.80, -0.55), pole=(-0.2, 0.6, -0.8), two=(0.22, 0.0)),
        k(31, footR=(-0.28, -0.06, -40, 50, 0, 20), w=(0.32,), crouch=(0.075,), pelvis=(40, 1, -4), trunk=(20, 3, -6),
          look=(-0.4, -4.0, 0.9), grip=(0.10, -0.16, 0.93), shaft=(0.55, 0.72, 0.42), face=(0.55, -0.45, 0.0),
          pole=(0.0, 0.3, -0.9), free=(0.22, -0.06, 0.84), two=(0.24, 0.3)),
        k(35, footR=(-0.30, -0.07, -30, 10, 0.03, 0), w=(0.6,), pelvis=(18, 5, 0), trunk=(8, 8, 0), two=(0.22, 0.8),
          grip=(0.05, -0.30, 0.74), shaft=(0.3, -0.2, 0.93), face=(0.9, 0.3, -0.1)),
        k(41, READY),
    ])

BH_C = (0.44, -0.40, 0.70)
BH_GRIP, BH_SHAFT = grip_from_contact(BH_C, (0.85, -0.40, -0.30), 0.48)

BACKHAND = dict(
    name='backhand', sport='tennis', frames=42, contact=22, face='focus', prop='racquet',
    notes='Two-handed backhand, neutral stance. Right foot steps across, unit turn to the left with both paws on '
          'the handle (left paw above), drop, the left arm drives through contact in front of the right hip, '
          'finish over the right shoulder, back heel lifts.',
    chain=dict(window=(12, 27), lead=dict(pelvis=3.0, trunk=1.5)),
    keys=[
        k(0, READY),
        k(4, READY),
        k(8, footR=(-0.12, -0.22, 0, 0, 0.035, 0), w=(0.4,), pelvis=(22, 8, -2), trunk=(20, 10, 0),
          grip=(0.10, -0.18, 0.74), shaft=(0.10, -0.05, 0.99), face=(-0.95, 0.2, 0.0), two=(0.08, 1.0)),
        k(12, footL=(0.27, 0.00, 65, 0, 0, 0), footR=(-0.04, -0.30, 15, 0, 0, 0), w=(0.28,), crouch=(0.10,),
          pelvis=(45, 8, -5), trunk=(40, 10, -2), look=(0.6, -3.0, 0.8),
          grip=(0.22, 0.04, 0.80), shaft=(0.10, 0.35, 0.93), face=(-0.90, -0.20, 0.30), pole=(-0.2, 0.6, -0.7),
          two=(0.08, 1.0), freePole=(0.6, 0.5, -0.5)),
        k(17, w=(0.30,), crouch=(0.11,), pelvis=(33, 7, -4), trunk=(38, 9, -2),
          grip=(0.24, 0.06, 0.58), shaft=(0.25, 0.85, -0.45), face=(-0.30, -0.10, 0.95)),
        k(22, footL=(0.27, 0.00, 60, 15, 0, 0), w=(0.66,), crouch=(0.075,), pelvis=(-8, 5, 0), trunk=(-8, 7, 4),
          look=BH_C, grip=BH_GRIP, shaft=BH_SHAFT, face=(0.0, 1.0, -0.10), pole=(-0.2, 0.7, -0.6)),
        k(27, footL=(0.25, -0.02, 50, 40, 0, 0), w=(0.74,), crouch=(0.055,), pelvis=(-24, 3, 3), trunk=(-14, 5, 6),
          grip=(0.00, -0.28, 0.86), shaft=(0.45, -0.55, 0.70), face=(0.10, 0.60, 0.80)),
        k(32, footL=(0.22, -0.04, 40, 50, 0, 20), w=(0.78,), crouch=(0.06,), pelvis=(-36, 1, 4), trunk=(-20, 3, 6),
          look=(0.4, -4.0, 0.9), grip=(-0.20, -0.16, 0.98), shaft=(-0.35, 0.65, 0.68), face=(0.60, 0.30, 0.0)),
        k(36, footL=(0.28, -0.06, 30, 10, 0.03, 0), w=(0.5,), pelvis=(-14, 5, 0), trunk=(-6, 8, 0),
          grip=(-0.06, -0.30, 0.72), shaft=(0.25, -0.35, 0.9), face=(0.95, 0.15, -0.2)),
        k(41, READY),
    ])

import copy as _copy


def low_variant(base, name, contact, shaft, face, notes):
    """A low-ball version of a groundstroke: contact at about knee height (0.31 m), more knee and hip bend through
    the swing, a lower racquet drop and follow-through, the racquet head below the wrist with the face a little open."""
    c = _copy.deepcopy(base)
    c['name'], c['notes'] = name, notes
    grip, sh = grip_from_contact(contact, shaft, 0.48)
    drop = {12: 0.08, 17: 0.22, 26: 0.12, 27: 0.12}
    for kk in c['keys']:
        f = kk['f']
        if 'grip' in kk and f in drop:
            kk['grip'] = (kk['grip'][0], kk['grip'][1], kk['grip'][2] - drop[f])
        if 12 <= f <= 27:
            if 'crouch' in kk:
                kk['crouch'] = (kk['crouch'][0] + 0.03,)
            if 'pelvis' in kk:
                kk['pelvis'] = (kk['pelvis'][0], kk['pelvis'][1] + 10, kk['pelvis'][2])
            if 'trunk' in kk:
                kk['trunk'] = (kk['trunk'][0], kk['trunk'][1] + 8, kk['trunk'][2])
        if f == base['contact']:
            kk.update(look=contact, grip=grip, shaft=sh, face=face)
    return c


SV_C = (-0.12, -0.30, 1.66)
SV_GRIP, SV_SHAFT = grip_from_contact(SV_C, (0.0, -0.35, 0.94), 0.48)
SERVE_STANCE = dict(footL=(0.05, -0.14, -45, 0, 0, 0), footR=(-0.22, 0.10, -88, 0, 0, 0), w=(0.42,), crouch=(0.04,),
                    pelvis=(-65, 4, 0), trunk=(-15, 6, 0), look=(0.6, -8.0, 0.5), grip=(-0.20, -0.10, 0.62),
                    shaft=(0.10, -0.95, 0.30), face=(0.95, 0.05, -0.2), pole=(-0.6, 0.4, -0.6),
                    two=(0.25, 0.9), free=(-0.12, -0.16, 0.62), freeDir=(-0.2, -0.6, 0.6), freePole=(0.6, 0.3, -0.6))

SERVE = dict(
    name='serve', sport='tennis', frames=56, contact=32, face='focus', prop='racquet',
    notes='Flat serve, platform stance, deuce court. Rock back, both arms drop together, toss arm fully up '
          '(trophy: knees bent about 60 degrees, trunk leaning back, shoulder over shoulder), racquet drop behind '
          'the back, leg drive into a hop, contact at full reach in front, pronation, land on the left foot '
          'inside the court (root moves forward 0.3 m) with the right leg kicking back.',
    chain=dict(window=(20, 34), lead=dict(pelvis=2.5, trunk=1.2)),
    keys=[
        k(0, SERVE_STANCE),
        k(6, SERVE_STANCE),
        k(12, w=(0.70,), crouch=(0.03,), pelvis=(-70, 2, 0), trunk=(-20, 2, 0),
          grip=(-0.14, 0.02, 0.50), shaft=(0.0, -0.6, -0.8), face=(0.9, -0.2, 0.2), two=(0.25, 0.0),
          free=(0.06, -0.20, 0.52), freeDir=(0.0, -0.3, -1.0), look=(0.1, -2.0, 1.0)),
        k(19, w=(0.38,), crouch=(0.125,), pelvis=(-72, 0, 6), trunk=(-22, -12, 18),
          footL=(0.05, -0.14, -45, 0, 0, 0), footR=(-0.20, 0.08, -80, 25, 0, 0),
          grip=(-0.17, 0.15, 1.02), shaft=(0.0, 0.25, 0.97), face=(-0.6, -0.8, 0.0), pole=(-0.6, 0.4, -0.2),
          free=(0.05, -0.30, 1.21), freeDir=(0.0, -0.2, 1.0), freePole=(0.5, 0.2, -0.5), look=(0.02, -0.30, 1.75), two=(0.25, 0.0),
          ears=(0, -8, 0, -8)),
        k(25, crouch=(0.07,), pelvis=(-52, -4, 4), trunk=(-26, -14, 14), footR=(-0.18, 0.06, -70, 40, 0, 0),
          grip=(-0.16, 0.18, 0.98), shaft=(0.05, 0.25, -0.97), face=(-0.2, -0.95, 0.0), pole=(-0.5, 0.1, 0.85),
          free=(0.10, -0.24, 1.05)),
        k(29, crouch=(-0.04,), footL=(0.05, -0.14, -40, 45, 0.02, 0), footR=(-0.16, 0.05, -60, 50, 0.03, 0),
          pelvis=(-24, -4, 0), trunk=(-12, -6, 8), root=(0.0, 0.0, 0.0)),
        k(32, crouch=(-0.08,), footL=(0.05, -0.16, -35, 35, 0.06, 0), footR=(-0.14, 0.04, -55, 40, 0.07, 0),
          w=(0.45,), pelvis=(-6, 0, 0), trunk=(10, 6, -6), look=SV_C,
          grip=SV_GRIP, shaft=SV_SHAFT, face=(0.0, -0.94, -0.35), pole=(-0.6, 0.3, 0.2),
          free=(0.14, -0.14, 0.84), freeDir=(0.2, -0.2, -0.9), root=(0.0, -0.10, 0.0)),
        k(35, crouch=(-0.04,), grip=(-0.04, -0.38, 1.02), shaft=(0.30, -0.85, 0.10), face=(-0.8, -0.2, -0.5),
          pelvis=(8, 4, 0), trunk=(18, 10, -6), root=(0.0, -0.20, 0.0), look=(0.2, -6.0, 0.6)),
        k(39, footL=(0.04, -0.06, -15, 0, 0, 0), footR=(-0.10, 0.30, -60, 50, 0.09, 0), w=(0.0,), crouch=(0.11,),
          pelvis=(15, 12, 0), trunk=(20, 18, -4), grip=(0.12, -0.22, 0.56), shaft=(0.30, 0.30, -0.90),
          face=(0.8, -0.5, 0.2), pole=(0.0, 0.4, -0.9), free=(0.22, 0.02, 0.68), root=(0.0, -0.30, 0.0), two=(0.22, 0.0)),
        k(43, two=(0.22, 0.0), free=(0.12, -0.20, 0.60)),
        k(47, footR=(-0.24, -0.08, -30, 0, 0, 0), w=(0.45,), crouch=(0.075,), pelvis=(5, 7, 0), trunk=(0, 9, 0),
          grip=(-0.09, -0.30, 0.60), shaft=(0.25, -0.45, 0.86), face=(0.95, 0.15, -0.2), two=(0.22, 1.0),
          look=(-0.2, -6.0, 0.9)),
        k(55, READY, root=(0.0, -0.30, 0.0)),
    ])

FH_LOW = low_variant(FOREHAND, 'forehand_low', (-0.62, -0.42, 0.31), (-0.88, -0.15, -0.45), (-0.05, -0.97, 0.25),
                     'Low forehand: the open-stance forehand to a ball at knee height (contact 0.31 m). Deeper knee and hip '
                     'bend, a lower drop, the racquet head below the wrist and the face a little open to lift the ball.')
BH_LOW = low_variant(BACKHAND, 'backhand_low', (0.44, -0.38, 0.31), (0.82, -0.35, -0.45), (0.0, 0.97, -0.25),
                     'Low backhand: the two-handed backhand to a ball at knee height (contact 0.31 m). Deeper bend, a lower '
                     'drop, the racquet head below the hands and the face a little open.')

for _kk in BH_LOW['keys']:   # two paws on the handle shorten the reach: get lower at contact
    if _kk['f'] == 22:
        _kk.update(crouch=(0.135,), pelvis=(-8, 21, 0), trunk=(-8, 21, 4))

def shuffle_cycle(name, dirn, frames=9, span=0.16):
    """Tennis side shuffle facing the net. dirn -1 = moving to Scout's right (-X), +1 = to his left (+X). The lead
    foot reaches out while the trail foot pushes, then the trail foot closes; the planted feet slide at `speed`."""
    def lerp(a, b, t):
        return a + (b - a) * t

    lead, trail = ('footR', 'footL') if dirn < 0 else ('footL', 'footR')
    li, lo = dirn * 0.12, dirn * (0.12 + span)            # lead foot range (in, out)
    ti, to = -dirn * 0.10, -dirn * (0.10 + span)          # trail foot range (in, out)
    keys = []
    for f in range(frames):
        u = f / frames
        if u < 0.3:                                       # lead swing out
            t = u / 0.3
            lx, la = lerp(li, lo, t), 0.045 * math.sin(math.pi * t)
        else:                                             # lead planted, sliding back in
            t = (u - 0.3) / 0.7
            lx, la = lerp(lo, li, t), 0.0
        if 0.5 <= u < 0.8:                                # trail swing, closing
            t = (u - 0.5) / 0.3
            tx, ta = lerp(to, ti, t), 0.04 * math.sin(math.pi * t)
        else:                                             # trail planted, sliding out
            t = ((u - 0.8) % 1.0) / 0.7
            tx, ta = lerp(ti, to, t), 0.0
        w = 0.5                                           # the hips hold the middle (offset below)
        cr = 0.085 - 0.012 * (math.sin(math.pi * min(1.0, u / 0.3)) if u < 0.3 else math.sin(math.pi * (u - 0.5) / 0.3) if 0.5 <= u < 0.8 else 0.0)
        hd = 25 if dirn > 0 else -25
        key = dict(READY, w=(w,), crouch=(cr,))
        key[lead] = (lx, -0.10, hd if lead == 'footL' else -25, 10 if la > 0 else 5, la, 0)
        key[trail] = (tx, -0.10, 25 if trail == 'footL' else -25, 10 if ta > 0 else 5, ta, 0)
        # the support point (midway between the feet) moves as the feet step; cancel it so the hips travel
        # sideways at a steady speed with the root (no jerk), keeping the ready offset fore and aft
        key['offset'] = (-0.5 * (lx + tx), -0.01)
        key['ears'] = (0, -2, 0, -2)
        keys.append(k(f, **key))
    return dict(name=name, sport='tennis', frames=frames, loop=True, face='focus', prop='racquet',
                speed=round(span / (0.7 * frames / 30.0), 3),
                notes='Side shuffle to Scout\'s %s, facing the net with the racquet in the ready position: the lead foot '
                      'reaches out, the trail foot closes, a small bounce. In place; the game moves the root sideways '
                      'at `speed` (Scout m/s at 1.0x).' % ('left' if dirn > 0 else 'right'), keys=keys)


SHUFFLE_L, SHUFFLE_R = shuffle_cycle('shuffle_L', 1), shuffle_cycle('shuffle_R', -1)


SPLIT_STEP = dict(
    name='split_step', sport='tennis', frames=18, face='focus', prop='racquet',
    notes='Small hop timed with the opponent\'s contact: load, hop on the toes, land wide on the balls of the feet, '
          'then settle the heels. Rabbit version: the hop is the natural move for a short-legged rabbit.',
    keys=[
        k(0, READY, footL=(0.22, -0.08, 25, 0, 0, 0), footR=(-0.22, -0.08, -25, 0, 0, 0), crouch=(0.035,)),
        k(4, crouch=(0.08,), footL=(0.22, -0.08, 25, 10, 0, 0), footR=(-0.22, -0.08, -25, 10, 0, 0), ears=(0, -2, 0, -2)),
        k(7, crouch=(-0.035,), footL=(0.21, -0.08, 22, 35, 0.05, 0), footR=(-0.21, -0.08, -22, 35, 0.05, 0)),
        k(11, crouch=(0.085,), footL=(0.29, -0.10, 28, 22, 0, 0), footR=(-0.29, -0.10, -28, 22, 0, 0)),
        k(14, crouch=(0.095,), footL=(0.29, -0.10, 28, 0, 0, 0), footR=(-0.29, -0.10, -28, 0, 0, 0)),
        k(17, READY, footL=(0.28, -0.10, 26, 0, 0, 0), footR=(-0.28, -0.10, -26, 0, 0, 0)),
    ])

READY_LOOP = dict(
    name='ready', sport='tennis', frames=24, loop=True, face='focus', prop='racquet',
    notes='Ready position between shots: weight on the balls of the feet, small bounce and sway, racquet in front.',
    keys=[
        k(0, READY),
        k(6, crouch=(0.085,), w=(0.56,), footL=(0.27, -0.10, 25, 8, 0, 0), footR=(-0.27, -0.10, -25, 8, 0, 0),
          grip=(-0.09, -0.30, 0.59)),
        k(12, crouch=(0.07,), w=(0.5,), footL=(0.27, -0.10, 25, 0, 0, 0), footR=(-0.27, -0.10, -25, 0, 0, 0),
          grip=(-0.09, -0.30, 0.61)),
        k(18, crouch=(0.085,), w=(0.44,), footL=(0.27, -0.10, 25, 8, 0, 0), footR=(-0.27, -0.10, -25, 8, 0, 0),
          grip=(-0.09, -0.30, 0.59)),
    ])

BS_C = (0.36, -0.46, 0.62)
BS_GRIP, BS_SHAFT = grip_from_contact(BS_C, (0.88, -0.30, 0.15), 0.48)

BACKHAND_SLICE = dict(
    name='backhand_slice', sport='tennis', frames=40, contact=22, face='focus', prop='racquet',
    notes='One-handed backhand slice. The right foot steps across, shoulders turn fully side-on with the '
          'racquet high behind the left shoulder and the left paw on the throat, then a high-to-low swing with '
          'an open face, contact in front of the right foot, the hips stay closed, the left arm goes back for '
          'balance, and the follow-through extends toward the target.',
    chain=dict(window=(12, 26), lead=dict(pelvis=2.0, trunk=1.0)),
    keys=[
        k(0, READY),
        k(4, READY),
        k(9, footR=(-0.06, -0.26, 10, 0, 0.03, 0), w=(0.42,), pelvis=(30, 8, -2), trunk=(30, 10, 0),
          grip=(0.18, -0.04, 0.90), shaft=(0.15, 0.45, 0.88), face=(-0.7, 0.0, -0.7), two=(0.22, 1.0),
          look=(0.5, -3.0, 0.8)),
        k(14, footR=(-0.04, -0.32, 20, 0, 0, 0), w=(0.36,), crouch=(0.11,), pelvis=(42, 8, -3), trunk=(44, 10, -4),
          grip=(0.22, 0.00, 0.90), shaft=(0.10, 0.50, 0.86), face=(-0.75, 0.10, -0.65), two=(0.22, 0.6)),
        k(18, two=(0.22, 0.0), free=(0.36, 0.06, 0.82), freeDir=(0.6, 0.5, -0.4), freePole=(0.5, 0.6, -0.4)),
        k(22, w=(0.70,), crouch=(0.10,), pelvis=(20, 6, -2), trunk=(10, 8, 2), look=BS_C,
          grip=BS_GRIP, shaft=BS_SHAFT, face=(0.0, 0.85, -0.50), pole=(-0.3, 0.6, -0.7),
          free=(0.40, 0.18, 0.80), two=(0.22, 0.0)),
        k(28, w=(0.78,), crouch=(0.09,), pelvis=(10, 4, 0), trunk=(2, 6, 2), grip=(0.18, -0.44, 0.80),
          shaft=(0.55, -0.60, 0.55), face=(0.0, 0.45, -0.90), free=(0.38, 0.16, 0.82), two=(0.22, 0.0)),
        k(34, footR=(-0.18, -0.20, -10, 0, 0.03, 0), w=(0.55,), pelvis=(6, 7, 0), trunk=(0, 9, 0), two=(0.22, 0.6),
          grip=(-0.04, -0.30, 0.70), shaft=(0.3, -0.35, 0.89), face=(0.95, 0.15, -0.2)),
        k(39, READY),
    ])

NET_READY = dict(READY, crouch=(0.09,), pelvis=(0, 9, 0), trunk=(0, 11, 0), grip=(-0.06, -0.34, 0.70),   # out of the chest
                 shaft=(0.15, -0.35, 0.92), look=(0.0, -3.0, 0.9))
VF_C = (-0.42, -0.48, 0.86)
VF_GRIP, VF_SHAFT = grip_from_contact(VF_C, (-0.70, -0.25, 0.67), 0.48)

VOLLEY_FH = dict(
    name='volley_fh', sport='tennis', frames=24, contact=12, face='focus', prop='racquet',
    notes='Forehand volley at the net. A small shoulder turn (no backswing), the racquet head up, a short punch '
          'in front of the body while the left foot steps forward into the ball, then a short follow-through '
          'and back to the net ready position.',
    chain=dict(window=(6, 14), lead=dict(pelvis=1.5, trunk=0.8)),
    keys=[
        k(0, NET_READY),
        k(6, pelvis=(-20, 8, 0), trunk=(-15, 10, 0), grip=(-0.26, -0.20, 0.80), shaft=(-0.15, 0.10, 0.98),
          face=(-0.3, -0.95, 0.0), two=(0.22, 0.0), free=(-0.05, -0.30, 0.82), freeDir=(-0.6, -0.6, 0.3),
          footL=(0.25, -0.14, 20, 0, 0.03, 0), look=(-0.4, -1.5, 0.9)),
        k(12, footL=(0.20, -0.27, 15, 0, 0, 0), w=(0.35,), crouch=(0.08,), pelvis=(-5, 8, 0), trunk=(-5, 9, 0),
          look=VF_C, grip=VF_GRIP, shaft=VF_SHAFT, face=(-0.05, -0.98, 0.15), pole=(-0.6, 0.4, -0.6),
          free=(0.10, -0.26, 0.80), two=(0.22, 0.0)),
        k(16, grip=(-0.12, -0.42, 0.80), shaft=(-0.50, -0.40, 0.76), face=(0.1, -0.9, 0.4), pelvis=(0, 8, 0),
          trunk=(2, 9, 0), two=(0.22, 0.0)),
        k(20, footL=(0.26, -0.14, 25, 0, 0.02, 0), two=(0.22, 0.8), w=(0.48,)),
        k(23, NET_READY),
    ])

VB_C = (0.40, -0.48, 0.86)
VB_GRIP, VB_SHAFT = grip_from_contact(VB_C, (0.70, -0.25, 0.67), 0.48)

VOLLEY_BH = dict(
    name='volley_bh', sport='tennis', frames=24, contact=12, face='focus', prop='racquet',
    notes='Backhand volley at the net, one-handed. The left paw guides the racquet back on the throat, the right '
          'foot steps across into the ball, a short punch with the face slightly open, the left arm goes back '
          'for balance, then back to the net ready position.',
    chain=dict(window=(6, 14), lead=dict(pelvis=1.5, trunk=0.8)),
    keys=[
        k(0, NET_READY),
        k(6, pelvis=(22, 8, 0), trunk=(24, 10, 0), grip=(0.12, -0.18, 0.84), shaft=(0.15, 0.10, 0.98),
          face=(-0.3, 0.95, 0.0), two=(0.22, 0.9), footR=(-0.20, -0.16, -10, 0, 0.03, 0), look=(0.4, -1.5, 0.9)),
        k(12, footR=(-0.04, -0.29, 20, 0, 0, 0), w=(0.68,), crouch=(0.08,), pelvis=(10, 8, 0), trunk=(8, 9, 0),
          look=VB_C, grip=VB_GRIP, shaft=VB_SHAFT, face=(0.05, 0.98, -0.15), pole=(-0.2, 0.6, -0.7),
          two=(0.22, 0.0), free=(0.32, 0.08, 0.80), freeDir=(0.6, 0.4, -0.4), freePole=(0.5, 0.6, -0.4)),
        k(16, grip=(0.12, -0.44, 0.80), shaft=(0.50, -0.40, 0.76), face=(-0.1, 0.9, -0.4), two=(0.22, 0.0),
          free=(0.30, 0.06, 0.80)),
        k(20, footR=(-0.24, -0.14, -20, 0, 0.02, 0), two=(0.22, 0.8), w=(0.5,)),
        k(23, NET_READY),
    ])

SM_C = (-0.10, -0.32, 1.62)
SM_GRIP, SM_SHAFT = grip_from_contact(SM_C, (0.0, -0.35, 0.94), 0.48)

SMASH = dict(
    name='smash', sport='tennis', frames=46, contact=26, face='focus', prop='racquet',
    notes='Overhead smash. Turn side-on as the right foot drops back, the racquet goes straight up behind the '
          'head while the left arm points at the ball, trophy, racquet drop, a hop off both feet, contact high '
          'in front at full reach with the left arm pulled down, pronation, land on the left foot with the right '
          'leg kicking back, recover to ready.',
    chain=dict(window=(16, 28), lead=dict(pelvis=2.5, trunk=1.2)),
    keys=[
        k(0, READY),
        k(6, footR=(-0.24, 0.10, -85, 0, 0, 0), footL=(0.08, -0.14, -40, 0, 0, 0), w=(0.62,), crouch=(0.06,),
          pelvis=(-60, 4, 0), trunk=(-20, 4, 6), grip=(-0.14, 0.10, 0.96), shaft=(0.30, 0.25, 0.92),
          face=(0.60, -0.80, -0.06), two=(0.22, 0.0), free=(0.04, -0.18, 1.10), freeDir=(0.0, -0.3, 1.0),
          freePole=(0.5, 0.2, -0.5), look=(0.0, -0.8, 2.6)),
        k(14, crouch=(0.10,), w=(0.66,), pelvis=(-70, 0, 6), trunk=(-24, -10, 15), grip=(-0.14, 0.16, 0.97),
          shaft=(0.38, 0.24, 0.89), face=(0.64, -0.77, -0.06), free=(0.04, -0.17, 1.11), look=(0.0, -0.6, 2.2),
          footR=(-0.22, 0.10, -80, 20, 0, 0), ears=(0, -8, 0, -8)),
        k(20, crouch=(0.06,), pelvis=(-50, -4, 4), trunk=(-24, -12, 12), footR=(-0.20, 0.08, -70, 40, 0, 0),
          grip=(-0.18, 0.17, 1.00), shaft=(-0.50, 0.36, -0.79), face=(0.87, 0.21, -0.45), free=(-0.10, 0.10, 0.90),
          pole=(-0.5, 0.1, 0.85)),
        k(24, crouch=(-0.07,), footL=(0.08, -0.14, -35, 45, 0.03, 0), footR=(-0.18, 0.06, -60, 50, 0.04, 0),
          pelvis=(-24, -4, 0), trunk=(-10, -6, 8), grip=(-0.10, 0.06, 1.14), shaft=(0.81, -0.21, 0.55),
          face=(-0.11, -0.97, -0.21), free=(0.02, -0.04, 1.20)),
        k(26, crouch=(-0.09,), footL=(0.08, -0.16, -30, 35, 0.06, 0), footR=(-0.16, 0.04, -55, 40, 0.07, 0),
          w=(0.45,), pelvis=(-6, 0, 0), trunk=(10, 6, -6), look=SM_C, grip=SM_GRIP, shaft=SM_SHAFT,
          face=(0.0, -0.94, -0.35), pole=(-0.6, 0.3, 0.2), free=(0.15, -0.18, 0.88), freeDir=(0.2, -0.2, -0.9)),
        k(30, crouch=(-0.04,), grip=(-0.03, -0.38, 1.02), shaft=(0.74, -0.67, 0.10), face=(0.30, 0.19, -0.94),
          pelvis=(8, 4, 0), trunk=(18, 10, -6), free=(0.20, -0.10, 0.77), look=(0.2, -6.0, 0.4)),
        k(34, footL=(0.10, -0.12, -15, 0, 0, 0), footR=(-0.14, 0.24, -60, 50, 0.08, 0), w=(0.05,), crouch=(0.10,),
          pelvis=(15, 10, 0), trunk=(20, 16, -4), grip=(0.12, -0.25, 0.56), shaft=(0.52, 0.78, -0.35),
          face=(-0.33, -0.19, -0.92), pole=(0.0, 0.4, -0.9), free=(0.27, 0.08, 0.75), two=(0.22, 0.0)),
        k(40, footR=(-0.24, -0.08, -30, 0, 0, 0), footL=(0.24, -0.10, 20, 0, 0, 0), w=(0.45,), crouch=(0.075,),
          pelvis=(5, 7, 0), trunk=(0, 9, 0), grip=(-0.09, -0.30, 0.60), shaft=(0.25, -0.45, 0.86),
          face=(0.95, 0.15, -0.2), two=(0.22, 0.6), free=(0.12, -0.26, 0.66), look=(-0.2, -6.0, 0.9)),
        k(45, READY),
    ])

# ---------------------------------------------------------------------------
# cricket (right-handed batter; the bowler is at -Y; side-on stance, chest to the off side = -X)
# ---------------------------------------------------------------------------
# The real guard (Nelson 2026-10-26): the toe of the bat rests on the ground beside the toes of the back foot, just
# outside them; both paws together at the top of the handle by the front thigh, the arms hanging close to the body;
# the handle leaning a little toward the bowler. The face is open toward cover (70 degrees off the bowler line): Scout's
# right wrist cannot turn it further with the toe grounded (scanned 2026-10-26; a square face lifts the toe 7-13 cm). This needs the junior bat (scout_params.BAT_SCALE):
# with the adult bat the paws had to sit at the chin (bat upright) or far out in front (bat angled). The paws clear
# the belly (its front is at x -0.22, out past his toes at -0.16) and the left paw overlaps the right on the short
# handle (two -0.065: the handle top is at -0.061).
STANCE_GRIP, STANCE_SHAFT = (-0.27, -0.08, 0.483), (-0.055, 0.481, -0.875)
STANCE = dict(footL=(-0.10, -0.17, -80, 0, 0, 0), footR=(-0.10, 0.19, -95, 0, 0, 0), w=(0.5,), crouch=(0.085,),
              offset=(0.0, 0.0), pelvis=(-90, 14, 0), trunk=(15, 14, 0), look=(0.0, -12.0, 0.9), tilt=(0,),
              grip=STANCE_GRIP, shaft=STANCE_SHAFT, face=(-0.855, -0.476, -0.207), pole=(-0.5, 0.5, -0.6),
              two=(-0.065, 1.0), ftol=(10.0,), freePole=(0.2, -0.6, -0.6), ears=(0, -4, 0, -4))

# Every batting stroke starts and ends in the guard (STANCE): the trigger at frame 2, the pick-up (BACKLIFT_MID) at 5.
# The keys that stroke_check.py found inside the body are moved out by scripts/fix_strokes.py (scout_clips_tuned.json).
# the pick-up at the start of the backlift: the paws rise out in front and the bat comes nearly upright, a little to
# the off side. Straight from the guard into the backlift, the arm joints turned the other way and the bat head swung
# round behind Scout's back; with the paws closer in (0.31 out, 0.74 up), the bat passed through his hips (2026-10-29)
BACKLIFT_MID = dict(grip=(-0.38, 0.0, 0.66), shaft=(-0.2, 0.25, -0.95), face=(0.0, -1.0, 0.0), ftol=(90.0,))

BAT_STANCE = dict(
    name='bat_stance', sport='cricket', frames=48, loop=True, face='focus', prop='bat',
    notes='Side-on guard: feet either side of the crease line, knees flexed, head level and turned fully to the '
          'bowler, bat toe grounded beside the back toes, both paws together at the top of the handle by the front thigh (left paw on top), the arms hanging close to the body.',
    keys=[
        k(0, STANCE),
        k(10, grip=(-0.27, -0.08, 0.513), shaft=STANCE_SHAFT, crouch=(0.09,)),   # the bat taps
        k(16, STANCE),
        k(30, w=(0.48,), crouch=(0.08,)),
        k(40, grip=(-0.27, -0.08, 0.503), shaft=STANCE_SHAFT),
        k(46, STANCE),
    ])

CD_C = (-0.30, -0.60, 0.12)
CD_GRIP, CD_SHAFT = grip_from_contact(CD_C, (0.05, -0.15, -0.99), 0.50)   # the bat leans in a little: paws out from the belly

COVER_DRIVE = dict(
    name='cover_drive', sport='cricket', frames=40, contact=24, face='focus', prop='bat',
    notes='Front-foot cover drive. Backlift with the face open, the front foot strides late to the pitch of the ball '
          '(front ankle inside the line), head over the front knee, high front elbow, contact under the eyes beside '
          'the front pad, the bat face to cover, hands through to a high finish, back toe drags. The stride is a '
          'small lunge-hop for a rabbit (0.30 m legs). Scout-shaped: the paws stay out in front of the belly and the '
          'raised bat leans out over the off side, clear of his large head.',
    chain=dict(window=(14, 28), lead=dict(pelvis=2.0, trunk=1.0)),
    keys=[
        k(0, STANCE),
        k(3, STANCE, footR=(-0.11, 0.19, -95, 0, 0, 0)),
        k(6, BACKLIFT_MID),
        k(13, grip=(-0.32, 0.08, 0.78), shaft=(-0.45, 0.55, 0.70), face=(0.44, -0.54, 0.71), pole=(-0.6, 0.3, -0.4),
          pelvis=(-95, 12, -2), trunk=(10, 12, -4), look=(-0.1, -6.0, 0.6)),
        k(16, footL=(-0.16, -0.29, -65, 0, 0.05, 0), w=(0.6,), crouch=(0.10,),
          grip=(-0.30, 0.10, 0.84), look=(-0.25, -1.5, 0.3)),   # the bat interpolates: a top-of-backlift angle is out of the wrist's reach
        k(20, footL=(-0.18, -0.34, -50, 0, 0, 0), w=(0.32,), crouch=(0.13,), offset=(-0.02, -0.04),
          pelvis=(-72, 10, 0), trunk=(0, 14, 0), grip=(-0.30, -0.18, 0.76), shaft=(-0.35, 0.15, 0.92),
          face=(0.94, 0.06, 0.35), look=(-0.30, -0.65, 0.15)),
        k(24, footR=(-0.11, 0.15, -95, 30, 0, 15), w=(0.24,), crouch=(0.135,), offset=(-0.03, -0.05),
          pelvis=(-60, 11, 0), trunk=(-8, 16, 4), look=CD_C, grip=CD_GRIP, shaft=CD_SHAFT,
          face=(-0.60, -0.80, 0.0), pole=(-0.5, 0.4, -0.7)),
        k(29, w=(0.2,), crouch=(0.12,), pelvis=(-48, 9, 0), trunk=(4, 13, 2), grip=(-0.36, -0.58, 0.80),
          shaft=(-0.50, -0.55, 0.67), face=(-0.30, 0.60, -0.70), look=(-0.9, -3.0, 0.3)),
        k(35, w=(0.22,), crouch=(0.11,), pelvis=(-40, 7, 0), trunk=(10, 10, 0), grip=(-0.34, -0.36, 0.90),
          shaft=(-0.60, 0.20, 0.77), face=(0.73, -0.24, 0.63), footR=(-0.12, 0.09, -95, 45, 0, 25)),
        k(39, w=(0.24,), crouch=(0.11,), pelvis=(-40, 7, 0), trunk=(10, 10, 0), grip=(-0.34, -0.36, 0.91),
          shaft=(-0.60, 0.20, 0.77), face=(0.73, -0.24, 0.63)),
    ])

# Batting strokes for Scout Sixes. Shared phases: the trigger (a small back-and-across step), the backlift, the
# step (front foot to the pitch of the ball, or back and across), the downswing led by the hips, contact under
# the eyes, the follow-through. Back-foot strokes stand taller (less crouch) with the weight on the right foot.
TRIGGER = dict(footR=(-0.12, 0.21, -97, 0, 0, 0), w=(0.52,))
BACKLIFT = dict(grip=(-0.12, 0.08, 0.80), shaft=(-0.25, 0.55, 0.80), face=(-0.9, -0.1, 0.3), pole=(-0.6, 0.3, -0.4))
HIGH_LIFT = dict(grip=(-0.06, 0.10, 0.92), shaft=(-0.15, 0.45, 0.88), face=(-0.95, 0.0, 0.2), pole=(-0.6, 0.3, -0.4))
BACK_ACROSS = dict(footR=(-0.18, 0.27, -100, 0, 0, 0), footL=(-0.13, 0.00, -75, 0, 0, 0), w=(0.76,), crouch=(0.06,),
                   offset=(-0.02, 0.0))

FD_C = (-0.13, -0.46, 0.19)
FD_GRIP, FD_SHAFT = grip_from_contact(FD_C, (0.0, 0.28, -0.96), 0.50)

FORWARD_DEFENCE = dict(
    name='fdef', sport='cricket', frames=36, contact=22, face='focus', prop='bat',
    notes='Forward defence: a small backlift, the front foot strides to the pitch of the ball, head over the front '
          'knee, the bat comes down straight beside the front pad with the handle ahead of the blade (a dead bat, '
          'soft hands), the bat face to the pitch. Held, then back to the guard.',
    chain=dict(window=(14, 24), lead=dict(pelvis=1.0, trunk=0.5)),
    keys=[
        k(0, STANCE),
        k(2, STANCE, **TRIGGER),
        k(5, BACKLIFT_MID),
        k(10, BACKLIFT, pelvis=(-92, 13, 0), look=(-0.1, -6.0, 0.6)),
        k(15, footL=(-0.15, -0.28, -62, 0, 0.05, 0), w=(0.55,), crouch=(0.11,),
          grip=(-0.12, -0.12, 0.80), shaft=(-0.15, 0.80, 0.30), face=(-0.95, -0.1, 0.25), look=(-0.2, -2.0, 0.3)),
        k(19, footL=(-0.17, -0.33, -58, 0, 0, 0), w=(0.32,), crouch=(0.14,), offset=(-0.02, -0.05),
          pelvis=(-78, 9, 0), trunk=(6, 10, 0), grip=(-0.13, -0.50, 0.68), shaft=(-0.04, 0.12, -0.99),
          face=(0.0, -1.0, -0.12), look=FD_C),
        k(22, footR=(-0.12, 0.19, -95, 15, 0, 8), w=(0.26,), crouch=(0.15,), offset=(-0.02, -0.06),
          pelvis=(-76, 9, 0), trunk=(6, 11, 0), look=FD_C, grip=FD_GRIP, shaft=FD_SHAFT,
          face=(0.0, -0.96, -0.28), pole=(-0.5, 0.4, -0.7)),
        k(27, w=(0.27,), crouch=(0.15,), grip=(-0.13, -0.56, 0.63), shaft=(0.0, 0.26, -0.97), face=(0.0, -0.96, -0.26),
          look=(-0.13, -0.50, 0.10)),
        k(31, STANCE, footL=(-0.13, -0.24, -70, 0, 0.03, 0), footR=(-0.11, 0.19, -95, 0, 0, 0), w=(0.45,),
          crouch=(0.10,), grip=(-0.15, -0.12, 0.72), shaft=(-0.22, 0.24, -0.94)),
        k(35, STANCE),
    ])

BD_C = (-0.14, -0.06, 0.24)
BD_GRIP, BD_SHAFT = grip_from_contact(BD_C, (0.0, 0.26, -0.97), 0.50)

BACK_DEFENCE = dict(
    name='bdef', sport='cricket', frames=36, contact=22, face='focus', prop='bat',
    notes='Back defence: the back foot goes back and across toward off stump, the front foot follows, the body '
          'stays side-on and tall, the high front elbow brings the bat down straight under the eyes in front of '
          'the back pad, handle ahead of the blade, soft hands. Held, then back to the guard.',
    chain=dict(window=(12, 24), lead=dict(pelvis=1.0, trunk=0.5)),
    keys=[
        k(0, STANCE),
        k(2, STANCE, **TRIGGER),
        k(5, BACKLIFT_MID),
        k(10, BACKLIFT, footR=(-0.17, 0.26, -100, 0, 0, 0), w=(0.70,), crouch=(0.07,), pelvis=(-95, 10, 0),
          look=(-0.1, -6.0, 0.7)),
        k(15, BACK_ACROSS, grip=(-0.14, -0.04, 0.84), shaft=(-0.12, 0.80, 0.35), face=(-0.95, -0.1, 0.2),
          pelvis=(-92, 9, 0), trunk=(8, 12, 0), look=(-0.2, -2.0, 0.4)),
        k(19, BACK_ACROSS, pelvis=(-88, 7, 0), trunk=(6, 8, 0), grip=(-0.14, -0.14, 0.76),
          shaft=(-0.04, 0.10, -0.99), face=(0.0, -1.0, -0.1), look=BD_C),
        k(22, BACK_ACROSS, footR=(-0.18, 0.27, -100, 12, 0, 6), pelvis=(-86, 7, 0), trunk=(6, 9, 0), look=BD_C,
          grip=BD_GRIP, shaft=BD_SHAFT, face=(0.0, -0.97, -0.26), pole=(-0.5, 0.4, -0.7)),
        k(27, BACK_ACROSS, grip=(-0.14, -0.20, 0.71), shaft=(0.0, 0.24, -0.97), face=(0.0, -0.97, -0.24),
          look=(-0.14, -0.10, 0.15)),
        k(31, STANCE, footR=(-0.14, 0.24, -98, 0, 0, 0), footL=(-0.12, -0.10, -78, 0, 0, 0), w=(0.55,),
          crouch=(0.08,), grip=(-0.15, -0.02, 0.73), shaft=(-0.22, 0.25, -0.94)),
        k(35, STANCE),
    ])

SD_C = (-0.20, -0.58, 0.13)
SD_GRIP, SD_SHAFT = grip_from_contact(SD_C, (0.08, -0.15, -0.99), 0.50)   # the bat leans in a little: paws out

STRAIGHT_DRIVE = dict(
    name='straight', sport='cricket', frames=40, contact=24, face='focus', prop='bat',
    notes='Straight drive: a backlift, the front foot strides straight down the line of the ball, the head over the '
          'front knee, the full face of the bat swings down the line, contact under the eyes beside the front pad, '
          'the bat follows the ball back past the bowler to a high finish. Scout-shaped: the paws stay out in front '
          'of the belly and the raised bat leans out over the off side, clear of his large head.',
    chain=dict(window=(14, 28), lead=dict(pelvis=2.0, trunk=1.0)),
    keys=[
        k(0, STANCE),
        k(2, STANCE, **TRIGGER),
        k(5, BACKLIFT_MID),
        k(11, grip=(-0.32, 0.08, 0.78), shaft=(-0.45, 0.55, 0.70), face=(0.44, -0.54, 0.71), pole=(-0.6, 0.3, -0.4),
          pelvis=(-94, 12, -2), trunk=(10, 12, -4), look=(-0.1, -6.0, 0.6)),
        k(15, footL=(-0.13, -0.29, -55, 0, 0.05, 0), w=(0.6,), crouch=(0.10,),
          grip=(-0.30, 0.10, 0.84), look=(-0.2, -1.5, 0.3)),
        k(20, footL=(-0.14, -0.35, -42, 0, 0, 0), w=(0.32,), crouch=(0.13,), offset=(-0.02, -0.05),
          pelvis=(-74, 10, 0), trunk=(0, 14, 0), grip=(-0.30, -0.24, 0.80), shaft=(-0.30, 0.30, 0.90),
          face=(0.94, 0.06, 0.35), look=(-0.22, -0.70, 0.15)),
        k(24, footR=(-0.11, 0.15, -95, 30, 0, 15), w=(0.24,), crouch=(0.135,), offset=(-0.03, -0.05),
          pelvis=(-64, 9, 0), trunk=(-6, 10, 3), look=SD_C, grip=SD_GRIP, shaft=SD_SHAFT,
          face=(-0.10, -0.99, 0.0), pole=(-0.5, 0.4, -0.7)),
        k(29, w=(0.2,), crouch=(0.12,), pelvis=(-52, 9, 0), trunk=(2, 13, 2), grip=(-0.30, -0.62, 0.82),
          shaft=(-0.10, -0.75, 0.65), face=(0.0, 0.65, 0.75), look=(-0.3, -3.0, 0.4)),
        k(35, w=(0.22,), crouch=(0.11,), pelvis=(-44, 7, 0), trunk=(8, 10, 0), grip=(-0.32, -0.42, 0.92),
          shaft=(-0.60, 0.20, 0.77), face=(0.73, -0.24, 0.63), footR=(-0.12, 0.09, -95, 45, 0, 25)),
        k(39, w=(0.24,), crouch=(0.11,), pelvis=(-44, 7, 0), trunk=(8, 10, 0), grip=(-0.32, -0.42, 0.93),
          shaft=(-0.60, 0.20, 0.77), face=(0.73, -0.24, 0.63)),
    ])

OD_C = (-0.08, -0.52, 0.14)
OD_GRIP, OD_SHAFT = grip_from_contact(OD_C, (0.05, -0.15, -0.99), 0.50)

ON_DRIVE = dict(
    name='ondrive', sport='cricket', frames=40, contact=24, face='focus', prop='bat',
    notes='On drive: the front foot strides toward the line of a straighter ball and points more down the pitch, '
          'the hips open earlier than on the cover drive, the bat swings down the line with the face closing '
          'toward mid-on, the top hand stays in control, finish high over the left shoulder.',
    chain=dict(window=(14, 28), lead=dict(pelvis=2.5, trunk=1.0)),
    keys=[
        k(0, STANCE),
        k(2, STANCE, **TRIGGER),
        k(5, BACKLIFT_MID),
        k(11, HIGH_LIFT, pelvis=(-94, 12, -2), trunk=(10, 12, -4), look=(-0.05, -6.0, 0.6)),
        k(15, footL=(-0.09, -0.28, -45, 0, 0.05, 0), w=(0.6,), crouch=(0.10,),
          grip=(-0.05, 0.06, 0.94), shaft=(-0.10, 0.40, 0.91), face=(-0.95, 0.0, 0.2), look=(-0.1, -1.5, 0.3)),
        k(20, footL=(-0.08, -0.34, -32, 0, 0, 0), w=(0.32,), crouch=(0.13,), offset=(0.0, -0.05),
          pelvis=(-66, 10, 0), trunk=(-2, 14, 0), grip=(-0.10, -0.22, 0.84), shaft=(-0.04, 0.22, 0.97),
          face=(-0.55, -0.83, 0.0), look=(-0.10, -0.65, 0.15)),
        k(24, footR=(-0.11, 0.15, -95, 35, 0, 18), w=(0.24,), crouch=(0.135,), offset=(0.0, -0.05),
          pelvis=(-50, 9, 0), trunk=(-10, 10, 2), look=OD_C, grip=OD_GRIP, shaft=OD_SHAFT,
          face=(0.45, -0.89, 0.0), pole=(-0.4, 0.4, -0.7)),
        k(29, w=(0.2,), crouch=(0.12,), pelvis=(-38, 9, 0), trunk=(-4, 12, 2), grip=(-0.04, -0.58, 0.80),
          shaft=(0.35, -0.55, 0.75), face=(0.60, 0.55, 0.30), look=(0.6, -3.0, 0.4)),
        k(35, w=(0.22,), crouch=(0.11,), pelvis=(-30, 7, 0), trunk=(4, 10, 0), grip=(0.0, -0.36, 1.02),
          shaft=(0.45, 0.40, 0.80), face=(0.85, -0.50, 0.0), footR=(-0.10, 0.09, -80, 45, 0, 25)),
        k(39, w=(0.24,), crouch=(0.11,), pelvis=(-30, 7, 0), trunk=(4, 10, 0), grip=(0.0, -0.36, 1.03),
          shaft=(0.45, 0.40, 0.80), face=(0.85, -0.50, 0.0)),
    ])

FL_C = (-0.02, -0.40, 0.18)
FL_GRIP, FL_SHAFT = grip_from_contact(FL_C, (0.15, 0.10, -0.98), 0.50)

FLICK = dict(
    name='flick', sport='cricket', frames=36, contact=22, face='focus', prop='bat',
    notes='Flick off the pads: a ball on the pads, the front foot steps a little across to the line, the bat comes '
          'down straight and the wrists roll the face toward square leg at contact in front of the front pad, '
          'a short, low wristy follow-through around to the leg side.',
    chain=dict(window=(14, 26), lead=dict(pelvis=1.5, trunk=0.5)),
    keys=[
        k(0, STANCE),
        k(2, STANCE, **TRIGGER),
        k(5, BACKLIFT_MID),
        k(10, BACKLIFT, pelvis=(-92, 13, 0), look=(0.0, -6.0, 0.5)),
        k(15, footL=(-0.10, -0.27, -50, 0, 0.05, 0), w=(0.55,), crouch=(0.11,),
          grip=(-0.10, -0.08, 0.80), shaft=(-0.10, 0.30, 0.95), face=(-0.95, -0.1, 0.25), look=(0.0, -2.0, 0.3)),
        k(19, footL=(-0.09, -0.31, -45, 0, 0, 0), w=(0.33,), crouch=(0.13,), offset=(0.0, -0.04),
          pelvis=(-70, 9, 0), trunk=(0, 10, 0), grip=(-0.08, -0.42, 0.70), shaft=(0.05, 0.12, -0.99),
          face=(0.2, -0.98, 0.0), look=FL_C),
        k(22, footR=(-0.11, 0.17, -92, 20, 0, 10), w=(0.27,), crouch=(0.135,), offset=(0.0, -0.05),
          pelvis=(-58, 9, 0), trunk=(-8, 10, 0), look=FL_C, grip=FL_GRIP, shaft=FL_SHAFT,
          face=(0.85, -0.50, 0.0), pole=(-0.4, 0.4, -0.7)),
        k(26, w=(0.26,), crouch=(0.13,), pelvis=(-48, 9, 0), trunk=(-6, 10, 0), grip=(0.02, -0.44, 0.64),
          shaft=(0.70, -0.05, -0.70), face=(0.30, 0.90, -0.30), look=(0.8, -1.5, 0.2)),
        k(30, w=(0.3,), crouch=(0.12,), pelvis=(-50, 9, 0), trunk=(-4, 12, 0), grip=(0.0, -0.34, 0.76),
          shaft=(0.80, 0.30, -0.50), face=(-0.10, 0.90, 0.40), look=(1.5, -1.0, 0.3)),
        k(35, w=(0.32,), crouch=(0.12,), pelvis=(-52, 9, 0), trunk=(-2, 12, 0), grip=(0.0, -0.33, 0.77),
          shaft=(0.80, 0.30, -0.50), face=(-0.10, 0.90, 0.40)),
    ])

GL_C = (0.02, -0.18, 0.26)
GL_GRIP, GL_SHAFT = grip_from_contact(GL_C, (0.05, 0.25, -0.97), 0.50)

LEG_GLANCE = dict(
    name='glance', sport='cricket', frames=34, contact=20, face='focus', prop='bat',
    notes='Leg glance: a ball on the hip, the back foot goes back and a little across, the body stays tall and '
          'side-on, the bat comes down in front of the hip and the wrists turn the face to fine leg late, so the '
          'ball runs off the face behind square. Almost no follow-through.',
    chain=dict(window=(12, 22), lead=dict(pelvis=1.0, trunk=0.5)),
    keys=[
        k(0, STANCE),
        k(2, STANCE, **TRIGGER),
        k(5, BACKLIFT_MID),
        k(10, BACKLIFT, footR=(-0.14, 0.25, -98, 0, 0, 0), w=(0.68,), crouch=(0.07,), look=(0.05, -6.0, 0.7)),
        k(15, footR=(-0.15, 0.26, -98, 0, 0, 0), footL=(-0.08, -0.05, -70, 0, 0, 0), w=(0.72,), crouch=(0.06,),
          pelvis=(-86, 9, 0), trunk=(4, 12, 0), grip=(-0.10, -0.04, 0.82), shaft=(-0.05, 0.25, 0.97),
          face=(-0.95, -0.1, 0.2), look=(0.0, -1.5, 0.4)),
        k(20, footR=(-0.15, 0.26, -98, 8, 0, 4), footL=(-0.08, -0.05, -70, 0, 0, 0), w=(0.74,), crouch=(0.07,),
          pelvis=(-78, 10, 0), trunk=(-8, 16, 0), look=GL_C, grip=GL_GRIP, shaft=GL_SHAFT,
          face=(0.75, 0.0, 0.0), pole=(-0.4, 0.4, -0.7)),
        k(25, w=(0.72,), crouch=(0.07,), pelvis=(-76, 9, 0), trunk=(-8, 15, 0), grip=(0.03, -0.22, 0.70),
          shaft=(0.25, 0.30, -0.92), face=(0.80, -0.20, 0.20), look=(0.6, 1.0, 0.2)),
        k(29, STANCE, footR=(-0.13, 0.23, -97, 0, 0, 0), footL=(-0.10, -0.12, -76, 0, 0, 0), w=(0.56,),
          crouch=(0.08,), grip=(-0.14, -0.02, 0.73), shaft=(-0.20, 0.25, -0.95)),
        k(33, STANCE),
    ])

PU_C = (-0.18, -0.12, 0.27)
PU_GRIP, PU_SHAFT = grip_from_contact(PU_C, (-0.05, 0.05, -1.0), 0.50)

BACK_FOOT_PUNCH = dict(
    name='bpunch', sport='cricket', frames=38, contact=23, face='focus', prop='bat',
    notes='Back-foot punch: back and across, up on the toes of the back foot to get over a rising ball, the high '
          'front elbow, a vertical bat punched through the line toward cover with a short, checked follow-through.',
    chain=dict(window=(13, 26), lead=dict(pelvis=1.5, trunk=0.5)),
    keys=[
        k(0, STANCE),
        k(2, STANCE, **TRIGGER),
        k(5, BACKLIFT_MID),
        k(10, HIGH_LIFT, footR=(-0.17, 0.26, -100, 0, 0, 0), w=(0.70,), crouch=(0.07,), pelvis=(-95, 10, 0),
          look=(-0.1, -6.0, 0.7)),
        k(16, BACK_ACROSS, grip=(-0.12, 0.0, 0.92), shaft=(-0.10, 0.35, 0.93), face=(-0.95, -0.1, 0.2),
          pelvis=(-94, 9, 0), trunk=(8, 10, 0), look=(-0.25, -2.0, 0.5)),
        k(20, BACK_ACROSS, footR=(-0.18, 0.27, -100, 25, 0, 12), crouch=(0.03,), pelvis=(-86, 9, 0),
          trunk=(2, 12, 0), grip=(-0.16, -0.16, 0.84), shaft=(-0.06, 0.18, 0.98), face=(-0.6, -0.8, 0.0),
          look=PU_C),
        k(23, BACK_ACROSS, footR=(-0.18, 0.27, -100, 30, 0, 15), crouch=(0.03,), pelvis=(-80, 9, 0),
          trunk=(-4, 14, 0), look=PU_C, grip=PU_GRIP, shaft=PU_SHAFT, face=(-0.40, -0.92, 0.0),
          pole=(-0.5, 0.4, -0.7)),
        k(28, BACK_ACROSS, footR=(-0.18, 0.27, -100, 18, 0, 8), crouch=(0.05,), pelvis=(-80, 9, 0),
          trunk=(-2, 12, 0), grip=(-0.22, -0.24, 0.80), shaft=(-0.20, -0.60, 0.77), face=(-0.30, 0.65, 0.70),
          look=(-1.0, -3.0, 0.3)),
        k(33, BACK_ACROSS, crouch=(0.06,), grip=(-0.22, -0.24, 0.81), shaft=(-0.20, -0.60, 0.77),
          face=(-0.30, 0.65, 0.70)),
        k(37, BACK_ACROSS, crouch=(0.07,), grip=(-0.16, -0.10, 0.75), shaft=(-0.22, 0.20, -0.95),
          face=(0.0, -1.0, 0.0)),
    ])

CT_C = (-0.67, 0.17, 0.52)
CT_GRIP, CT_SHAFT = grip_from_contact(CT_C, (-0.60, 0.40, -0.69), 0.50)

SQUARE_CUT = dict(
    name='cut', sport='cricket', frames=38, contact=22, face='focus', prop='bat',
    notes='Square cut: a short ball wide of off stump. Back and across, a high backlift, the arms extend away from '
          'the body and the bat comes down across the line, contact level with the body with the arms straight, '
          'the wrists roll over to keep the ball down, the follow-through finishes across the front of the body.',
    chain=dict(window=(12, 26), lead=dict(pelvis=1.5, trunk=1.0)),
    keys=[
        k(0, STANCE),
        k(2, STANCE, **TRIGGER),
        k(5, BACKLIFT_MID),
        k(10, HIGH_LIFT, footR=(-0.18, 0.26, -102, 0, 0, 0), w=(0.70,), crouch=(0.07,), pelvis=(-96, 10, 0),
          look=(-0.4, -6.0, 0.7)),
        k(15, BACK_ACROSS, footR=(-0.22, 0.25, -110, 0, 0, 0), grip=(-0.10, 0.06, 1.00),
          shaft=(-0.25, 0.50, 0.83), face=(-0.95, 0.0, 0.2), pelvis=(-98, 8, 0), trunk=(10, 8, 0),
          look=(-0.6, -2.0, 0.6)),
        k(19, BACK_ACROSS, footR=(-0.22, 0.25, -110, 0, 0, 0), offset=(-0.05, 0.0), pelvis=(-96, 9, -4),
          trunk=(6, 12, -6), grip=(-0.30, -0.02, 0.95), shaft=(-0.45, 0.45, 0.77), face=(-0.85, -0.2, 0.4),
          look=CT_C),
        k(22, BACK_ACROSS, footR=(-0.22, 0.25, -110, 10, 0, 5), offset=(-0.06, 0.0), pelvis=(-92, 10, -6),
          trunk=(2, 14, -8), look=CT_C, grip=CT_GRIP, shaft=CT_SHAFT, face=(-0.80, 0.30, -0.52),
          pole=(-0.3, 0.6, -0.6)),
        k(27, BACK_ACROSS, offset=(-0.05, 0.0), pelvis=(-86, 10, -4), trunk=(-2, 16, -4),
          grip=(-0.30, -0.08, 0.70), shaft=(-0.30, -0.35, -0.89), face=(-0.95, 0.0, 0.3),
          look=(-2.0, -0.5, 0.2)),
        k(32, BACK_ACROSS, offset=(-0.03, 0.0), pelvis=(-84, 9, 0), trunk=(0, 12, 0), grip=(-0.30, -0.14, 0.72),
          shaft=(0.05, -0.55, -0.83), face=(-0.90, -0.3, 0.2), look=(-2.0, -1.0, 0.2)),   # paws out from the belly
        k(37, STANCE),   # back to the guard, as the other strokes (the game blends on from here)
    ])

LC_C = (-0.40, 0.42, 0.36)
LC_GRIP, LC_SHAFT = grip_from_contact(LC_C, (-0.25, 0.60, -0.76), 0.50)

LATE_CUT = dict(
    name='latecut', sport='cricket', frames=36, contact=21, face='focus', prop='bat',
    notes='Late cut: the ball is let through past the body, then the bat comes down late and steers it with an '
          'open face, a dab toward third man. Back foot across, contact behind the body and low, soft hands, '
          'no follow-through.',
    chain=dict(window=(12, 24), lead=dict(pelvis=1.0, trunk=0.5)),
    keys=[
        k(0, STANCE),
        k(2, STANCE, **TRIGGER),
        k(5, BACKLIFT_MID),
        k(10, BACKLIFT, footR=(-0.18, 0.26, -102, 0, 0, 0), w=(0.70,), crouch=(0.07,), pelvis=(-96, 10, 0),
          look=(-0.4, -6.0, 0.7)),
        k(15, BACK_ACROSS, footR=(-0.22, 0.27, -112, 0, 0, 0), grip=(-0.12, 0.04, 0.92),
          shaft=(-0.25, 0.45, 0.86), face=(-0.95, 0.0, 0.2), pelvis=(-98, 9, 0), trunk=(10, 12, 0),
          look=(-0.5, -1.0, 0.5)),
        k(18, BACK_ACROSS, footR=(-0.22, 0.27, -112, 0, 0, 0), offset=(-0.04, 0.02), pelvis=(-100, 10, -4),
          trunk=(14, 12, -6), look=(-0.44, 0.0, 0.42)),
        k(21, BACK_ACROSS, footR=(-0.22, 0.27, -112, 6, 0, 3), offset=(-0.05, 0.03), pelvis=(-102, 11, -6),
          trunk=(16, 14, -8), look=LC_C, grip=LC_GRIP, shaft=LC_SHAFT, face=(-0.86, 0.19, 0.43),
          pole=(-0.3, 0.6, -0.6)),
        k(26, BACK_ACROSS, offset=(-0.05, 0.03), pelvis=(-100, 10, -5), trunk=(14, 12, -6),
          grip=(-0.25, 0.10, 0.70), shaft=(-0.25, 0.55, -0.80), face=(-0.86, 0.15, 0.40),
          look=(-1.2, 2.5, 0.2)),
        k(31, BACK_ACROSS, grip=(-0.16, -0.02, 0.74), shaft=(-0.25, 0.25, -0.93), face=(-0.3, -0.95, 0.0),
          look=(-0.3, -3.0, 0.6)),
        k(35, BACK_ACROSS, grip=(-0.15, -0.04, 0.74), shaft=(-0.22, 0.22, -0.95), face=(0.0, -1.0, 0.0),
          look=(0.0, -6.0, 0.8)),
    ])

PL_C = (-0.22, -0.40, 0.70)
PL_GRIP, PL_SHAFT = grip_from_contact(PL_C, (-0.80, -0.50, 0.10), 0.50)

PULL = dict(
    name='pull', sport='cricket', frames=38, contact=22, face='focus', prop='bat',
    notes='Pull: a short ball at chest height. The back foot goes back and pivots, the hips and chest turn square '
          'to the bowler, the bat comes down from a high backlift and swings horizontally across the line, contact '
          'in front of the body at arm\'s length with the face turned toward midwicket, the weight onto the back '
          'foot, the bat wraps round over the left shoulder.',
    chain=dict(window=(12, 26), lead=dict(pelvis=2.0, trunk=1.0)),
    keys=[
        k(0, STANCE),
        k(2, STANCE, **TRIGGER),
        k(5, BACKLIFT_MID),
        k(10, HIGH_LIFT, footR=(-0.15, 0.26, -98, 0, 0, 0), w=(0.70,), crouch=(0.07,), pelvis=(-95, 10, 0),
          look=(-0.1, -6.0, 1.0)),
        k(15, footR=(-0.14, 0.27, -70, 0, 0, 0), footL=(0.08, 0.02, -30, 0, 0.04, 0), w=(0.70,), crouch=(0.06,),
          offset=(0.0, 0.0), pelvis=(-72, 8, 0), trunk=(18, 8, 0), grip=(-0.12, 0.10, 1.02),
          shaft=(-0.35, 0.55, 0.76), face=(-0.95, 0.0, 0.2), look=(-0.2, -2.0, 0.9)),
        k(19, footR=(-0.14, 0.27, -60, 0, 0, 0), footL=(0.12, 0.03, -20, 0, 0, 0), w=(0.70,), crouch=(0.07,),
          pelvis=(-45, 8, 0), trunk=(10, 10, 0), grip=(0.0, -0.14, 0.90), shaft=(-0.75, 0.40, 0.52),
          face=(0.0, -0.80, 0.60), look=PL_C),
        k(22, footR=(-0.14, 0.27, -55, 10, 0, 5), footL=(0.12, 0.03, -20, 0, 0, 0), w=(0.74,), crouch=(0.08,),
          pelvis=(-20, 8, 0), trunk=(5, 12, 0), look=PL_C, grip=PL_GRIP, shaft=PL_SHAFT,
          face=(0.35, -0.94, 0.0), pole=(0.2, 0.6, -0.6)),
        k(26, w=(0.74,), crouch=(0.08,), pelvis=(0, 8, 0), trunk=(0, 10, 0), grip=(0.20, -0.18, 0.78),
          shaft=(0.55, -0.80, 0.10), face=(0.80, 0.55, 0.0), look=(2.0, -2.0, 0.3)),
        k(31, w=(0.72,), crouch=(0.08,), pelvis=(5, 7, 0), trunk=(4, 8, 0), grip=(0.14, 0.08, 0.98),
          shaft=(0.35, 0.70, -0.60), face=(0.80, -0.20, 0.50), look=(3.0, -1.0, 0.3)),
        k(37, w=(0.72,), crouch=(0.08,), pelvis=(5, 7, 0), trunk=(4, 8, 0), grip=(0.14, 0.08, 0.99),
          shaft=(0.35, 0.70, -0.60), face=(0.80, -0.20, 0.50), look=(3.0, -1.0, 0.3)),
    ])

HK_C = (-0.20, -0.14, 0.95)
HK_GRIP, HK_SHAFT = grip_from_contact(HK_C, (-0.55, -0.80, 0.25), 0.50)

HOOK = dict(
    name='hook', sport='cricket', frames=40, contact=23, face='focus', prop='bat',
    notes='Hook: a bouncer at head height. Back and across inside the line, the head moves to the off side of the '
          'ball, the hips and chest turn fully, the bat swings up and across at head height, contact later than '
          'the pull with the face turned to fine leg, the batter turns on the back foot and the bat finishes round '
          'over the left shoulder.',
    chain=dict(window=(12, 27), lead=dict(pelvis=2.0, trunk=1.0)),
    keys=[
        k(0, STANCE),
        k(2, STANCE, **TRIGGER),
        k(5, BACKLIFT_MID),
        k(10, HIGH_LIFT, footR=(-0.18, 0.27, -100, 0, 0, 0), w=(0.72,), crouch=(0.06,), pelvis=(-95, 10, 0),
          look=(-0.1, -6.0, 1.3)),
        k(15, footR=(-0.18, 0.28, -70, 0, 0, 0), footL=(0.04, 0.04, -35, 0, 0.04, 0), w=(0.74,), crouch=(0.05,),
          offset=(-0.03, 0.0), pelvis=(-74, 6, 0), trunk=(18, 4, -4), grip=(-0.10, 0.12, 1.08),
          shaft=(-0.30, 0.50, 0.81), face=(-0.95, 0.0, 0.2), look=(-0.3, -2.0, 1.1)),
        k(19, footR=(-0.18, 0.28, -60, 0, 0, 0), footL=(0.08, 0.04, -25, 0, 0, 0), w=(0.75,), crouch=(0.05,),
          offset=(-0.04, 0.0), pelvis=(-48, 6, 0), trunk=(12, 4, -6), grip=(-0.04, 0.0, 1.02),
          shaft=(-0.80, 0.45, 0.40), face=(0.0, -0.70, 0.70), look=HK_C),
        k(23, footR=(-0.18, 0.28, -50, 12, 0, 6), footL=(0.08, 0.04, -25, 0, 0, 0), w=(0.78,), crouch=(0.06,),
          offset=(-0.04, 0.0), pelvis=(-15, 6, 0), trunk=(8, 4, -8), look=HK_C, grip=HK_GRIP, shaft=HK_SHAFT,
          face=(0.85, -0.20, 0.30), pole=(0.3, 0.6, -0.4)),
        k(27, w=(0.78,), crouch=(0.07,), pelvis=(10, 6, 0), trunk=(4, 6, -4), grip=(0.18, 0.02, 0.94),
          shaft=(0.55, 0.75, 0.30), face=(0.70, -0.55, -0.40), look=(2.0, 2.0, 1.0)),
        k(32, w=(0.76,), crouch=(0.08,), pelvis=(20, 6, 0), trunk=(4, 6, 0), grip=(0.12, 0.10, 1.02),
          shaft=(0.30, 0.75, -0.59), face=(0.85, -0.20, 0.45), look=(2.0, 3.0, 0.6)),
        k(39, w=(0.74,), crouch=(0.08,), pelvis=(20, 6, 0), trunk=(4, 6, 0), grip=(0.12, 0.10, 1.03),
          shaft=(0.30, 0.75, -0.59), face=(0.85, -0.20, 0.45), look=(2.0, 3.0, 0.6)),
    ])

SL_C = (-0.10, -0.48, 0.20)
SL_GRIP, SL_SHAFT = grip_from_contact(SL_C, (0.05, -0.35, -0.94), 0.50)

SLOG = dict(
    name='slog', sport='cricket', frames=44, contact=26, face='focus', prop='bat',
    notes='Lofted slog: the front leg steps out toward the leg side to clear room, a very high backlift, the hips '
          'drive through first and the bat swings in a big arc from high to low to high, contact under the ball '
          'with the face open to the sky toward midwicket, a full finish with the bat wrapped round behind the left '
          'shoulder.',
    chain=dict(window=(16, 30), lead=dict(pelvis=3.0, trunk=1.5)),
    keys=[
        k(0, STANCE),
        k(2, STANCE, **TRIGGER),
        k(5, BACKLIFT_MID),
        k(12, grip=(-0.04, 0.12, 1.02), shaft=(-0.10, 0.60, 0.79), face=(-0.95, 0.0, 0.2), pole=(-0.6, 0.3, -0.4),
          pelvis=(-98, 10, -2), trunk=(14, 10, -4), look=(-0.1, -6.0, 0.6), w=(0.58,)),
        k(17, footL=(0.02, -0.28, -30, 0, 0.06, 0), w=(0.6,), crouch=(0.10,),
          grip=(-0.02, 0.14, 1.04), shaft=(-0.15, 0.62, 0.77), face=(-0.95, 0.0, 0.2), look=(-0.1, -1.5, 0.3)),
        k(22, footL=(0.06, -0.31, -22, 0, 0, 0), w=(0.36,), crouch=(0.13,), offset=(0.0, -0.04),
          pelvis=(-60, 10, 0), trunk=(8, 12, 0), grip=(-0.14, -0.10, 0.90), shaft=(-0.35, 0.40, 0.85),
          face=(-0.60, -0.80, 0.0), look=(-0.10, -0.70, 0.20)),
        k(26, footR=(-0.10, 0.15, -90, 35, 0, 18), w=(0.28,), crouch=(0.14,), offset=(0.0, -0.05),
          pelvis=(-35, 11, 0), trunk=(-14, 14, 4), look=SL_C, grip=SL_GRIP, shaft=SL_SHAFT,
          face=(0.45, -0.75, 0.50), pole=(-0.4, 0.4, -0.7)),
        k(31, w=(0.24,), crouch=(0.12,), pelvis=(-15, 8, 0), trunk=(-6, 8, 2), grip=(0.04, -0.52, 0.88),
          shaft=(0.40, -0.50, 0.77), face=(0.55, 0.65, 0.15), look=(1.0, -3.0, 2.0)),
        k(37, w=(0.26,), crouch=(0.11,), pelvis=(0, 6, 0), trunk=(0, 6, 0), grip=(0.16, -0.12, 1.06),
          shaft=(0.35, 0.75, -0.56), face=(0.85, -0.25, 0.45), footR=(-0.06, 0.10, -60, 50, 0, 30),
          look=(1.0, -3.0, 3.0)),
        k(43, w=(0.28,), crouch=(0.11,), pelvis=(0, 6, 0), trunk=(0, 6, 0), grip=(0.16, -0.12, 1.07),
          shaft=(0.35, 0.75, -0.56), face=(0.85, -0.25, 0.45), look=(1.0, -3.0, 3.0)),
    ])

LEAVE = dict(
    name='leave', sport='cricket', frames=40, events=dict(ball_passes=18), face='focus', prop='bat',
    notes='The leave: a ball outside off stump. The front foot strides to the line with the pads in line, the '
          'hands and bat go up high above the head and out of the way, the eyes watch the ball past off stump, '
          'then the bat comes down and back to the guard. No contact: events.ball_passes is the frame the ball '
          'passes the bat.',
    keys=[
        k(0, STANCE),
        k(2, STANCE, **TRIGGER),
        k(5, BACKLIFT_MID),
        k(10, BACKLIFT, footL=(-0.13, -0.26, -70, 0, 0.04, 0), w=(0.5,), crouch=(0.10,),
          look=(-0.25, -3.0, 0.6)),
        k(14, footL=(-0.15, -0.31, -68, 0, 0, 0), w=(0.36,), crouch=(0.12,), offset=(-0.01, -0.04),
          pelvis=(-86, 12, 0), trunk=(8, 14, 0), grip=(-0.06, 0.02, 1.10), shaft=(0.0, 0.40, 0.92),
          face=(-1.0, 0.0, 0.0), pole=(-0.5, 0.2, -0.3), look=(-0.35, -1.2, 0.5)),
        k(18, footL=(-0.15, -0.31, -68, 0, 0, 0), w=(0.36,), crouch=(0.12,), offset=(-0.01, -0.04),
          pelvis=(-86, 12, 0), trunk=(10, 16, 0), grip=(-0.05, 0.03, 1.12), shaft=(0.0, 0.40, 0.92),
          face=(-1.0, 0.0, 0.0), look=(-0.35, -0.10, 0.5)),
        k(22, grip=(-0.05, 0.04, 1.11), shaft=(0.0, 0.42, 0.91), face=(-1.0, 0.0, 0.0), trunk=(12, 15, 0),
          look=(-0.50, 0.50, 0.5)),
        k(28, footL=(-0.13, -0.24, -72, 0, 0.03, 0), w=(0.45,), crouch=(0.10,), offset=(0.0, -0.02),
          grip=(-0.10, 0.06, 0.92), shaft=(-0.20, 0.45, 0.87), face=(-0.95, -0.1, 0.25), look=(-0.1, -3.0, 0.7)),
        k(33, BACKLIFT, footL=(-0.11, -0.19, -76, 0, 0, 0), w=(0.48,), crouch=(0.09,), offset=(0.0, 0.0)),
        k(39, STANCE),
    ])

# ---------------------------------------------------------------------------
# locomotion (in place: the game moves the root at `speed`, Scout metres per second at 1.0x scale)
# ---------------------------------------------------------------------------
def _lerp(a, b, t):
    return a + (b - a) * t


def _foot_cycle(u, stride, us, lift, x, hd):
    """Ball of the foot over one gait cycle, u in [0, 1) from this foot's touchdown. The stance foot slides back
    under the body at the ground speed; the swing foot kicks up behind, comes through high and reaches forward."""
    if u < us:
        t = u / us
        y = _lerp(-stride / 2, stride / 2, t)
        return (x, y, hd, 40 * max(0.0, t - 0.6) / 0.4, 0.0, 25 * max(0.0, t - 0.6) / 0.4)
    t = (u - us) / (1 - us)
    pts = [(0.0, stride / 2, 0.0, 40, 25), (0.18, stride / 2 + 0.03, 0.55, 45, 25), (0.5, 0.0, 1.0, 20, 10),
           (0.85, -stride / 2 - 0.02, 0.35, 0, 0), (1.0, -stride / 2, 0.0, 0, 0)]
    for (t0, y0, a0, h0, o0), (t1, y1, a1, h1, o1) in zip(pts, pts[1:]):
        if t <= t1:
            k = (t - t0) / (t1 - t0)
            return (x, _lerp(y0, y1, k), hd, _lerp(h0, h1, k), lift * _lerp(a0, a1, k), _lerp(o0, o1, k))


def run_cycle(name, frames, stride, us, lift, crouch, bob, lean, carry=None, notes='', sport='both', step=1,
              backward=False):
    """A looping gait. us = stance share of the cycle per foot; the right foot lands at frame 0, the left at
    frames / 2. carry: None (two fists swinging opposite the legs), 'bat' (bat in the right paw), 'bat_out' (the bat
    carried out in front of the belly, the left arm outside the flank), 'racquet' (the
    tennis ready carry: racquet in front, head up, left paw on the throat) or 'racquet_drive' (the racquet arm bent
    and steady, the left arm driving). backward: stepping backwards while facing forward (the planted feet slide
    forward). The hips hold a steady fore-and-aft position against the root (the support point slides with the
    planted foot, so the hip offset cancels it each frame), with a small smooth sway; the weight share is smooth."""
    sgn = -1.0 if backward else 1.0
    rows = []
    for f in range(0, frames, step):
        u = f / frames
        uR, uL = u % 1.0, (u + 0.5) % 1.0
        fR = _foot_cycle(uR, stride, us, lift, -0.085, -6)
        fL = _foot_cycle(uL, stride, us, lift, 0.085, 6)
        if backward:   # mirror fore-and-aft: the swing foot reaches back, the planted foot slides forward; land on the ball
            fR = (fR[0], -fR[1], fR[2], max(fR[3], 15.0), fR[4], fR[5])
            fL = (fL[0], -fL[1], fL[2], max(fL[3], 15.0), fL[4], fL[5])
        w = 0.5 + 0.5 * math.cos(2 * math.pi * (u - us / 2))          # 1 in mid right stance, 0 in mid left stance
        rows.append((f, u, fR, fL, w))
    # hip offset: hold the hips at the cycle's mean support point (fore-and-aft) and a small sway toward the stance foot
    base = [(r[3][0] + (r[2][0] - r[3][0]) * r[4], r[3][1] + (r[2][1] - r[3][1]) * r[4]) for r in rows]
    my = sum(b[1] for b in base) / len(base)
    keys = []
    for (f, u, fR, fL, w), (bx, by) in zip(rows, base):
        uRm, uLm = u % 1.0, (u + 0.5) % 1.0
        dR = min(abs(uRm - us / 2), abs(uRm - us / 2 - 1))
        dL = min(abs(uLm - us / 2), abs(uLm - us / 2 - 1))
        near = min(dR, dL) / 0.25
        cr = crouch + bob * (1 - min(1.0, near * 2)) - bob * 0.6 * min(1.0, max(0.0, near * 2 - 1))
        sway = -0.02 * math.cos(2 * math.pi * (u - us / 2))               # toward the right foot in right stance
        ph = math.cos(2 * math.pi * u)           # +1 when the right foot lands (right leg forward, left arm forward)
        key = dict(footR=fR, footL=fL, w=(w,), crouch=(cr,), offset=(sway - bx, my - by - 0.03 * sgn),
                   pelvis=(-7 * ph, lean, 0), trunk=(14 * ph, lean * 0.5, 0), look=(0.0, -8.0, 0.95), tilt=(0,),
                   ears=(0, 28, 0, 28), two=(0.22, 0.0))
        armL = ph    # left arm forward when the right leg is forward
        key.update(free=(0.15, _lerp(0.06 - 0.002 * lean, -0.24, (armL + 1) / 2), _lerp(0.53, 0.72, (armL + 1) / 2)),
                   freeDir=(0.0, _lerp(0.25, -0.55, (armL + 1) / 2), _lerp(-0.95, 0.6, (armL + 1) / 2)),
                   freePole=(0.5, 0.8, -0.2))
        armR = -ph
        if carry == 'bat':
            key.update(grip=(-0.17, _lerp(-0.07, -0.11, (armR + 1) / 2), _lerp(0.59, 0.62, (armR + 1) / 2)),
                       shaft=(-0.20, -0.70, -0.68), face=(1.0, 0.0, 0.0),
                       pole=(-0.5, 0.7, -0.3))
        elif carry == 'bat_out':     # the bat carried out in front of the belly (clips-feel): angled forward and down
            key.update(grip=(-0.28, _lerp(-0.12, -0.20, (armR + 1) / 2), _lerp(0.56, 0.62, (armR + 1) / 2)),
                       shaft=(-0.25, -0.70, -0.67), face=(1.0, 0.0, 0.0), pole=(-0.5, 0.7, -0.3))
            fx, fy, fz = key['free']
            key['free'] = (0.24, fy, fz)   # the free arm swings outside the flank
        elif carry == 'racquet':     # the ready carry, held steady (only the body's bob moves it)
            key.update(grip=(-0.09, -0.24 if backward else -0.30, 0.60), shaft=(0.25, -0.45, 0.86), face=(0.95, 0.15, -0.2),
                       pole=(-0.6, 0.4, -0.6), two=(0.22, 1.0), freePole=(0.6, 0.4, -0.5), trunk=(4 * ph, lean * 0.5, 0))
        elif carry == 'racquet_drive':   # the racquet arm bent and steady, head up; the left arm drives
            key.update(grip=(-0.13, -0.24, 0.66), shaft=(0.25, -0.45, 0.86), face=(0.95, 0.15, -0.2),
                       pole=(-0.6, 0.4, -0.6))
        else:
            # the fist turns with the forearm: rest direction (paw hanging) rotated by the elbow bend
            key.update(grip=(-0.15, _lerp(0.06 - 0.002 * lean, -0.24, (armR + 1) / 2), _lerp(0.53, 0.72, (armR + 1) / 2)),
                       shaft=(0.0, _lerp(-1.0, 0.59, (armR + 1) / 2), _lerp(-0.05, 0.88, (armR + 1) / 2)), face=(1.0, 0.0, 0.0),
                       pole=(-0.5, 0.8, -0.2))
        keys.append(k(f, **key))
    prop = 'bat' if carry in ('bat', 'bat_out') else 'racquet' if carry and carry.startswith('racquet') else 'none'
    return dict(name=name, sport=sport, frames=frames, loop=True, face='focus', prop=prop,
                speed=round(stride / (us * frames / 30.0), 3), notes=notes, keys=keys)


RUN = run_cycle('run', 18, 0.22, 0.40, 0.08, 0.04, 0.025, 18, step=1,
                notes='Jog: an alternating run with a short flight, fists swinging opposite the legs, ears streaming back. '
                      'In place; the game moves the root at `speed` and scales the playback rate to match.')
SPRINT = run_cycle('sprint', 12, 0.30, 0.22, 0.095, 0.02, 0.05, 30, step=1,
                   notes='Sprint: a rabbit bound. Short ground contacts and a long flight per step, a forward lean, big '
                         'arm drive, ears flat back. In place at `speed`.')
RUN_BAT = run_cycle('run_bat', 12, 0.30, 0.22, 0.095, 0.02, 0.05, 30, carry='bat', sport='cricket', step=1,
                    notes='Running between the wickets: the sprint with the bat carried in the right paw, angled forward '
                          'and down, the left arm driving. In place at `speed`.')



def _run_pose(clip, f=0):
    """The control values of a run cycle at one frame (to start or end a clip in step with it)."""
    d = dict(clip['keys'][f])
    d.pop('f')
    return d


RUN_TURN = dict(
    name='run_turn', sport='cricket', frames=34, face='focus', prop='bat', root_yaw_deg=180,
    events=dict(ground=9, turn=13, pushoff=22),
    notes='Turn at the crease: two braking steps, a lunge on the left leg with the bat grounded over the line '
          '(events.ground), then a rabbit hop-turn: Scout springs off both feet and spins 180 degrees to his left '
          'in the air (the root yaw carries the turn, events.turn to events.pushoff), lands and drives off into '
          'the run back. The last frame matches run_bat frame 0 in the new direction.',
    keys=[
        k(0, _run_pose(RUN_BAT, 0)),
        k(4, footL=(0.08, -0.18, 6, 0, 0, 0), footR=(-0.08, 0.12, -6, 30, 0.04, 15), w=(0.25,), crouch=(0.10,),
          offset=(0.0, 0.0), pelvis=(0, 12, 0), trunk=(0, 8, 0), look=(0.0, -3.0, 0.3)),
        k(9, footL=(0.09, -0.22, 6, 0, 0, 0), footR=(-0.08, 0.16, -10, 45, 0, 25), w=(0.15,), crouch=(0.17,),
          offset=(0.0, -0.06), pelvis=(-10, 30, 0), trunk=(-8, 20, 0), look=(-0.1, -1.2, 0.0),
          grip=(-0.15, -0.32, 0.30), shaft=(-0.05, -0.75, -0.66), face=(1.0, 0.0, 0.0), pole=(-0.5, 0.5, -0.5),
          free=(0.14, -0.10, 0.50), freeDir=(0.2, -0.4, -0.9)),
        k(12, footL=(0.08, -0.08, 6, 0, 0, 0), footR=(-0.08, 0.06, -6, 10, 0, 5), w=(0.4,), crouch=(0.13,),
          offset=(0.0, -0.02), pelvis=(0, 14, 0), trunk=(0, 10, 0), look=(0.3, -2.0, 0.6),
          grip=(-0.17, -0.12, 0.56), shaft=(-0.10, -0.90, -0.42), face=(1.0, 0.0, 0.0), pole=(-0.5, 0.7, -0.3),
          root=(0, 0, 0)),
        k(14, footL=(0.08, -0.02, 6, 30, 0.02, 15), footR=(-0.08, 0.02, -6, 30, 0.02, 15), crouch=(0.02,),
          w=(0.5,), pelvis=(0, 8, 0), trunk=(0, 6, 0), root=(0, 0, 20)),
        k(17, footL=(0.08, 0.0, 6, 40, 0.08, 20), footR=(-0.08, 0.0, -6, 40, 0.08, 20), crouch=(-0.03,),
          root=(0, 0, 95), look=(1.5, 0.5, 0.8), ears=(0, 35, 0, 35)),
        k(20, footL=(0.08, 0.0, 6, 10, 0.0, 5), footR=(-0.08, 0.0, -6, 10, 0.0, 5), crouch=(0.10,), w=(0.5,),
          root=(0, 0, 175), look=(0.0, -4.0, 0.8)),
        k(22, footL=(0.08, -0.04, 6, 0, 0, 0), footR=(-0.08, 0.06, -6, 20, 0, 10), crouch=(0.11,), w=(0.3,),
          pelvis=(0, 22, 0), trunk=(0, 14, 0), root=(0, 0, 180), ears=(0, 28, 0, 28)),
        k(27, _run_pose(RUN_BAT, 6), root=(0, 0, 180)),
        k(33, _run_pose(RUN_BAT, 0), root=(0, 0, 180)),
    ])

RUN_DIVE = dict(
    name='run_dive', sport='cricket', frames=56, face='focus', prop='bat',
    events=dict(launch=7, bat_down=13, land=16, getUp=30, up=50),
    notes='Dive to make the ground: from the bat-carrying sprint, a last plant on the left foot, a flat launch '
          'with the bat stretched out ahead, the bat lands and slides first (events.bat_down), then the belly '
          '(events.land), a short slide, a push-up to the knees and back to standing with the bat. In place; the '
          'game moves the root along the run.',
    keys=[
        k(0, _run_pose(RUN_BAT, 0)),
        k(4, footL=(0.08, -0.16, 6, 0, 0, 0), footR=(-0.08, 0.14, -6, 40, 0.03, 20), w=(0.2,), crouch=(0.11,),
          offset=(0.0, -0.03), pelvis=(0, 34, 0), trunk=(0, 16, 0), look=(0.0, -2.0, 0.2), ears=(0, 30, 0, 30)),
        k(7, footL=(0.08, 0.10, 6, 50, 0.0, 30), footR=(-0.08, 0.26, -6, 30, 0.06, 20), w=(0.1,), crouch=(0.08,),
          offset=(0.0, -0.08), pelvis=(0, 52, 0), trunk=(0, 22, 0), look=(0.0, -1.5, 0.0),
          grip=(-0.14, -0.34, 0.52), shaft=(-0.10, -0.90, -0.42), face=(1.0, 0.0, 0.0), pole=(-0.5, 0.4, -0.5),
          free=(0.12, -0.30, 0.52), freeDir=(0.0, -0.9, -0.3), freePole=(0.5, 0.4, -0.5), ears=(0, 40, 0, 40)),
        k(11, footL=(0.08, 0.30, 6, 15, 0.12, 10), footR=(-0.08, 0.32, -6, 15, 0.13, 10), w=(0.5,), crouch=(0.18,),
          offset=(0.0, -0.28), pelvis=(0, 72, 0), trunk=(0, 14, 0), look=(0.0, -1.5, -0.2),
          grip=(-0.22, -0.46, 0.36), shaft=(-0.05, -0.85, -0.52), face=(0.5, 0.0, -0.85), free=(0.12, -0.44, 0.32),
          freeDir=(0.0, -0.95, -0.2)),
        k(13, footL=(0.08, 0.32, 6, 15, 0.10, 10), footR=(-0.08, 0.34, -6, 15, 0.10, 10), crouch=(0.22,),
          offset=(0.0, -0.33), pelvis=(0, 78, 0), trunk=(0, 12, 0),
          grip=(-0.32, -0.50, 0.20), shaft=(-0.05, -0.90, -0.42), face=(0.3, 0.0, -0.95), free=(0.14, -0.58, 0.22)),
        k(16, footL=(0.08, 0.32, 6, 15, 0.06, 10), footR=(-0.08, 0.34, -6, 15, 0.06, 10), crouch=(0.26,),
          offset=(0.0, -0.36), pelvis=(0, 84, 0), trunk=(0, 8, 0), look=(0.0, -2.0, -0.1),
          grip=(-0.42, -0.44, 0.05), shaft=(0.0, -1.0, 0.0), face=(0.0, 0.0, -1.0), free=(0.14, -0.58, 0.10),
          ears=(0, 10, 0, 10)),
        k(24, footL=(0.08, 0.32, 6, 15, 0.05, 10), footR=(-0.08, 0.34, -6, 15, 0.05, 10), crouch=(0.26,),
          offset=(0.0, -0.36), pelvis=(0, 84, 0), trunk=(0, 10, 0), look=(0.0, -3.0, 0.3),
          grip=(-0.42, -0.44, 0.05), shaft=(0.0, -1.0, 0.0), face=(0.0, 0.0, -1.0), free=(0.14, -0.58, 0.10),
          ears=(0, 4, 0, 4)),
        k(30, footL=(0.08, 0.30, 6, 25, 0.03, 15), footR=(-0.08, 0.32, -6, 25, 0.03, 15), crouch=(0.24,),
          offset=(0.0, -0.32), pelvis=(0, 70, 0), trunk=(0, 16, 0), look=(0.0, -3.0, 0.3),
          grip=(-0.36, -0.40, 0.05), shaft=(0.0, -1.0, 0.0), face=(0.0, 0.0, -1.0), free=(0.13, -0.30, 0.06),
          freeDir=(0.0, -0.3, -0.95), freePole=(0.5, 0.6, -0.4)),
        k(38, footL=(0.08, 0.22, 6, 30, 0.0, 20), footR=(-0.08, 0.26, -6, 35, 0.0, 20), crouch=(0.13,),
          offset=(0.0, -0.17), pelvis=(0, 45, 0), trunk=(0, 18, 0), look=(0.0, -4.0, 0.6),
          grip=(-0.15, -0.28, 0.22), shaft=(-0.10, -0.85, -0.52), free=(0.14, -0.22, 0.12)),
        k(44, footL=(0.08, 0.0, 6, 20, 0.0, 10), footR=(-0.08, 0.12, -6, 30, 0.0, 15), crouch=(0.09,), w=(0.5,),
          offset=(0.0, -0.06), pelvis=(0, 20, 0), trunk=(0, 10, 0), look=(0.0, -5.0, 0.8),
          grip=(-0.17, -0.16, 0.50), shaft=(-0.10, -0.97, -0.20), face=(1.0, 0.0, 0.0), free=(0.15, -0.08, 0.50),
          freeDir=(0.05, -0.35, -1.0), freePole=(0.4, 0.6, -0.5), ears=(0, 0, 0, 0)),
        k(50, footL=(0.09, -0.04, 8, 0, 0, 0), footR=(-0.09, 0.04, -8, 0, 0, 0), crouch=(0.05,), w=(0.5,),
          offset=(0.0, 0.0), pelvis=(0, 6, 0), trunk=(0, 4, 0), look=(0.0, -6.0, 1.0),
          grip=(-0.17, -0.12, 0.55), shaft=(-0.10, -0.97, -0.20), free=(0.16, -0.02, 0.54), ears=(0, -4, 0, -4)),
        k(55, footL=(0.09, -0.04, 8, 0, 0, 0), footR=(-0.09, 0.04, -8, 0, 0, 0), crouch=(0.04,), w=(0.5,),
          pelvis=(0, 5, 0), trunk=(0, 3, 0), grip=(-0.17, -0.12, 0.55), shaft=(-0.10, -0.97, -0.20)),
    ])

STRIDE = run_cycle('stride', 15, 0.30, 0.286, 0.08, 0.04, 0.03, 22, step=1,
                   notes='Stride: a purposeful run between the jog and the bound, a long stride with a short flight, the '
                         'arms driving, a forward lean. In place at `speed`; in phase with run and sprint (the right foot '
                         'lands at frame 1, the left foot halfway).')
WALK_BRISK = run_cycle('walk_brisk', 14, 0.24, 0.514, 0.06, 0.035, 0.012, 8, step=1,
                       notes='Brisk walk: a quick walk with a short double support, the arms swinging. In place at '
                             '`speed`; in phase with walk and run.')
WALK_BRISK['keys'] = [dict(kk, ears=(0, 8, 0, 8)) for kk in WALK_BRISK['keys']]

LOCOMOTION = [RUN, SPRINT, RUN_BAT, RUN_TURN, RUN_DIVE, STRIDE, WALK_BRISK]

BACKPEDAL = run_cycle('backpedal', 8, 0.20, 0.50, 0.05, 0.08, 0.01, 10, carry='racquet', sport='tennis', step=1,
                      backward=True,
                      notes='Backpedal: stepping backwards while facing the net, short quick steps on the balls of the feet, '
                            'a slight forward lean, the racquet held in front in the ready carry. In place; the game moves '
                            'the root backwards at `speed`.')
RUN_CARRY = run_cycle('run_carry', 18, 0.22, 0.40, 0.08, 0.04, 0.025, 18, carry='racquet', sport='tennis', step=1,
                      notes='Tennis jog with the racquet held steady in front in the ready carry (no wag). In place at `speed`.')
SPRINT_CARRY = run_cycle('sprint_carry', 12, 0.30, 0.22, 0.095, 0.02, 0.05, 30, carry='racquet_drive', sport='tennis',
                         step=1, notes='Tennis sprint: the left arm drives, the racquet arm stays bent with the head up, so the '
                                       'racquet does not wag. In place at `speed`.')
TENNIS_GAITS = [BACKPEDAL, RUN_CARRY, SPRINT_CARRY]

# ---------------------------------------------------------------------------
# bowling (right-arm over the wicket; Scout runs in toward -Y; side-on = pelvis yaw -90, left shoulder to the batter)
# Phase times follow the Sixes bowler timeline (seconds from release): the clip's `release` event is the sync point.
# ---------------------------------------------------------------------------
def cycle_keys(clip, f0, f1, **over):
    """Keys of a looping cycle laid over frames f0..f1-1 (to put a run-up inside a longer clip)."""
    n = clip['frames']
    out = []
    for f in range(f0, f1):
        d = dict(clip['keys'][(f - f0) % n])
        d.update(over)
        d['f'] = f
        out.append(d)
    return out


BALL_HELD = dict(grip=(-0.10, -0.20, 0.74), shaft=(0.0, 0.59, 0.88), face=(1.0, 0.0, 0.0), pole=(-0.5, 0.8, -0.2))
JOG14 = run_cycle('_jog14', 14, 0.22, 0.36, 0.08, 0.04, 0.025, 14)


def bowl_clip(name, kind):
    """A rabbit's delivery: a leap. Scout's arm reaches 1.13 m standing tall, below the sim's release height
    (2.0-2.3 m at 1.45x = 1.38-1.59 m here), so he springs off the back foot and releases at the top of the leap with
    the arm straight over the top, then lands on the front foot. Flight times follow the rise (t = sqrt(2h/g) at 1.45x)."""
    pace = kind == 'pace'
    rel = 39                                     # release frame index; t = 1.3333 s from the start of the run-up
    lift = 0.32 if pace else 0.24                # hip rise at release (Scout metres)
    g, c, to, ld = (21, 27, 30, 48) if pace else (25, 29, 31, 47)
    fol, settle = (62, 88) if pace else (58, 84)
    runup = cycle_keys(SPRINT if pace else JOG14, 0, g - 2, **BALL_HELD)
    side = -90 if pace else -60
    keys = runup + [
        # gather: a bound off the right foot, left knee up, both paws by the chin, the body starts to turn
        k(g, footL=(0.08, -0.22, 0, 10, 0.09, 5), footR=(-0.08, 0.10, -10, 40, 0.02, 20), w=(0.5,), crouch=(0.02,),
          offset=(0.0, -0.02), pelvis=(-25, 10, 0), trunk=(-10, 4, 0), look=(0.0, -10.0, 0.9), tilt=(0,),
          grip=(-0.06, -0.16, 0.80), shaft=(0.0, 0.59, 0.88), face=(1.0, 0.0, 0.0), pole=(-0.5, 0.6, -0.4),
          two=(0.22, 0.0), free=(0.08, -0.18, 0.80), freeDir=(-0.1, -0.3, 0.9), freePole=(0.5, 0.6, -0.4),
          ears=(0, 20, 0, 20)),
        k(g + 3, footL=(0.06, -0.20, -30, 5, 0.10, 0), footR=(-0.06, 0.06, -60, 30, 0.08, 15), crouch=(-0.04,),
          pelvis=(side * 0.7, 6, 0), trunk=(-15, 0, 0), grip=(-0.10, 0.02, 0.82), free=(0.0, -0.22, 0.98),
          freeDir=(0.0, -0.4, 0.9)),
        # back-foot load: the right foot lands side-on and the legs load for the spring; front arm high
        k(c, footR=(-0.04, 0.08, side, 0, 0, 0), footL=(0.02, -0.22, side + 20, 5, 0.05, 0), w=(0.85,),
          crouch=(0.12,), offset=(0.0, 0.03), pelvis=(side, 6, 6), trunk=(-15 if pace else -8, -10, 8),
          look=(0.0, -10.0, 0.9), grip=(-0.18, 0.26, 0.62), shaft=(0.0, -1.0, -0.2), face=(1.0, 0.0, 0.0),
          pole=(-0.3, 0.8, -0.3), free=(0.04, -0.34, 1.10), freeDir=(0.0, -0.5, 0.85), freePole=(0.6, 0.0, -0.6),
          ears=(0, 10, 0, 10)),
        # take-off: the back leg drives, the front knee comes up, the ball hand swings up behind
        k(to, footR=(-0.04, 0.08, side, 55, 0.0, 30), footL=(0.02, -0.18, side + 20, 15, 0.12, 5), w=(0.95,),
          crouch=(0.0,), offset=(0.0, 0.0), pelvis=(side + 10, 4, 4), trunk=(-12, -8, 6),
          grip=(-0.18, 0.24, 0.92), shaft=(0.0, 0.85, -0.5), face=(1.0, 0.0, 0.0), pole=(-0.4, 0.6, -0.2),
          free=(0.06, -0.30, 1.06), freeDir=(0.0, -0.6, 0.8)),
        # rising: the ball hand goes over the top behind the head
        k(rel - 4, footR=(-0.04, 0.12 if pace else 0.06, side + 10, 60, lift - 0.10, 30), footL=(0.02, -0.20, side + 30, 20,
          lift - 0.06, 10), w=(0.5,), crouch=(-(lift - 0.06),), offset=(0.0, -0.02), pelvis=(side + 30, 3, 2),
          trunk=(-5, -6, 4), grip=(-0.18, 0.14, 1.04 + lift - 0.06), shaft=(0.0, 0.85, 0.2), face=(1.0, 0.0, 0.0),
          pole=(-0.5, 0.5, 0.0), free=(0.10, -0.24, 0.90 + lift - 0.06), freeDir=(0.1, -0.7, 0.2)),
        # release at the top of the leap: the arm straight over the top, the chest turning to the batter
        k(rel, footR=(-0.04, 0.12 if pace else 0.06, side + 10, 60, lift - 0.08 if pace else lift - 0.05, 30), footL=(0.02, -0.24, side + 30, 20,
          lift - 0.04, 10), w=(0.5,), crouch=(-lift,), offset=(0.0, -0.04), pelvis=(-30 if pace else -20, 3, 0),
          trunk=(20 if pace else 15, 2, -4), grip=(-0.20, -0.10, 1.13 + lift),
          shaft=(0.0, 1.0, 0.25) if pace else (0.4, 0.8, 0.45), face=(1.0, 0.0, 0.0), pole=(-0.6, 0.4, 0.3),
          free=(0.22, 0.02, 0.58 + lift), freeDir=(0.2, 0.3, -0.9), freePole=(0.6, 0.6, -0.3), look=(0.0, -10.0, 0.7),
          ears=(0, -10, 0, -10)),
        # coming down: the arm comes over and down in front
        k(rel + 4, footR=(-0.04, 0.10 if pace else 0.05, side + 20, 55, lift - 0.12, 30), footL=(0.02, -0.28, -30, 10,
          lift - 0.10, 5), crouch=(-(lift - 0.08),), offset=(0.0, -0.06), pelvis=(-15, 8, 0), trunk=(15, 10, 0),
          grip=(-0.04, -0.30, 0.96 + lift * 0.5), shaft=(0.2, -0.6, 0.77), face=(1.0, 0.0, 0.0),
          pole=(-0.4, 0.7, -0.2), free=(0.24, 0.06, 0.60 + lift * 0.5), ears=(0, 20, 0, 20)),
        # landing on the front foot: absorb, the arm across the body
        k(ld, footL=(0.02, -0.30, -30, 0, 0, 0), footR=(-0.06, 0.10, -20, 50, 0.08, 25), w=(0.15,), crouch=(0.14,),
          offset=(0.0, -0.10), pelvis=(-5, 22 if pace else 15, 0), trunk=(15, 20 if pace else 12, 0),
          grip=(0.14, -0.30, 0.54), shaft=(0.4, -0.8, -0.4), face=(1.0, 0.0, 0.0), pole=(-0.3, 0.8, -0.3),
          free=(0.24, 0.10, 0.60), freeDir=(0.1, 0.5, -0.8), look=(-1.0, -8.0, 0.4), ears=(0, 30, 0, 30)),
        # follow-through: the right leg swings through
        k(ld + 6, footL=(0.02, -0.30, -30, 15, 0, 8), footR=(-0.06, -0.20, -10, 20, 0.10, 10), w=(0.15,),
          crouch=(0.12,), offset=(0.0, -0.12), pelvis=(0, 20 if pace else 14, 0), trunk=(12, 18 if pace else 10, 0)),
    ]
    # run-on, veering off the pitch (the game moves the root), then settle to a stand
    runon = cycle_keys(JOG14, ld + 11, fol, **dict(BALL_HELD, grip=(-0.15, -0.10, 0.62)))
    keys += runon
    keys += [
        k(settle - 12, footL=(0.09, -0.04, 8, 0, 0, 0), footR=(-0.09, 0.04, -8, 0, 0, 0), w=(0.5,), crouch=(0.05,),
          offset=(0.0, 0.0), pelvis=(0, 6, 0), trunk=(0, 4, 0), look=(0.0, -10.0, 1.0), grip=(-0.22, -0.16, 0.56),
          shaft=(0.0, -1.0, -0.35), face=(1.0, 0.0, 0.0), pole=(-0.4, 0.6, -0.5), free=(0.24, -0.10, 0.56),
          freeDir=(0.05, -0.35, -1.0), freePole=(0.4, 0.6, -0.5), ears=(0, 0, 0, 0)),
        k(settle, footL=(0.09, -0.04, 8, 0, 0, 0), footR=(-0.09, 0.04, -8, 0, 0, 0), w=(0.5,), crouch=(0.04,),
          pelvis=(0, 5, 0), trunk=(0, 3, 0), grip=(-0.22, -0.16, 0.55), free=(0.24, -0.10, 0.55)),
    ]
    ev = dict(gather=g, coil=c, takeoff=to, release=rel, plant=ld, follow=fol, settle=settle)
    return dict(name=name, sport='cricket', frames=settle + 1, face='focus', prop='none', events=ev,
                notes=('Pace delivery as a rabbit leap: a fast run-up, a bounding gather, a side-on load on the back '
                       'foot, a spring (events.takeoff), release at the top of the leap with the arm straight over '
                       'the top and the chest turning to the batter, landing on the front foot (events.plant), a '
                       'follow-through across the body and a run-on off the pitch. ' if pace else
                       'Spin delivery as a smaller leap: a skipping run-up, a hop, a more front-on load, a spring, '
                       'release at the top with the wrist turned, land on the front foot, a short pivot. ') +
                      'In place (the game moves the root). events.release is the sync point.',
                keys=sorted(keys, key=lambda d: d['f']))


BOWL_PACE = bowl_clip('bowl_pace', 'pace')
BOWL_SPIN = bowl_clip('bowl_spin', 'spin')
BOWLING = [BOWL_PACE, BOWL_SPIN]

# ---------------------------------------------------------------------------
# fielding cast for Sixes (fielders, keeper, umpires, non-striker). Empty paws (prop none); event times follow
# the Sixes FIELD_ANIM.md timelines (event time = (frame index + 1) / 30 s).
# ---------------------------------------------------------------------------
def rp(x, y, z, fy, fz):
    """Right paw at (x, y, z) with the forearm pointing along (0, fy, fz): the paw turns with the forearm, as at rest."""
    th = math.atan2(fy, -fz)
    return dict(grip=(x, y, z), shaft=(0.0, -math.cos(th) + 0.35 * math.sin(th), -math.sin(th) - 0.35 * math.cos(th)),
                face=(1.0, 0.0, 0.0))


def lp(x, y, z, d):
    return dict(free=(x, y, z), freeDir=d)


def F(f, base=None, **kw):
    d = dict(base or {})
    d.update(kw)
    d['f'] = f
    return d


STANDF = dict(footL=(0.09, -0.04, 8, 0, 0, 0), footR=(-0.09, 0.04, -8, 0, 0, 0), w=(0.5,), crouch=(0.04,),
              offset=(0.0, 0.0), pelvis=(0, 5, 0), trunk=(0, 3, 0), look=(0.0, -10.0, 1.0), tilt=(0,),
              two=(0.22, 0.0), pole=(-0.4, 0.6, -0.5), freePole=(0.4, 0.6, -0.5), ears=(0, 0, 0, 0),
              **rp(-0.22, -0.14, 0.55, 0.3, -0.95), **lp(0.24, -0.10, 0.55, (0.05, -0.35, -1.0)))
FREADY = dict(STANDF, footL=(0.15, -0.06, 15, 10, 0, 0), footR=(-0.15, -0.06, -15, 10, 0, 0), crouch=(0.12,),
              pelvis=(0, 26, 0), trunk=(0, 14, 0), look=(0.0, -10.0, 0.5), ears=(0, -6, 0, -6),
              **rp(-0.10, -0.30, 0.42, -0.5, -0.85), **lp(0.10, -0.30, 0.42, (0.0, -0.5, -0.85)))
CUP = dict(**rp(-0.05, -0.30, 0.70, -1.0, 0.15), **lp(0.05, -0.30, 0.70, (0.0, -1.0, 0.15)))       # paws present at the ball
HUG = dict(**rp(-0.07, -0.16, 0.66, -0.3, 0.9), **lp(0.07, -0.16, 0.66, (0.0, -0.3, 0.9)))        # ball pulled into the chest

FIELD_READY = dict(name='field_ready', sport='cricket', frames=24, loop=True, face='focus', prop='none',
    notes='Fielder ready crouch as the bowler delivers: feet apart, weight on the balls of the feet, paws low in front.',
    keys=[F(0, FREADY), F(6, crouch=(0.135,), w=(0.54,)), F(12, crouch=(0.12,), w=(0.5,)), F(18, crouch=(0.135,), w=(0.46,))])

WALK = run_cycle('walk', 24, 0.22, 0.62, 0.05, 0.03, 0.01, 4,
                 notes='Walk: double support, small arm swing. In place at `speed`; walking in during the run-up, '
                       'walking back.')
WALK['keys'] = [dict(kk, ears=(0, 4, 0, 4)) for kk in WALK['keys']]

PICKUP_THROW = dict(name='pickup_throw', sport='cricket', frames=49, face='focus', prop='none',
    events=dict(reach=3, gather=7, hop=11, plant=16, cock=20, release=24, done=37),
    notes='Pick up and crow-hop throw (Sixes THROW_T): reach down to the ball, gather it to the chest, a crow-hop '
          'that turns side-on, plant, cock the arm back high, release with the hips leading, follow through '
          'across the body. Throws toward -Y. events.release is the hand-target event.',
    keys=[
        F(0, FREADY, footL=(0.10, -0.16, 10, 0, 0, 0), footR=(-0.12, 0.10, -20, 20, 0, 10), w=(0.4,), crouch=(0.17,),
          offset=(0.0, -0.06), pelvis=(-10, 48, 0), trunk=(0, 20, 0), look=(-0.08, -0.40, 0.0),
          **rp(-0.10, -0.38, 0.12, -0.2, -0.98), **lp(0.04, -0.38, 0.12, (0.0, -0.3, -0.95))),
        F(4, crouch=(0.14,), pelvis=(-10, 30, 0), trunk=(0, 14, 0), look=(0.0, -6.0, 0.6),
          **rp(-0.06, -0.24, 0.62, -0.6, 0.8), **lp(0.06, -0.24, 0.62, (0.0, -0.6, 0.8))),
        F(8, footL=(0.06, -0.10, -40, 20, 0.06, 10), footR=(-0.06, 0.08, -70, 20, 0.08, 10), w=(0.5,), crouch=(0.02,),
          offset=(0.0, 0.0), pelvis=(-70, 8, 0), trunk=(-10, 4, 0), look=(0.0, -10.0, 1.0), ears=(0, 15, 0, 15),
          **rp(-0.14, 0.04, 0.86, 0.2, 0.98), **lp(0.08, -0.22, 0.80, (0.0, -0.8, 0.5))),
        F(13, footR=(-0.04, 0.10, -85, 0, 0, 0), footL=(0.02, -0.26, -55, 0, 0, 0), w=(0.75,), crouch=(0.10,),
          offset=(0.0, 0.02), pelvis=(-85, 6, 4), trunk=(-12, -4, 6), **rp(-0.18, 0.22, 0.92, 0.5, 0.85),
          **lp(0.04, -0.34, 0.92, (0.0, -0.9, 0.3))),
        F(17, w=(0.6,), crouch=(0.11,), pelvis=(-75, 6, 4), trunk=(-14, -6, 8), **rp(-0.20, 0.26, 1.00, -0.2, 0.98),
          **lp(0.08, -0.30, 0.80, (0.1, -0.8, -0.3))),
        F(21, footR=(-0.04, 0.10, -60, 35, 0, 20), w=(0.25,), crouch=(0.06,), offset=(0.0, -0.06),
          pelvis=(-30, 10, 0), trunk=(20, 10, -4), **rp(-0.18, -0.16, 1.04, -0.5, 0.85),
          **lp(0.20, 0.0, 0.58, (0.2, 0.3, -0.9))),
        F(27, footR=(-0.08, -0.12, -20, 20, 0.06, 10), w=(0.15,), crouch=(0.10,), offset=(0.0, -0.10),
          pelvis=(-5, 18, 0), trunk=(12, 18, 0), look=(0.0, -8.0, 0.5), **rp(0.12, -0.28, 0.54, 0.6, -0.8),
          **lp(0.24, 0.06, 0.58, (0.1, 0.4, -0.9)), ears=(0, 20, 0, 20)),
        F(34, STANDF, footL=(0.02, -0.26, -40, 0, 0, 0), footR=(-0.10, -0.10, -10, 0, 0, 0), w=(0.4,), crouch=(0.06,)),
        F(45, STANDF),
    ])

PICKUP_THROW['keys'] = [F(0, PICKUP_THROW['keys'][0])] + [dict(kk, f=kk['f'] + 3) for kk in PICKUP_THROW['keys']]   # +0.1 s lead-in, as the Sixes pose code (0.1 + THROW_T)

def catch_clip(name, notes, keys, frames, events):
    return dict(name=name, sport='cricket', frames=frames, face='focus', prop='none', events=events, notes=notes,
                keys=sorted(keys, key=lambda d: d['f']))


CATCH = catch_clip('catch', 'Standing catch: from ready, the paws present together at the ball (events.take), give '
                   'with the ball and pull it into the chest, then stand holding it. Hand target: both paws at take.',
    [F(0, FREADY), F(7, FREADY, crouch=(0.08,), pelvis=(0, 14, 0), trunk=(0, 8, 0), look=(0.0, -2.0, 0.7), **CUP),
     F(8, crouch=(0.08,), **CUP), F(13, crouch=(0.10,), pelvis=(0, 10, 0), trunk=(0, 12, 0), look=(0.0, -2.0, 0.4),
     **HUG), F(22, STANDF, **HUG), F(33, STANDF, **HUG)], 34, dict(take=8, hug=13))

RUN_CATCH = catch_clip('run_catch', 'Running catch: sprinting with the paws coming up to present, the take at full pace '
                       '(events.take), then the momentum carries over 0.6 s of slowing steps, hugging the ball.',
    cycle_keys(SPRINT, 0, 5) + [
     F(8, footR=(-0.085, -0.10, -6, 0, 0, 0), footL=(0.085, 0.10, 6, 40, 0.06, 20), w=(0.8,), crouch=(0.06,),
       offset=(0.0, -0.03), pelvis=(0, 22, 0), trunk=(0, 10, 0), look=(0.0, -2.0, 0.8), two=(0.22, 0.0),
       pole=(-0.4, 0.6, -0.5), freePole=(0.4, 0.6, -0.5), ears=(0, 28, 0, 28), **CUP),
     F(14, footL=(0.085, -0.12, 6, 0, 0, 0), footR=(-0.085, 0.10, -6, 30, 0.04, 15), w=(0.2,), crouch=(0.08,),
       pelvis=(0, 14, 0), trunk=(0, 10, 0), **HUG),
     F(20, footR=(-0.085, -0.10, -6, 0, 0, 0), footL=(0.085, 0.06, 6, 15, 0.0, 8), w=(0.7,), crouch=(0.07,),
       pelvis=(0, 8, 0), trunk=(0, 6, 0), ears=(0, 10, 0, 10)),
     F(27, STANDF, **HUG), F(35, STANDF, **HUG)], 36, dict(take=8, hug=14))

HIGH_CATCH = catch_clip('high_catch', 'High catch: a dip, a spring up with both paws high (lift 0.26 m), the take at '
                        'the top (events.take), land, secure the ball to the chest.',
    [F(0, FREADY), F(4, FREADY, crouch=(0.14,), pelvis=(0, 22, 0), look=(0.0, -2.0, 2.0)),
     F(10, footL=(0.12, -0.06, 15, 30, 0.12, 15), footR=(-0.12, -0.06, -15, 30, 0.12, 15), crouch=(-0.12,),
       pelvis=(0, 0, 0), trunk=(0, -6, 0), look=(0.0, -1.0, 2.5), ears=(0, 20, 0, 20),
       **rp(-0.08, -0.12, 1.08, -0.2, 1.0), **lp(0.08, -0.12, 1.08, (0.0, -0.2, 1.0))),
     F(18, FREADY, crouch=(0.14,), pelvis=(0, 12, 0), trunk=(0, 8, 0), look=(0.0, -4.0, 0.8), **HUG),
     F(28, STANDF, **HUG), F(33, STANDF, **HUG)], 34, dict(take=10, land=18, celebrate=28))

BOUNDARY_CATCH = catch_clip('boundary_catch', 'Boundary catch: the take near the rope (events.take), the momentum '
                            'carries a step back, Scout teeters on his toes with the arms out, then steadies and holds '
                            'the ball up.',
    [F(0, FREADY, crouch=(0.08,), pelvis=(0, 12, 0)), F(8, FREADY, crouch=(0.06,), pelvis=(0, 8, 0), trunk=(0, 4, 0),
       look=(0.0, -2.0, 1.2), **dict(CUP, grip=(-0.05, -0.26, 0.86), free=(0.05, -0.26, 0.86))),
     F(13, footL=(0.10, 0.08, 10, 0, 0, 0), footR=(-0.10, 0.16, -10, 20, 0, 10), w=(0.6,), crouch=(0.06,),
       offset=(0.0, 0.04), pelvis=(0, -6, 0), trunk=(0, -8, 0), look=(0.0, -3.0, 0.9), **HUG),
     F(18, footL=(0.10, 0.10, 10, 45, 0, 25), footR=(-0.10, 0.16, -10, 45, 0, 25), w=(0.5,), crouch=(0.02,),
       offset=(0.0, 0.03), pelvis=(0, -8, 4), trunk=(0, -10, -6), ears=(0, 25, 0, 25),
       **rp(-0.42, -0.02, 0.86, -0.1, 0.4), **lp(0.42, -0.02, 0.86, (0.9, 0.0, 0.2))),
     F(26, pelvis=(0, -4, -4), trunk=(0, -6, 8), offset=(0.0, 0.02), **rp(-0.42, -0.04, 0.80, -0.1, 0.4),
       **lp(0.42, -0.04, 0.92, (0.9, 0.0, 0.3))),
     F(34, pelvis=(0, -6, 4), trunk=(0, -4, -6), offset=(0.0, 0.03)),
     F(42, STANDF, footL=(0.10, 0.06, 10, 0, 0, 0), footR=(-0.10, 0.12, -10, 0, 0, 0), ears=(0, 0, 0, 0), **HUG),
     F(50, STANDF, **rp(-0.10, -0.12, 1.06, -0.3, 0.95), **lp(0.16, -0.10, 0.60, (0.05, -0.35, -1.0))),
     F(55, STANDF, **rp(-0.10, -0.12, 1.06, -0.3, 0.95), **lp(0.16, -0.10, 0.60, (0.05, -0.35, -1.0)))],
    56, dict(take=8, teeter=18, steady=42, celebrate=50))


def dive_clip(name, side, hug):
    """Side dive (side +1 = toward Scout's left, +X; -1 = toward his right) with contact at 0.40 s."""
    sx = side
    if sx < 0:
        reach = dict(**rp(-0.62, -0.22, 0.30, -0.3, 0.3), **lp(-0.42, -0.30, 0.30, (-0.8, -0.5, 0.2)))
    else:
        reach = dict(**rp(0.42, -0.30, 0.30, -0.5, 0.5), **lp(0.62, -0.22, 0.30, (0.9, -0.3, 0.2)))
    hugd = dict(**rp(sx * 0.50 - 0.04, -0.16, 0.24, -0.3, 0.3), **lp(sx * 0.50 + 0.04, -0.16, 0.24, (-sx * 0.3, -0.3, 0.3)))
    keys = [
        F(0, FREADY),
        F(3, FREADY, footL=(0.15 + 0.05 * sx, -0.06, 15, 10, 0, 0), footR=(-0.15 + 0.05 * sx, -0.06, -15, 10, 0, 0),
          w=(0.5 - 0.35 * sx,), crouch=(0.17,), offset=(sx * 0.06, 0.0), pelvis=(0, 26, -sx * 10),
          look=(sx * 1.5, -6.0, 0.4)),
        F(8, footL=(0.10 + 0.08 * sx, 0.02, 15, 30, 0.08 if sx < 0 else 0.0, 15),
          footR=(-0.10 + 0.08 * sx, 0.02, -15, 30, 0.08 if sx > 0 else 0.0, 15), w=(0.5 - 0.4 * sx,), crouch=(0.12,),
          offset=(sx * 0.18, 0.0), pelvis=(0, 15, -sx * 45), trunk=(0, 8, -sx * 10), look=(sx * 2.0, -5.0, 0.3),
          ears=(0, 25, 0, 25), **reach),
        F(11, footL=(0.05, 0.04, 15, 20, 0.10, 10), footR=(-0.05, 0.04, -15, 20, 0.10, 10), w=(0.5,), crouch=(0.20,),
          offset=(sx * 0.28, 0.0), pelvis=(0, 10, -sx * 72), trunk=(0, 6, -sx * 12), look=(sx * 2.0, -4.0, 0.2),
          **reach),
        F(16, footL=(0.05, 0.04, 15, 10, 0.03, 5), footR=(-0.05, 0.04, -15, 10, 0.03, 5), crouch=(0.27,),
          offset=(sx * 0.30, 0.0), pelvis=(0, 8, -sx * 82), trunk=(0, 6, -sx * 10), ears=(0, 5, 0, 5),
          **(hugd if hug else reach)),
        F(28, footL=(0.06, 0.04, 15, 10, 0.0, 5), footR=(-0.06, 0.04, -15, 10, 0.0, 5), crouch=(0.26,),
          offset=(sx * 0.29, 0.0), pelvis=(0, 10, -sx * 78), trunk=(0, 8, -sx * 8), look=(sx * 1.0, -5.0, 0.4),
          **(hugd if hug else reach)),
        F(36, footL=(0.10, 0.06, 15, 30, 0.0, 15), footR=(-0.10, 0.10, -15, 30, 0.0, 15), w=(0.5,), crouch=(0.18,),
          offset=(sx * 0.14, -0.02), pelvis=(0, 30, -sx * 30), trunk=(0, 14, -sx * 6), look=(0.0, -6.0, 0.6),
          **(HUG if hug else dict(**rp(-0.12, -0.24, 0.20, -0.2, -0.98), **lp(0.12, -0.24, 0.20, (0.0, -0.2, -0.98))))),
        F(44, FREADY, crouch=(0.10,), pelvis=(0, 16, 0), trunk=(0, 8, 0), **(HUG if hug else {})),
        F(55, STANDF, **(HUG if hug else {})),
    ]
    return dict(name=name, sport='cricket', frames=56, face='focus', prop='none',
                events=dict(contact=11, land=16, getUp=28, recover=40), notes=(
                    'Diving %s to Scout\'s %s: load onto the near foot, launch sideways and stretch out with the paws at '
                    'the ball (events.contact at 0.40 s), land on the side and slide, %s, push up to the knees '
                    '(events.getUp) and recover to stand. Hand target: the near paw (or both) at contact.' % (
                        'catch' if hug else 'stop', 'left' if sx > 0 else 'right',
                        'hug the ball to the chest' if hug else 'the paws stay at the ball')),
                keys=keys)


DIVE_L, DIVE_R = dive_clip('dive_L', 1, False), dive_clip('dive_R', -1, False)
DIVE_CATCH_L, DIVE_CATCH_R = dive_clip('dive_catch_L', 1, True), dive_clip('dive_catch_R', -1, True)


def dive_drop_clip(name, side):
    """The dive with the ball bursting out of the paws at contact (Sixes diveDrop): the paws fly open (nearMiss),
    land spread, a slap at the turf, get up, then both paws on the head (groan)."""
    sx = side
    base = {kk['f']: kk for kk in dive_clip(name, side, False)['keys']}
    head = dict(**rp(-0.16, 0.0, 1.06, 0.4, 0.9), **lp(0.16, 0.0, 1.06, (0.0, 0.4, 0.9)))
    keys = [dict(base[f]) for f in (0, 3, 8, 11)] + [
        F(13, ears=(0, 30, 0, 30), **rp(sx * 0.56, -0.40, 0.44, -0.6, 0.6), **lp(sx * 0.56, 0.04, 0.44, (sx * 0.6, 0.4, 0.6))),
        F(16, base[16], **rp(sx * 0.56, -0.36, 0.30, -0.6, 0.3), **lp(sx * 0.56, 0.0, 0.30, (sx * 0.6, 0.4, 0.3))),
        F(20, **rp(sx * 0.52, -0.28, 0.30, -0.3, 0.6)),
        F(23, **rp(sx * 0.52, -0.26, 0.06, -0.2, -0.98)),
        dict(base[28]), dict(base[36]), dict(base[44]),
        F(50, STANDF, ears=(0, 25, 0, 25)),
        F(56, STANDF, crouch=(0.06,), pelvis=(0, 10, 0), trunk=(0, 18, 0), look=(0.0, -2.0, -0.3), ears=(0, 35, 0, 35),
          **head),
        F(66, crouch=(0.08,), trunk=(0, 24, 0)),
        F(71, crouch=(0.08,), trunk=(0, 24, 0)),
    ]
    return dict(name=name, sport='cricket', frames=72, face='focus', prop='none',
                events=dict(contact=11, nearMiss=13, land=16, getUp=28, recover=40, groan=56),
                notes='Dropped dive catch (Sixes diveDrop) to Scout\'s %s: the dive timeline without the hug. The paws '
                      'reach the ball (events.contact, 0.40 s), it bursts out and the paws fly open (events.nearMiss), '
                      'land spread, a slap at the turf, get up (events.getUp), then both paws on the head '
                      '(events.groan). Hand target: both paws at contact.' % ('left' if sx > 0 else 'right'),
                keys=keys)


DIVE_DROP_L, DIVE_DROP_R = dive_drop_clip('dive_drop_L', 1), dive_drop_clip('dive_drop_R', -1)

SLIDE = dict(name='slide', sport='cricket', frames=56, face='focus', prop='none',
    events=dict(slide=5, sweep=13, getUp=28, recover=43),
    notes='Feet-first slide to stop a ball near the rope: sprint in, drop onto the left hip with the legs out in '
          'front, the right paw sweeps the ball back (events.sweep, 0.48 s lead), push up, recover to stand.',
    keys=cycle_keys(SPRINT, 0, 4) + [
        F(5, footL=(0.08, -0.30, 0, 0, 0.05, 0), footR=(-0.10, -0.20, -10, 0, 0.0, 0), w=(0.5,), crouch=(0.14,),
          offset=(0.0, 0.16), pelvis=(0, -20, 15), trunk=(0, 10, 0), look=(-0.3, -3.0, 0.2), two=(0.22, 0.0),
          pole=(-0.4, 0.6, -0.5), freePole=(0.4, 0.6, -0.5), ears=(0, 30, 0, 30),
          **rp(-0.20, -0.20, 0.40, -0.3, -0.9), **lp(0.26, 0.10, 0.30, (0.2, 0.3, -0.9))),
        F(10, footL=(0.08, -0.32, 0, 0, 0.0, 0), footR=(-0.10, -0.26, -10, 0, 0.0, 0), crouch=(0.26,),
          offset=(0.0, 0.22), pelvis=(0, -30, 25), trunk=(0, 22, 0), look=(-0.4, -1.0, 0.0),
          **rp(-0.36, -0.30, 0.10, -0.4, -0.9), **lp(0.26, 0.14, 0.12, (0.3, 0.3, -0.9))),
        F(13, **rp(-0.30, -0.14, 0.10, 0.2, -0.95)),
        F(20, crouch=(0.26,), offset=(0.0, 0.21), pelvis=(0, -24, 20), trunk=(0, 18, 0), **rp(-0.18, 0.0, 0.40, 0.3, 0.9)),
        F(28, footL=(0.10, -0.10, 10, 30, 0.0, 15), footR=(-0.10, -0.14, -10, 0, 0.0, 0), crouch=(0.14,),
          offset=(0.0, 0.06), pelvis=(0, 20, 10), trunk=(0, 14, 0), look=(0.0, -6.0, 0.6),
          **rp(-0.16, -0.10, 0.50, -0.2, 0.9), **lp(0.20, -0.10, 0.12, (0.0, -0.2, -0.98))),
        F(43, FREADY, crouch=(0.10,), pelvis=(0, 14, 0), **rp(-0.14, -0.14, 0.70, -0.2, 0.95)),
        F(55, STANDF, **rp(-0.16, -0.14, 0.66, -0.2, 0.95)),
    ])

FUMBLE = catch_clip('fumble', 'Fumble: the paws go down for a ground ball, it bounces off them (events.contact), the '
                    'paws snap open, Scout bends to chase it and gathers it at the second go (events.gather).',
    [F(0, FREADY), F(7, FREADY, crouch=(0.16,), pelvis=(0, 40, 0), trunk=(0, 18, 0), look=(0.0, -0.6, 0.0),
       **rp(-0.06, -0.30, 0.14, -0.2, -0.98), **lp(0.06, -0.30, 0.14, (0.0, -0.2, -0.98))),
     F(11, crouch=(0.15,), pelvis=(0, 30, 0), look=(0.2, -1.0, 0.3), ears=(0, -10, 0, -10),
       **rp(-0.24, -0.26, 0.40, -0.6, 0.6), **lp(0.24, -0.26, 0.40, (0.5, -0.6, 0.5))),
     F(19, footL=(0.18, -0.20, 20, 10, 0, 0), footR=(-0.06, 0.04, -10, 20, 0, 10), w=(0.3,), crouch=(0.17,),
       offset=(0.06, -0.08), pelvis=(10, 45, 0), trunk=(0, 18, 0), look=(0.3, -0.7, 0.0),
       **rp(0.10, -0.36, 0.10, -0.2, -0.98), **lp(0.22, -0.36, 0.10, (0.0, -0.2, -0.98))),
     F(26, crouch=(0.18,), **rp(0.12, -0.34, 0.12, -0.2, -0.98), **lp(0.22, -0.34, 0.12, (0.0, -0.2, -0.98))),
     F(33, STANDF, **HUG)], 34, dict(contact=8, gather=26))

DROP = catch_clip('drop', 'Dropped catch: the paws present (events.take), the ball bursts out and the paws snap '
                  'open, a juggling grab that misses, then both paws go to the head in a groan (events.groan).',
    [F(0, FREADY), F(7, FREADY, crouch=(0.08,), pelvis=(0, 14, 0), trunk=(0, 8, 0), look=(0.0, -2.0, 0.7), **CUP),
     F(9, crouch=(0.08,), ears=(0, -15, 0, -15), **rp(-0.20, -0.34, 0.76, -0.8, 0.5), **lp(0.20, -0.34, 0.76, (0.4, -0.8, 0.4))),
     F(14, crouch=(0.12,), pelvis=(0, 22, 0), look=(0.1, -1.0, 0.3), **rp(-0.10, -0.40, 0.46, -0.9, -0.3),
       **lp(0.14, -0.38, 0.52, (0.0, -0.9, -0.2))),
     F(20, crouch=(0.15,), pelvis=(0, 30, 0), look=(0.1, -0.8, 0.0), **rp(-0.04, -0.40, 0.28, -0.5, -0.8),
       **lp(0.10, -0.40, 0.30, (0.0, -0.5, -0.8))),
     F(26, STANDF, crouch=(0.06,), pelvis=(0, 10, 0), trunk=(0, 14, 0), look=(0.0, -3.0, 0.0), ears=(0, 30, 0, 30),
       **rp(-0.16, 0.0, 1.06, 0.4, 0.9), **lp(0.16, 0.0, 1.06, (0.0, 0.4, 0.9))),
     F(40, crouch=(0.08,), trunk=(0, 22, 0), look=(0.0, -2.0, -0.3)), F(53, STANDF, ears=(0, 25, 0, 25))],
    54, dict(take=8, groan=26))

GROAN = catch_clip('groan', 'Groan: both paws on the head, the trunk folds, ears flat, then a slow straighten.',
    [F(0, STANDF), F(8, STANDF, crouch=(0.06,), pelvis=(0, 10, 0), trunk=(0, 18, 0), look=(0.0, -2.0, -0.3),
       ears=(0, 35, 0, 35), **rp(-0.16, 0.0, 1.06, 0.4, 0.9), **lp(0.16, 0.0, 1.06, (0.0, 0.4, 0.9))),
     F(24, crouch=(0.08,), trunk=(0, 26, 0)), F(35, STANDF, ears=(0, 20, 0, 20))], 36, dict(groan=8))

DEJECTED = catch_clip('dejected', 'Dejected: ears droop, shoulders drop, head down, the paws hang. Held.',
    [F(0, STANDF), F(12, STANDF, crouch=(0.06,), pelvis=(0, 8, 0), trunk=(0, 16, 0), look=(0.0, -2.0, -0.5),
       ears=(0, 40, 0, 40), **rp(-0.20, -0.06, 0.48, 0.1, -0.99), **lp(0.20, -0.06, 0.48, (0.0, 0.1, -0.99))),
     F(39, crouch=(0.065,), trunk=(0, 18, 0), ears=(0, 42, 0, 42))], 40, dict(down=12))

CELEBRATE = catch_clip('celebrate', 'Celebrate: a hop with both paws up, an ear flick at the top, land and pump.',
    [F(0, STANDF), F(5, STANDF, crouch=(0.12,), pelvis=(0, 12, 0), **HUG),
     F(10, footL=(0.09, -0.04, 8, 30, 0.16, 15), footR=(-0.09, 0.04, -8, 30, 0.16, 15), crouch=(-0.05,),
       pelvis=(0, 0, 0), trunk=(0, -6, 0), look=(0.0, -8.0, 1.6), ears=(0, -20, 0, -20),
       **rp(-0.18, -0.06, 1.10, -0.1, 1.0), **lp(0.18, -0.06, 1.10, (0.0, -0.1, 1.0))),
     F(15, STANDF, crouch=(0.10,), ears=(0, 15, 0, 15), **rp(-0.18, -0.10, 0.96, -0.2, 0.98),
       **lp(0.18, -0.10, 0.96, (0.0, -0.2, 0.98))),
     F(22, crouch=(0.05,), ears=(0, -8, 0, -8), **rp(-0.20, -0.14, 0.84, -0.6, 0.8), **lp(0.18, -0.10, 1.04, (0.0, -0.2, 0.98))),
     F(29, **rp(-0.18, -0.10, 1.04, -0.2, 0.98), **lp(0.20, -0.14, 0.84, (0.0, -0.6, 0.8))),
     F(35, STANDF)], 36, dict(top=10))

KEEP_BACK = dict(STANDF, footL=(0.20, -0.02, 30, 15, 0, 5), footR=(-0.20, -0.02, -30, 15, 0, 5), crouch=(0.15,),
                 offset=(0.0, -0.02), pelvis=(0, 36, 0), trunk=(0, 12, 0), look=(0.0, -10.0, 0.4),
                 **rp(-0.07, -0.30, 0.16, -0.3, -0.95), **lp(0.07, -0.30, 0.16, (0.0, -0.3, -0.95)))
KEEPER_CROUCH = dict(name='keeper_crouch', sport='cricket', frames=24, loop=True, face='focus', prop='none',
    notes='Keeper standing back: a deep squat, gloves together low in front, a small settle.',
    keys=[F(0, KEEP_BACK), F(12, crouch=(0.155,), w=(0.52,)), F(18, crouch=(0.15,), w=(0.48,))])
KEEPER_UP = dict(name='keeper_up', sport='cricket', frames=24, loop=True, face='focus', prop='none',
    notes='Keeper standing up to the stumps: a slightly higher squat, gloves together just behind the stumps.',
    keys=[F(0, KEEP_BACK, crouch=(0.13,), pelvis=(0, 28, 0), **rp(-0.07, -0.26, 0.26, -0.4, -0.9),
            **lp(0.07, -0.26, 0.26, (0.0, -0.4, -0.9))), F(12, crouch=(0.135,)), F(18, crouch=(0.13,))])
KEEPER_TAKE = catch_clip('keeper_take', 'Keeper take: rise from the squat, gloves present, the ball in at '
                         'events.take with soft hands giving back toward the body, hug, stand.',
    [F(0, KEEP_BACK), F(4, KEEP_BACK, crouch=(0.12,), pelvis=(0, 20, 0), look=(0.0, -2.0, 0.6),
       **rp(-0.05, -0.32, 0.56, -1.0, 0.2), **lp(0.05, -0.32, 0.56, (0.0, -1.0, 0.2))),
     F(5, crouch=(0.12,)), F(10, crouch=(0.11,), **HUG), F(22, STANDF, **HUG), F(29, STANDF, **HUG)],
    30, dict(take=5, hug=10))

UMP = dict(STANDF, crouch=(0.03,), pelvis=(0, 2, 0), trunk=(0, 0, 0), look=(0.0, -10.0, 1.1),
           **rp(-0.06, -0.20, 0.56, -0.5, -0.85), **lp(0.06, -0.20, 0.58, (-0.2, -0.5, -0.85)))
UMP_STAND = dict(name='ump_stand', sport='cricket', frames=48, loop=True, face='neutral', prop='none',
    notes='Umpire standing: paws clasped in front, a slow sway.', keys=[F(0, UMP), F(24, w=(0.55,), crouch=(0.035,))])


def signal_clip(name, notes, up, frames=45):
    return dict(name=name, sport='cricket', frames=frames, face='neutral', prop='none', events=dict(signal=10),
                notes=notes, keys=[F(0, UMP), F(10, UMP, **up), F(frames - 12, UMP, **up), F(frames - 1, UMP)])


SIGNAL_SIX = signal_clip('signal_six', 'Umpire signals SIX: both arms straight up.',
                         dict(**rp(-0.20, -0.04, 1.12, 0.0, 1.0), **lp(0.20, -0.04, 1.12, (0.0, 0.0, 1.0))))
SIGNAL_OUT = signal_clip('signal_out', 'Umpire signals OUT: the right index paw raised straight up.',
                         dict(**rp(-0.18, -0.08, 1.12, -0.1, 1.0)))
SIGNAL_WIDE = signal_clip('signal_wide', 'Umpire signals WIDE: both arms straight out to the sides.',
                          dict(**rp(-0.52, -0.04, 0.80, 0.0, 0.2), **lp(0.52, -0.04, 0.80, (1.0, 0.0, 0.0))))
SIGNAL_FOUR = dict(name='signal_four', sport='cricket', frames=45, face='neutral', prop='none', events=dict(signal=10),
    notes='Umpire signals FOUR: the right arm waved across the chest, three sweeps.',
    keys=[F(0, UMP)] + [F(f, trunk=(tw, 0, 0), **rp(x, -0.20, 0.96, -0.9, 0.3)) for f, x, tw in
                        ((10, -0.44, -10), (16, 0.06, 12), (22, -0.44, -10), (28, 0.06, 12), (33, -0.42, -8))] +
         [F(44, UMP, trunk=(0, 0, 0))])

BACKING_UP = dict(name='backing_up', sport='cricket', frames=40, face='focus', prop='bat',
    events=dict(release=24),
    notes='Non-striker backing up: bat grounded at the crease, two walking steps forward with the delivery, eyes '
          'on the batter, then stop ready to run. In place; events.release lines up with the bowler.',
    keys=[F(0, STANDF, **dict(grip=(-0.18, -0.14, 0.52), shaft=(-0.10, -0.90, -0.42), face=(1.0, 0.0, 0.0))),
          F(10, footL=(0.09, -0.16, 8, 0, 0, 0), footR=(-0.09, 0.06, -8, 25, 0, 10), w=(0.3,), crouch=(0.06,),
            pelvis=(0, 10, 0), trunk=(0, 4, 0), grip=(-0.18, -0.16, 0.54)),
          F(20, footL=(0.09, -0.10, 8, 15, 0, 5), footR=(-0.09, -0.12, -8, 0, 0, 0), w=(0.6,), crouch=(0.07,)),
          F(30, footL=(0.11, -0.12, 10, 15, 0, 5), footR=(-0.11, -0.04, -10, 15, 0, 5), w=(0.5,), crouch=(0.09,),
            pelvis=(0, 16, 0), trunk=(0, 8, 0), look=(0.0, -10.0, 0.7)),
          F(39, crouch=(0.09,))])

WALK_BAT = run_cycle('walk_bat', 24, 0.22, 0.62, 0.05, 0.03, 0.01, 4, carry='bat', sport='cricket',
                     notes='Walk with the bat carried (the non-striker walking back, a batter between balls). In place.')
WALK_BAT['keys'] = [dict(kk, ears=(0, 4, 0, 4), shaft=(-0.10, -0.95, -0.30)) for kk in WALK_BAT['keys']]   # upright: near the paw's rest angle

SLIDE_MISS = dict(name='slide_miss', sport='cricket', frames=60, face='focus', prop='none',
    events=dict(slide=5, miss=13, getUp=28, groan=44),
    notes='Slide that misses (Sixes slideMiss): the same run-in and drop as `slide`, the right paw sweeps and closes '
          'on nothing (events.miss, 0.47 s), Scout looks back after the ball, slaps the turf, pushes up '
          '(events.getUp) and groans with both paws on the head (events.groan).',
    keys=[dict(kk) for kk in SLIDE['keys'] if kk['f'] <= 10] + [
        F(13, **rp(-0.38, -0.20, 0.08, -0.4, -0.9)),
        F(16, look=(-0.6, 2.0, 0.1), trunk=(-25, 16, 0), ears=(0, 20, 0, 20), **rp(-0.26, 0.04, 0.16, 0.6, -0.8)),
        F(21, look=(-0.4, 3.0, 0.0), trunk=(-30, 18, 0), **rp(-0.30, -0.08, 0.30, -0.2, -0.95)),
        F(23, **rp(-0.30, -0.10, 0.08, -0.2, -0.98)),
        F(28, footL=(0.10, -0.10, 10, 30, 0.0, 15), footR=(-0.10, -0.14, -10, 0, 0.0, 0), crouch=(0.14,),
          offset=(0.0, 0.06), pelvis=(0, 20, 10), trunk=(0, 14, 0), look=(0.0, -6.0, 0.6),
          **rp(-0.16, -0.12, 0.30, -0.2, -0.98), **lp(0.20, -0.10, 0.12, (0.0, -0.2, -0.98))),
        F(38, STANDF, crouch=(0.06,), ears=(0, 25, 0, 25)),
        F(44, STANDF, crouch=(0.06,), pelvis=(0, 10, 0), trunk=(0, 18, 0), look=(0.0, -2.0, -0.3),
          ears=(0, 35, 0, 35), **rp(-0.16, 0.0, 1.06, 0.4, 0.9), **lp(0.16, 0.0, 1.06, (0.0, 0.4, 0.9))),
        F(54, crouch=(0.08,), trunk=(0, 24, 0)),
        F(59, crouch=(0.08,), trunk=(0, 24, 0)),
    ])

BAT_UP = dict(grip=(-0.20, -0.08, 1.06), shaft=(0.0, 0.6, 0.8), face=(1.0, 0.0, 0.0), pole=(-0.6, 0.3, 0.2))
CELEBRATE_BAT = dict(name='celebrate_bat', sport='cricket', frames=72, face='happy', prop='bat',
    events={'raise': 16, 'wave': 30, 'lower': 56},
    notes='Raised-bat celebration (a fifty): the bat goes up high toward the dressing room, the other paw up, ears '
          'up, a slow turn to show the crowd with two waves of the bat, then the bat comes down to the carry. The '
          'game can hold between events.wave and events.lower for a longer celebration.',
    keys=[
        F(0, STANDF, grip=(-0.17, -0.12, 0.55), shaft=(-0.10, -0.97, -0.20), face=(1.0, 0.0, 0.0)),
        F(8, STANDF, crouch=(0.07,), grip=(-0.18, -0.16, 0.78), shaft=(-0.05, -0.30, 0.95), face=(1.0, 0.0, 0.0),
          pole=(-0.6, 0.4, -0.2), ears=(0, -10, 0, -10)),
        F(16, STANDF, crouch=(0.02,), pelvis=(0, 0, 0), trunk=(0, -6, 0), look=(-0.6, -6.0, 2.5), ears=(0, -22, 0, -22),
          **BAT_UP, **lp(0.20, -0.06, 1.02, (0.05, -0.1, 1.0))),
        F(23, pelvis=(-12, 0, 0), trunk=(-10, -6, 0), look=(-3.0, -5.0, 2.2), grip=(-0.22, -0.06, 1.06),
          shaft=(-0.25, 0.55, 0.80)),
        F(30, pelvis=(-20, 0, 0), trunk=(-14, -6, 0), look=(-5.0, -2.0, 2.0), grip=(-0.18, -0.10, 1.06),
          shaft=(0.20, 0.60, 0.77)),
        F(37, pelvis=(-24, 0, 0), trunk=(-16, -6, 0), grip=(-0.22, -0.06, 1.06), shaft=(-0.25, 0.55, 0.80)),
        F(44, pelvis=(-16, 0, 0), trunk=(-8, -6, 0), look=(-2.0, -6.0, 2.2), grip=(-0.18, -0.10, 1.06),
          shaft=(0.20, 0.60, 0.77)),
        F(50, pelvis=(0, 0, 0), trunk=(0, -4, 0), look=(0.0, -8.0, 1.8), **BAT_UP),
        F(56, STANDF, crouch=(0.05,), grip=(-0.18, -0.16, 0.78), shaft=(-0.05, -0.30, 0.95), face=(1.0, 0.0, 0.0),
          pole=(-0.6, 0.4, -0.2), ears=(0, -6, 0, -6)),
        F(64, STANDF, grip=(-0.17, -0.12, 0.55), shaft=(-0.10, -0.97, -0.20), face=(1.0, 0.0, 0.0)),
        F(71, STANDF, grip=(-0.17, -0.12, 0.55), shaft=(-0.10, -0.97, -0.20), face=(1.0, 0.0, 0.0)),
    ])

# ---------------------------------------------------------------------------
# batter: calls, making the ground, reactions and between-ball moves (bat in the right paw)
# ---------------------------------------------------------------------------
BAT_STAND = dict(STANDF, grip=(-0.17, -0.12, 0.55), shaft=(-0.10, -0.97, -0.20), face=(1.0, 0.0, 0.0),
                 pole=(-0.4, 0.6, -0.5))
NO_PAW = dict(**lp(0.24, -0.30, 0.94, (0.1, -0.25, 0.96)))       # left paw up and out, palm to the partner

CALL_NO = dict(name='call_no', sport='cricket', frames=36, face='focus', prop='bat',
    events=dict(up=7, hold=12, down=28),
    notes='"No run" call: from the bat-carry stand the left paw goes up and out, palm to the partner, a short firm '
          'push (events.hold), held, then down. The legs only shift the weight, so it also plays over braking.',
    keys=[F(0, BAT_STAND),
          F(7, BAT_STAND, pelvis=(10, 3, 0), trunk=(8, 0, 0), look=(0.0, -10.0, 1.1), ears=(0, -8, 0, -8),
            freePole=(0.6, 0.4, -0.4), **NO_PAW),
          F(12, w=(0.42,), trunk=(10, -3, 0), **lp(0.24, -0.38, 0.96, (0.1, -0.25, 0.96))),
          F(22, trunk=(9, -2, 0), **lp(0.24, -0.36, 0.95, (0.1, -0.25, 0.96))),
          F(28, BAT_STAND, pelvis=(4, 4, 0), trunk=(3, 2, 0), **lp(0.24, -0.16, 0.66, (0.05, -0.35, -0.9))),
          F(35, BAT_STAND)])

# the striker's "no": the strokes end in the guard (side-on, both paws on the bat) and call_no starts from the bat-carry
# stand (square on, the bat in the right paw); the game's cross-fade between those two put a paw through the belly, so
# the striker plays this version: from the guard, the bat comes up in front as he turns square (6 frames), then call_no
CALL_NO_GUARD = dict(CALL_NO, name='call_no_guard', frames=42, events=dict(up=13, hold=18, down=34),
    notes='The striker\'s "no run" call: from the batting guard the bat comes up in front as he turns square to the '
          'bowler (the pick-up at frame 3, square at 6), then as call_no: the left paw up and out, palm to the partner (events.hold), held, down.',
    keys=[F(0, STANCE), F(3, STANCE, **BACKLIFT_MID),
          F(6, BAT_STAND, pelvis=(-45, 6, 0), trunk=(4, 4, 0), grip=(-0.30, -0.16, 0.60), shaft=(-0.25, -0.80, -0.55),
            face=(0.85, -0.10, -0.50), two=(-0.065, 1.0), ftol=(90.0,))]
         + [dict(k, f=k['f'] + 6) for k in CALL_NO['keys'] if k['f'] > 0])

RUN_SLIDE_BAT = dict(name='run_slide_bat', sport='cricket', frames=32, face='focus', prop='bat', speed=RUN_BAT['speed'],
    events=dict(bat_down=9, over=12, lift=16),
    notes='Making the ground without a dive: from the bat-carrying sprint, a long last stride on the left leg, the bat '
          'reaches forward and its toe slides along the ground across the crease (events.bat_down to events.over) '
          'with the body upright and leaning, then the bat lifts and Scout runs on through. In place; `speed` is '
          'the run-in speed.',
    keys=[dict(kk) for kk in cycle_keys(RUN_BAT, 0, 6)] + [
        F(8, footL=(0.085, -0.20, 6, 0, 0, 0), footR=(-0.085, 0.16, -6, 45, 0.03, 25), w=(0.2,), crouch=(0.12,),
          offset=(0.0, -0.04), pelvis=(0, 30, 0), trunk=(0, 14, 0), look=(0.0, -2.0, 0.0), ears=(0, 30, 0, 30),
          grip=(-0.15, -0.30, 0.34), shaft=(-0.05, -0.75, -0.66), face=(1.0, 0.0, 0.0), pole=(-0.5, 0.5, -0.5)),
        F(9, footL=(0.085, -0.15, 6, 0, 0, 0), grip=(-0.15, -0.32, 0.30)),
        F(12, footL=(0.085, -0.05, 6, 0, 0, 0), footR=(-0.085, 0.14, -6, 50, 0.06, 25), w=(0.15,), crouch=(0.13,),
          grip=(-0.15, -0.32, 0.30), shaft=(-0.05, -0.75, -0.66)),
        F(14, footR=(-0.085, 0.10, -6, 30, 0.0, 20), crouch=(0.06,)),   # the back toe drags through
        F(16, footL=(0.085, 0.10, 6, 35, 0.0, 20), footR=(-0.085, -0.08, -6, 10, 0.06, 5), w=(0.5,), crouch=(0.05,),
          pelvis=(0, 26, 0), trunk=(0, 12, 0), look=(0.0, -6.0, 0.6), grip=(-0.17, -0.12, 0.56),
          shaft=(-0.20, -0.70, -0.68), face=(1.0, 0.0, 0.0), pole=(-0.5, 0.7, -0.3)),
    ] + [dict(kk, f=kk['f'] + 20) for kk in cycle_keys(RUN_BAT, 0, 12)])

def overlay(keys, f0, f1, ramp, **gesture):
    """Blend an upper-body gesture into existing per-frame keys between f0 and f1, ramping in and out over `ramp`
    frames (numeric tuples are interpolated; the legs keep walking)."""
    out = []
    for kk in keys:
        f = kk['f']
        b = 0.0 if f <= f0 or f >= f1 else min(1.0, (f - f0) / ramp, (f1 - f) / ramp)
        kk = dict(kk)
        if b > 0:
            for name, val in gesture.items():
                base = kk.get(name, val)
                kk[name] = tuple(a + (v - a) * b for a, v in zip(base, val))
        out.append(kk)
    return out


# the bat drops to the carry for the walk off: a bat tucked under the arm (pointing back) needs about 90 degrees of
# wrist bend, past Scout's 70-degree limit
TUCK = dict(grip=(-0.17, -0.12, 0.55), shaft=(-0.10, -0.95, -0.30), face=(1.0, 0.0, 0.0), pole=(-0.4, 0.6, -0.5))
WALK_TUCK = [dict(kk, **TUCK) for kk in WALK_BAT['keys']]

BOWLED_REACT = dict(name='bowled_react', sport='cricket', frames=84, face='sad', prop='bat', root_yaw_deg=180,
    events=dict(look=8, drop=34, turn=50),
    notes='Bowled: from the bat-carry stand, a look back over the left shoulder at the broken stumps (events.look), a '
          'beat, the head drops and the ears droop (events.drop), the bat drops to the carry, a turn of 180 degrees '
          '(events.turn; the root yaw carries it) and the walk off.',
    keys=[F(0, BAT_STAND),
          F(8, BAT_STAND, pelvis=(20, 3, 0), trunk=(40, 0, 0), look=(1.5, 3.0, 0.4), ears=(0, -10, 0, -10)),
          F(26, pelvis=(20, 3, 0), trunk=(42, 0, 0), look=(1.4, 3.0, 0.3)),
          F(34, BAT_STAND, crouch=(0.06,), pelvis=(6, 6, 0), trunk=(6, 16, 0), look=(0.0, -2.0, -0.4), ears=(0, 40, 0, 40)),
          F(44, crouch=(0.06,), trunk=(4, 14, 0), **TUCK),
          F(50, root=(0, 0, 0)),
          F(58, root=(0, 0, 150)),
          ] + [dict(kk, f=kk['f'] + 60, root=(0, 0, 180), ears=(0, 34, 0, 34), look=(0.0, -6.0, 0.6))
               for kk in WALK_TUCK])

CAUGHT_REACT = dict(name='caught_react', sport='cricket', frames=96, face='sad', prop='bat', root_yaw_deg=180,
    events=dict(watch=6, held=26, walk=58),
    notes='Caught: the head goes up to watch the ball in the air (events.watch), a slump when it is held '
          '(events.held), a small swish of the bat, a turn and the walk off (events.walk; the root yaw carries 180 '
          'degrees).',
    keys=[F(0, BAT_STAND),
          F(6, BAT_STAND, look=(-1.0, -4.0, 4.0), ears=(0, -12, 0, -12), trunk=(0, -4, 0)),
          F(20, look=(-2.0, -6.0, 3.0)),
          F(26, BAT_STAND, crouch=(0.07,), pelvis=(0, 8, 0), trunk=(0, 18, 0), look=(0.0, -2.0, -0.3), ears=(0, 40, 0, 40)),
          F(34, grip=(-0.22, -0.20, 0.52), shaft=(-0.60, -0.55, -0.55)),
          F(38, grip=(-0.14, -0.02, 0.52), shaft=(0.30, -0.60, -0.70)),
          F(44, BAT_STAND, crouch=(0.06,), trunk=(0, 14, 0), look=(0.0, -2.0, -0.2), ears=(0, 38, 0, 38)),
          F(58, root=(0, 0, 0)),
          F(66, root=(0, 0, 150)),
          ] + [dict(kk, f=kk['f'] + 68, root=(0, 0, 180), ears=(0, 34, 0, 34), look=(0.0, -6.0, 0.6))
               for kk in WALK_BAT['keys'] if kk['f'] + 68 < 96])

ADJUST_GLOVES = dict(name='adjust_gloves', sport='cricket', frames=60, face='neutral', prop='bat',
    events=dict(grab=10),
    notes='Between balls: the left paw tugs the right glove twice, then back to the bat-carry stand.',
    keys=[F(0, BAT_STAND), F(10, BAT_STAND, look=(-0.2, -0.6, 0.3), **lp(-0.10, -0.18, 0.58, (-0.9, 0.0, -0.3))),
          F(18, **lp(-0.16, -0.18, 0.57, (-0.9, 0.0, -0.3))), F(26, **lp(-0.10, -0.18, 0.58, (-0.9, 0.0, -0.3))),
          F(34, **lp(-0.16, -0.18, 0.57, (-0.9, 0.0, -0.3))), F(46, BAT_STAND), F(59, BAT_STAND)])

WIPE_BROW = dict(name='wipe_brow', sport='cricket', frames=54, face='neutral', prop='bat',
    events=dict(wipe=16),
    notes='Between balls: the left paw wipes across the brow, a breath, back to the bat-carry stand.',
    keys=[F(0, BAT_STAND), F(12, BAT_STAND, look=(0.0, -6.0, 0.6), **lp(0.14, -0.16, 1.02, (-0.6, -0.3, 0.7))),
          F(22, look=(0.0, -6.0, 0.5), **lp(-0.06, -0.16, 1.04, (-0.9, -0.2, 0.4))),
          F(30, BAT_STAND, crouch=(0.05,), trunk=(0, -3, 0)), F(42, BAT_STAND), F(53, BAT_STAND)])

TAP_PADS = dict(name='tap_pads', sport='cricket', frames=60, face='neutral', prop='bat',
    events=dict(strap=16),
    notes='Between balls: bend down, the left paw tightens the strap on the left pad, straighten, back to the '
          'bat-carry stand.',
    keys=[F(0, BAT_STAND),
          F(12, BAT_STAND, crouch=(0.11,), pelvis=(0, 34, 0), trunk=(0, 14, 0), look=(0.1, -0.5, -0.3),
            **lp(0.12, -0.14, 0.26, (0.0, -0.3, -0.95))),
          F(18, crouch=(0.11,), **lp(0.14, -0.10, 0.24, (0.0, -0.3, -0.95))),
          F(24, crouch=(0.11,), **lp(0.12, -0.14, 0.26, (0.0, -0.3, -0.95))),
          F(30, crouch=(0.11,), **lp(0.14, -0.10, 0.24, (0.0, -0.3, -0.95))),
          F(42, BAT_STAND), F(59, BAT_STAND)])

TAKE_GUARD = dict(name='take_guard', sport='cricket', frames=96, face='focus', prop='bat',
    events=dict(guard=14, look_umpire=24, mark=40, look_field=60, ready=88),
    notes='Taking guard: from the bat-carry stand into the side-on stance with the bat grounded on the line '
          '(events.guard), a look at the umpire (events.look_umpire), the bat toe scrapes the guard mark twice '
          '(events.mark), a look round the field (events.look_field), settle into the stance (events.ready). '
          'Ends in the batting stance (bat_stance frame 0).',
    keys=[F(0, BAT_STAND), F(10, grip=(-0.33, -0.05, 0.73)), F(14, STANCE), F(24, look=(0.0, -12.0, 1.3)),
          F(40, grip=(-0.27, -0.10, 0.493), shaft=STANCE_SHAFT, look=(-0.2, 0.0, 0.0)),   # the toe scrapes the mark
          F(44, grip=(-0.27, -0.05, 0.485)), F(48, grip=(-0.27, -0.10, 0.493)), F(52, STANCE, look=(-0.2, 0.0, 0.0)),
          F(60, look=(-6.0, -4.0, 1.0)), F(70, look=(-5.0, 3.0, 1.0)), F(80, look=(0.0, -12.0, 1.0)),
          F(88, STANCE), F(95, STANCE)])

WATCH_THROUGH = dict(name='watch_through', sport='cricket', frames=48, face='focus', prop='bat',
    events=dict(follow=6, back=34),
    notes='After a leave or a miss: from the stance, the head turns to follow the ball through to the keeper '
          '(events.follow), holds, then comes back to the bowler (events.back). Starts and ends in the batting stance.',
    keys=[F(0, STANCE), F(6, look=(-0.6, -1.0, 0.5)), F(14, look=(-0.8, 1.0, 0.5), trunk=(22, 14, 0)),
          F(26, look=(-0.8, 1.6, 0.6), trunk=(26, 14, 0)), F(34, STANCE, look=(0.0, -6.0, 0.9)), F(47, STANCE)])

# tennis walk-backs after a point: an in-place walk carrying the racquet, with a gesture over it
RACQUET_CARRY = dict(grip=(-0.18, -0.10, 0.56), shaft=(-0.05, -0.90, -0.42), face=(1.0, 0.0, 0.0), pole=(-0.4, 0.6, -0.5))
WALK_RQ = [dict(kk, **RACQUET_CARRY) for kk in cycle_keys(WALK, 0, 48)]


def walkback(name, notes, events, *gestures):
    keys = WALK_RQ
    for f0, f1, ramp, g in gestures:
        keys = overlay(keys, f0, f1, ramp, **g)
    return dict(name=name, sport='tennis', frames=48, loop=False, face='neutral', prop='racquet', speed=WALK['speed'],
                events=events, notes=notes + ' An in-place walk at `speed` (Scout m/s at 1.0x): the root moves back '
                'to position while it plays. Ends in step with `walk` frame 0.', keys=keys)


WALKBACK_SHAKE = walkback('walkback_shake', 'Walk-back: a small head shake while walking.', dict(shake=10),
                          (6, 12, 2, dict(look=(-0.9, -6.0, 0.8))), (12, 18, 2, dict(look=(0.9, -6.0, 0.8))),
                          (18, 24, 2, dict(look=(-0.7, -6.0, 0.8))), (24, 30, 2, dict(look=(0.5, -6.0, 0.8))))
WALKBACK_STRINGS = walkback('walkback_strings', 'Walk-back: the racquet comes up in front, Scout looks at the strings '
                            'and straightens them with the left paw, then lowers the racquet.', dict(look=10, done=38),
                            (4, 42, 6, dict(grip=(-0.06, -0.30, 0.74), shaft=(0.0, 0.55, 0.84), face=(0.0, 1.0, -0.3),
                                            free=(0.02, -0.30, 0.86), freeDir=(-0.6, -0.6, 0.4), look=(0.0, -0.6, 0.8))),
                            (18, 26, 3, dict(free=(0.0, -0.30, 0.94))), (28, 36, 3, dict(free=(0.0, -0.30, 0.94))))
WALKBACK_FIST = walkback('walkback_fist', 'Walk-back after a good point: a small low fist pump with the left paw, then '
                         'walk on.', dict(pump=10),
                         (2, 22, 4, dict(free=(0.20, -0.18, 0.66), freeDir=(0.0, -0.6, 0.8), look=(0.0, -6.0, 0.4),
                                         ears=(0, -12, 0, -12))),
                         (8, 12, 1, dict(free=(0.20, -0.10, 0.50), freeDir=(0.0, -0.3, 0.95))),
                         (14, 18, 1, dict(free=(0.20, -0.10, 0.50), freeDir=(0.0, -0.3, 0.95))))
WALKBACK_SHRUG = walkback('walkback_shrug', 'Walk-back after a lucky winner by the opponent: a small shrug with the '
                          'paws turned out and a head tilt, then walk on.', dict(shrug=12),
                          (4, 26, 5, dict(free=(0.32, -0.16, 0.62), freeDir=(0.7, -0.5, 0.4),
                                          grip=(-0.30, -0.16, 0.62), tilt=(10,), look=(0.0, -6.0, 1.0))))
WALKBACK_BOUNCE = dict(name='walkback_bounce', sport='tennis', frames=48, loop=False, face='neutral', prop='racquet',
    speed=WALK['speed'], events=dict(bounce=4, walk=16),
    notes='Walk-back: two light bounces on the toes in place (events.bounce), then the walk (events.walk; in place '
          'at `speed` from there, so the root should start moving at the walk event).',
    keys=[F(0, STANDF, **RACQUET_CARRY), F(4, crouch=(0.07,), footL=(0.09, -0.04, 8, 30, 0, 15), footR=(-0.09, 0.04, -8, 30, 0, 15)),
          F(7, crouch=(0.01,), footL=(0.09, -0.04, 8, 35, 0.03, 20), footR=(-0.09, 0.04, -8, 35, 0.03, 20)),
          F(10, crouch=(0.07,), footL=(0.09, -0.04, 8, 30, 0, 15), footR=(-0.09, 0.04, -8, 30, 0, 15)),
          F(13, crouch=(0.01,), footL=(0.09, -0.04, 8, 35, 0.03, 20), footR=(-0.09, 0.04, -8, 35, 0.03, 20))]
         + [dict(kk, f=kk['f'] + 16) for kk in WALK_RQ if kk['f'] + 16 < 48])

# ---------------------------------------------------------------------------
# clips-feel, batch 1: running between the wickets (RUNNING.md section 9, running-feel). Both batters use these. The
# bat is carried out in front of the belly ('bat_out'): the strokes-2 lesson (Scout's paws sat inside his belly).
# ---------------------------------------------------------------------------
SPRINT_BAT = run_cycle('sprint_bat', 10, 0.31, 0.18, 0.11, 0.02, 0.05, 34, carry='bat_out', sport='cricket', step=1,
                       notes='Sprinting between the wickets at top speed: a long low bound, the bat carried out in front '
                             'and angled down, the left arm driving. Drawn at about 7.5 m/s in the game (5.17 Scout m/s '
                             'at 1.45x), so the top speed plays near 1.0x. In place at `speed`.')
_JOG_BAT = run_cycle('_jog_bat', 18, 0.22, 0.40, 0.08, 0.04, 0.025, 18, carry='bat_out', sport='cricket', step=1)
_WALK_BAT_OUT = run_cycle('_walk_bat_out', 24, 0.22, 0.62, 0.05, 0.03, 0.01, 4, carry='bat_out', sport='cricket', step=1)


def _sb(f, base=SPRINT_BAT):
    """The control values of a cycle at frame f (wrapping)."""
    return _run_pose(base, f % base['frames'])


def _end_state(clip):
    """Every control value a clip holds at its last key (each key sets only what changes)."""
    d = {}
    for kk in sorted(clip['keys'], key=lambda x: x['f']):
        d.update(kk)
    d.pop('f', None)
    return d


def _clear(keys, free_x=0.24, grip_x=-0.26):
    """Scout's shape: a free left paw outside the flank, a bat grip out in front of the belly."""
    out = []
    for kk in keys:
        d = dict(kk)
        if 'free' in d and d['free'][0] < free_x:
            d['free'] = (free_x,) + tuple(d['free'][1:])
        if 'grip' in d and d['grip'][0] > grip_x:
            d['grip'] = (grip_x,) + tuple(d['grip'][1:])
        out.append(d)
    return out


def _lean(key, pitch, crouch=0.0):
    """More forward lean (the drive phase of a start): pelvis and trunk pitch, a lower body."""
    d = dict(key)
    y, p_, r = d['pelvis']
    d['pelvis'] = (y, p_ + pitch, r)
    sep, b, side = d['trunk']
    d['trunk'] = (sep, b + pitch * 0.5, side)
    d['crouch'] = (d['crouch'][0] + crouch,)
    return d


# 1. from the guard (or a follow-through) into three driving strides, body low
RUN_START_BAT = dict(name='run_start_bat', sport='cricket', frames=21, face='focus', prop='bat',
    speed=SPRINT_BAT['speed'], events=dict(push=3, step1=5, step2=10, step3=15),
    notes='The start of a run: from the guard the hips turn toward the other end and the back foot pushes '
          '(events.push), then three driving strides with the body low and leaning (events.step1-3), the bat '
          'carried out in front. 0.7 s. The last frame is sprint_bat frame 5 (the left foot lands): play sprint_bat '
          'on from there. The game moves the root and ramps the speed up to `speed`.',
    keys=[k(0, STANCE),
          k(3, STANCE, footR=(-0.10, 0.19, -70, 35, 0.0, 20), footL=(-0.06, -0.15, -40, 0, 0, 0), w=(0.25,),
            crouch=(0.12,), pelvis=(-55, 22, 0), trunk=(18, 18, 0), look=(0.0, -6.0, 0.7), two=(-0.065, 1.0),
            grip=(-0.30, -0.12, 0.56), shaft=(-0.25, -0.70, -0.67), face=(1.0, 0.0, 0.0), ftol=(90.0,))]
         + [k(5 + i, _lean(_sb(i), 14 * (1 - i / 15.0), 0.03 * (1 - i / 15.0))) for i in range(0, 16)])

# 3. the turn at the crease, to either side (the bat stays in the right paw: the game hangs its bat on that paw)
def _run_turn(side):
    sgn = 1 if side == 'L' else -1
    keys = []
    for kk in RUN_TURN['keys']:
        d = dict(kk)
        if 'root' in d:
            d['root'] = (d['root'][0], d['root'][1], sgn * d['root'][2])
        if 'look' in d and d['look'][0]:
            d['look'] = (sgn * d['look'][0], d['look'][1], d['look'][2])
        keys.append(d)
    keys[0] = k(0, _sb(0))
    keys[-2] = k(keys[-2]['f'], _sb(5), root=(0, 0, sgn * 180))
    keys[-1] = k(keys[-1]['f'], _sb(0), root=(0, 0, sgn * 180))
    keys = _clear(keys)
    return dict(name='run_turn_' + side, sport='cricket', frames=34, face='focus', prop='bat', root_yaw_deg=sgn * 180,
                speed=SPRINT_BAT['speed'], events=dict(bat_down=9, over=11, plant=13, pushoff=22),
                notes='Turn at the crease to his %s, facing the ball on that side: two braking steps, the bat slid over '
                      'the line (events.bat_down, events.over), the plant (events.plant), a hop-turn of 180 degrees '
                      '(the root yaw carries it) and the push-off (events.pushoff): 0.43 s from the bat down to the push-off. '
                      'The last frame is sprint_bat frame 0 in the new direction.' % ('left' if side == 'L' else 'right'),
                keys=keys)


RUN_TURN_L, RUN_TURN_R = _run_turn('L'), _run_turn('R')

# 4. the turn that ends set, watching the ball, and the watch loop
WATCH_SET = dict(footL=(0.11, -0.06, 10, 0, 0, 0), footR=(-0.11, 0.06, -10, 0, 0, 0), w=(0.5,), crouch=(0.11,),
                 offset=(0.0, -0.02), pelvis=(0, 22, 0), trunk=(0, 12, 0), look=(0.0, -6.0, 0.7), tilt=(0,),
                 grip=(-0.26, -0.30, 0.46), shaft=(-0.10, -0.62, -0.78), face=(1.0, 0.0, 0.0), pole=(-0.5, 0.6, -0.4),
                 two=(0.22, 0.0), free=(0.24, -0.18, 0.52), freeDir=(0.0, -0.6, -0.8), freePole=(0.5, 0.6, -0.4),
                 ears=(0, 6, 0, 6))


def _turn_watch(side):
    sgn = 1 if side == 'L' else -1
    t = _run_turn(side)['keys']
    keys = [kk for kk in t if kk['f'] <= 12]
    keys += [k(15, WATCH_SET, root=(0, 0, sgn * 100), crouch=(0.08,), look=(sgn * 1.5, -2.0, 0.6)),
             k(19, WATCH_SET, root=(0, 0, sgn * 180)), k(25, WATCH_SET, root=(0, 0, sgn * 180))]
    return dict(name='turn_watch_' + side, sport='cricket', frames=26, face='focus', prop='bat', root_yaw_deg=sgn * 180,
                events=dict(bat_down=9, over=11, set=19),
                notes='Turn and watch to his %s: the bat slid over the line, a pivot to face the ball, then set '
                      '(events.set): feet apart, weight forward, the bat grounded ahead, ready to go. Ends in the '
                      '`watch` pose; a Run within the watch plays run_start_bat.' % ('left' if side == 'L' else 'right'),
                keys=keys)


TURN_WATCH_L, TURN_WATCH_R = _turn_watch('L'), _turn_watch('R')
WATCH = dict(name='watch', sport='cricket', frames=36, loop=True, face='focus', prop='bat',
    notes='Set in his ground, watching the ball: weight forward, the bat grounded ahead, a small breath and sway.',
    keys=[k(0, WATCH_SET), k(12, WATCH_SET, crouch=(0.12,), offset=(0.01, -0.02), look=(0.3, -6.0, 0.7)),
          k(24, WATCH_SET, crouch=(0.10,), offset=(-0.01, -0.02), look=(-0.3, -6.0, 0.7)), k(35, WATCH_SET)])

# 5. the last run: the bat slid in at speed, run through and ease to a walk
RUN_IN_FINISH = dict(name='run_in_finish', sport='cricket', frames=48, face='focus', prop='bat',
    speed=SPRINT_BAT['speed'], events=dict(bat_down=6, over=9),
    notes='The last run: at speed the bat goes down ahead and slides over the line (events.bat_down, events.over), '
          'he runs through two or three metres and eases to a walk, the bat carried out in front. The game slows the '
          'root from `speed` to a walk (about 1 m/s) over the clip.',
    keys=[k(0, _sb(0)), k(3, _sb(3)),
          k(6, _sb(6), grip=(-0.26, -0.40, 0.34), shaft=(-0.10, -0.55, -0.83), crouch=(0.06,)),
          k(9, _sb(9), grip=(-0.26, -0.42, 0.32), shaft=(-0.10, -0.50, -0.86), crouch=(0.06,)),
          k(12, _sb(2)),
          k(16, _run_pose(_JOG_BAT, 0)), k(22, _run_pose(_JOG_BAT, 9)), k(28, _run_pose(_JOG_BAT, 0)),
          k(34, _run_pose(_WALK_BAT_OUT, 0)), k(40, _run_pose(_WALK_BAT_OUT, 6)), k(47, _run_pose(_WALK_BAT_OUT, 12))])

# 6. the dive with the bat at full stretch
DIVE_BAT = dict(RUN_DIVE, name='dive_bat', events=dict(launch=7, bat_down=13, over=15, land=16, getUp=30, up=50),
    notes='Dive to make the ground: from the sprint, a flat launch (events.launch), the bat at full stretch ahead '
          '(its toe 1.24 m ahead of the hips, 1.80 m in the game: Scout\'s longest reach), the bat down and over the line first '
          '(events.bat_down, events.over), then the belly (events.land), a short slide, up to the knees '
          '(events.getUp) and standing (events.up). In place; the game moves the root along the run.',
    keys=_clear([k(0, _sb(0))] + [dict(kk) for kk in RUN_DIVE['keys'] if kk['f'] > 0]))
for _kk in DIVE_BAT['keys']:   # the full stretch: the paws further ahead at the bat-down and the land
    if _kk['f'] in (13, 16, 24):
        _kk['grip'] = (_kk['grip'][0], _kk['grip'][1] - 0.28, _kk['grip'][2])   # Scout's arm is at full reach here
        _kk['free'] = (_kk['free'][0], _kk['free'][1] - 0.10, _kk['free'][2])
DIVE_BAT['keys'] = _clear(DIVE_BAT['keys'])

# 7. sent back: brake mid pitch, turn to face the ball, go back (no line to ground the bat on)
def _sent_back(side):
    sgn = 1 if side == 'L' else -1
    return dict(name='sent_back_' + side, sport='cricket', frames=28, face='focus', prop='bat', root_yaw_deg=sgn * 180,
                speed=SPRINT_BAT['speed'], events=dict(brake=4, plant=8, turn=10, pushoff=18),
                notes='Sent back: braking hard in mid pitch (events.brake), the plant on the left leg (events.plant), a '
                      'hop-turn to his %s facing the ball (events.turn), the push-off back (events.pushoff). The last '
                      'frame is sprint_bat frame 0 in the new direction.' % ('left' if side == 'L' else 'right'),
                keys=[k(0, _sb(0)),
                      k(4, footL=(0.08, -0.18, 6, 0, 0, 0), footR=(-0.08, 0.12, -6, 30, 0.04, 15), w=(0.25,),
                        crouch=(0.10,), offset=(0.0, 0.0), pelvis=(0, 6, 0), trunk=(0, 4, 0), look=(sgn * 0.8, -3.0, 0.4)),
                      k(8, footL=(0.09, -0.22, 6, 0, 0, 0), footR=(-0.08, 0.14, -10, 40, 0, 20), w=(0.15,),
                        crouch=(0.14,), offset=(0.0, -0.03), pelvis=(0, 2, 0), trunk=(0, 0, 0),
                        look=(sgn * 1.5, -1.0, 0.5), root=(0, 0, 0)),
                      k(10, footL=(0.08, -0.02, 6, 30, 0.02, 15), footR=(-0.08, 0.02, -6, 30, 0.02, 15), crouch=(0.04,),
                        w=(0.5,), pelvis=(0, 8, 0), trunk=(0, 6, 0), root=(0, 0, sgn * 30)),
                      k(13, footL=(0.08, 0.0, 6, 40, 0.07, 20), footR=(-0.08, 0.0, -6, 40, 0.07, 20), crouch=(-0.02,),
                        root=(0, 0, sgn * 110), look=(sgn * 1.5, 0.5, 0.8)),
                      k(16, footL=(0.08, 0.0, 6, 10, 0.0, 5), footR=(-0.08, 0.0, -6, 10, 0.0, 5), crouch=(0.10,), w=(0.5,),
                        root=(0, 0, sgn * 175), look=(0.0, -4.0, 0.8)),
                      k(18, footL=(0.08, -0.04, 6, 0, 0, 0), footR=(-0.08, 0.06, -6, 20, 0, 10), crouch=(0.11,), w=(0.3,),
                        pelvis=(0, 22, 0), trunk=(0, 14, 0), root=(0, 0, sgn * 180)),
                      k(23, _sb(5), root=(0, 0, sgn * 180)), k(27, _sb(0), root=(0, 0, sgn * 180))])


SENT_BACK_L, SENT_BACK_R = _sent_back('L'), _sent_back('R')

# 8. the calls over a run or a stand: upper body only (clip['layer'] = 'upper': the chest and up keep channels)
CALL_YES = dict(name='call_yes', sport='cricket', frames=30, face='focus', prop='bat', layer='upper',
    events=dict(call=8),
    notes='"Yes!": the left arm thrown forward and up, pointing to the other end (events.call), held, then back. An '
          'upper-body layer: only the chest, neck, head, ears, arms and paws have channels, so the game plays it '
          'over a run or a stand.',
    keys=[F(0, BAT_STAND), F(5, BAT_STAND, trunk=(-6, 2, 0), **lp(0.16, -0.36, 0.86, (0.0, -0.8, 0.6))),
          F(8, BAT_STAND, trunk=(-8, 0, 0), look=(0.0, -8.0, 1.2), **lp(0.14, -0.42, 0.98, (0.0, -0.6, 0.8))),
          F(18, BAT_STAND, trunk=(-8, 0, 0), **lp(0.14, -0.42, 0.96, (0.0, -0.6, 0.8))),
          F(29, BAT_STAND)])
CALL_WAIT = dict(name='call_wait', sport='cricket', frames=30, face='focus', prop='bat', layer='upper',
    events=dict(call=8),
    notes='"Wait!": the left paw raised in front, palm out and down, a small hold-it push (events.call), held, then '
          'down. An upper-body layer (see call_yes).',
    keys=[F(0, BAT_STAND), F(5, BAT_STAND, **lp(0.20, -0.30, 0.74, (0.1, -0.3, 0.95))),
          F(8, BAT_STAND, trunk=(4, 0, 0), look=(0.0, -10.0, 1.1), **lp(0.22, -0.36, 0.78, (0.1, -0.25, 0.96))),
          F(18, BAT_STAND, trunk=(4, 0, 0), **lp(0.22, -0.34, 0.77, (0.1, -0.25, 0.96))),
          F(29, BAT_STAND)])

# 9. backing up: the stop and set
BACKING_UP_SET = dict(name='backing_up_set', sport='cricket', frames=24, face='focus', prop='bat',
    events=dict(set=12),
    notes='The non-striker stops from backing up and sets (events.set): weight forward, the bat grounded ahead, eyes '
          'on the striker, ready to run. Starts from backing_up frame 39.',
    keys=[F(0, _end_state(BACKING_UP)),
          F(6, WATCH_SET, crouch=(0.09,), look=(0.0, -10.0, 0.7)), F(12, WATCH_SET, look=(0.0, -10.0, 0.7)),
          F(23, WATCH_SET, look=(0.0, -10.0, 0.7))])

# backing up as an in-place walk: the game moves the root at `speed` (about 1.2 m/s at 1.45x). backing_up itself steps
# forward on the spot (its planted feet move at 0.08 m/s), so the root must stand still while it plays
BACKING_UP_WALK = run_cycle('backing_up_walk', 20, 0.33, 0.60, 0.05, 0.05, 0.01, 8, carry='bat_out', sport='cricket',
                            step=1, notes='The non-striker backing up with the bowler: a brisk in-place walk, the bat '
                            'carried out in front, eyes on the striker. In place at `speed` (0.83 Scout m/s, 1.2 m/s in the game).')
for _kk in BACKING_UP_WALK['keys']:
    _kk['look'] = (0.0, -10.0, 0.7)

RUNNING_FEEL = [SPRINT_BAT, RUN_START_BAT, BACKING_UP_WALK, RUN_TURN_L, RUN_TURN_R, TURN_WATCH_L, TURN_WATCH_R, WATCH, RUN_IN_FINISH,
                DIVE_BAT, SENT_BACK_L, SENT_BACK_R, CALL_YES, CALL_WAIT, BACKING_UP_SET]

FIELDING = [FIELD_READY, WALK, PICKUP_THROW, CATCH, RUN_CATCH, HIGH_CATCH, BOUNDARY_CATCH, DIVE_L, DIVE_R, DIVE_CATCH_L,
            DIVE_CATCH_R, SLIDE, FUMBLE, DROP, GROAN, DEJECTED, CELEBRATE, KEEPER_CROUCH, KEEPER_UP, KEEPER_TAKE,
            UMP_STAND, SIGNAL_FOUR, SIGNAL_SIX, SIGNAL_OUT, SIGNAL_WIDE, BACKING_UP, WALK_BAT, SLIDE_MISS, CELEBRATE_BAT, DIVE_DROP_L, DIVE_DROP_R,
            CALL_NO, CALL_NO_GUARD, RUN_SLIDE_BAT, BOWLED_REACT, CAUGHT_REACT, ADJUST_GLOVES, WIPE_BROW, TAP_PADS, TAKE_GUARD,
            WATCH_THROUGH, WALKBACK_SHAKE, WALKBACK_STRINGS, WALKBACK_FIST, WALKBACK_SHRUG, WALKBACK_BOUNCE]

# clips that Smash also plays (its movement and reactions), so they go in the tennis clip file as well
for _c in (RUN_TURN, DIVE_L, DIVE_R, SLIDE, CELEBRATE, DEJECTED, GROAN):
    _c['games'] = ['cricket', 'tennis']

# ---------------------------------------------------------------------------
# clips-feel, batch 2: batting (BATTING.md section D, batting-feel). The sim reads the bat's path from these clips
# (option B1), so each stroke's contact is where its `contact_point_gltf` says. New contacts use the junior bat's sweet
# spot (0.34 m). Every stroke starts and ends in the guard; the paws stay ahead of the body (strokes-2).
# ---------------------------------------------------------------------------
SWEET_BAT = 0.34


def _derive(base, name, notes, edit=None, drop=(), add=(), **over):
    """A stroke from another: its authored keys, some replaced (edit {frame: values}), dropped or added."""
    keys = [dict(kk) for kk in base['keys'] if kk['f'] not in drop]
    for f, upd in (edit or {}).items():
        for kk in keys:
            if kk['f'] == f:
                kk.update(upd)
    keys += [dict(a) for a in add]
    keys.sort(key=lambda kk: kk['f'])
    d = dict(base, name=name, notes=notes, keys=keys)
    d.update(over)
    return d


def _lofted(base, name, notes):
    """The lofted version of a drive: the face opens up at contact, the bat rises through the ball, a high finish."""
    c = base['contact']
    keys = [dict(kk) for kk in base['keys'] if kk['f'] <= c]
    ck = next(kk for kk in keys if kk['f'] == c)
    fc = ck['face']
    d = unit((fc[0], fc[1], 0.0))
    ck['face'] = unit((fc[0], fc[1], fc[2] + 0.45))
    g = ck['grip']
    n = base['frames']
    keys += [k(c + 5, grip=(g[0] + 0.10 * d[0], g[1] + 0.10 * d[1], g[2] + 0.30),
               shaft=unit((0.5 * d[0], 0.5 * d[1], 0.86)), face=unit((d[0], d[1], 0.6))),
             k(c + 11, grip=(-0.14, -0.26, 1.06), shaft=(0.35, 0.45, 0.82), face=(0.80, -0.30, 0.50)),
             k(n - 1, grip=(-0.14, -0.26, 1.07), shaft=(0.35, 0.45, 0.82), face=(0.80, -0.30, 0.50))]
    return dict(base, name=name, notes=notes, keys=keys)


OFF_C = (-0.26, -0.64, 0.12)
OFF_GRIP, OFF_SHAFT = grip_from_contact(OFF_C, (0.05, -0.15, -0.99), SWEET_BAT)
OFF_DRIVE = _derive(COVER_DRIVE, 'off_drive',
    'Off drive: the cover drive played straighter, a ball on the stumps sent between the bowler and mid-off: the front '
    'foot to the pitch, head over the ball, the full face toward mid-off at contact, a high finish.',
    edit={24: dict(grip=OFF_GRIP, shaft=OFF_SHAFT, face=(-0.35, -0.94, 0.0), look=OFF_C),
          29: dict(grip=(-0.32, -0.62, 0.80), shaft=(-0.35, -0.60, 0.72), face=(-0.20, 0.65, -0.73))})

SQD_C = (-0.45, -0.42, 0.14)
SQD_GRIP, SQD_SHAFT = grip_from_contact(SQD_C, (0.15, -0.05, -0.99), SWEET_BAT)
SQUARE_DRIVE = _derive(COVER_DRIVE, 'square_drive',
    'Square drive: a full ball wide of off stump, the front foot goes across toward it, the bat comes through square '
    'with the face to point, the hands out away from the body, a high finish over the off side.',
    edit={20: dict(footL=(-0.26, -0.28, -60, 0, 0, 0)),
          24: dict(grip=SQD_GRIP, shaft=SQD_SHAFT, face=(-0.97, -0.24, 0.0), look=SQD_C),
          29: dict(grip=(-0.46, -0.40, 0.82), shaft=(-0.60, -0.30, 0.74), face=(0.20, 0.70, -0.68))})

BFD_C = (-0.30, -0.30, 0.26)   # out in front of the belly
BFD_GRIP, BFD_SHAFT = grip_from_contact(BFD_C, (0.0, 0.08, -1.0), SWEET_BAT)
BACK_FOOT_DRIVE = _derive(BACK_FOOT_PUNCH, 'bfdrive',
    'Back-foot drive: back and across, up on the toes of the back foot, a vertical bat driven straight down the '
    'ground with the full face, the hands through the line to a high finish.',
    edit={20: dict(grip=(-0.32, -0.20, 0.84)),
          23: dict(grip=BFD_GRIP, shaft=BFD_SHAFT, face=(-0.10, -0.99, 0.0), look=BFD_C),
          28: dict(grip=(-0.30, -0.42, 0.90), shaft=(-0.20, -0.50, 0.84), face=(-0.20, 0.80, 0.55)),
          33: dict(grip=(-0.30, -0.40, 0.92), shaft=(-0.20, -0.50, 0.84), face=(-0.20, 0.80, 0.55))},
    drop=(37,), add=(k(37, STANCE),))

UC_C = (-0.55, 0.05, 0.95)
UC_GRIP, UC_SHAFT = grip_from_contact(UC_C, (-0.75, 0.25, 0.61), SWEET_BAT)
UPPER_CUT = _derive(SQUARE_CUT, 'upper_cut',
    'Upper cut: a short, rising ball wide of off stump: back and across, the bat comes from below the ball with the '
    'face open, guiding it up and over the slips toward third man, the hands finishing high over the off side.',
    edit={15: dict(grip=(-0.30, 0.05, 0.70), shaft=(-0.60, 0.40, -0.69)),
          19: dict(grip=(-0.36, 0.04, 0.72), shaft=(-0.70, 0.30, 0.10)),
          22: dict(grip=UC_GRIP, shaft=UC_SHAFT, face=(-0.30, 0.55, 0.78), look=UC_C),
          27: dict(grip=(-0.30, 0.10, 1.10), shaft=(-0.50, 0.50, 0.70), face=(-0.40, 0.60, 0.69)),
          32: dict(grip=(-0.30, 0.10, 1.08), shaft=(-0.50, 0.50, 0.70), face=(-0.40, 0.60, 0.69))})

LATE_DAB = _derive(LATE_CUT, 'late_dab',
    'Late dab (a glide): a full or good-length ball outside off, a short backlift, soft hands, the bat angled and '
    'opened late so the ball runs off the face past the slips to third man, a checked finish back to the guard.',
    edit={10: dict(BACKLIFT_MID), 15: dict(grip=(-0.28, 0.04, 0.70))},
    drop=tuple(kk['f'] for kk in LATE_CUT['keys'] if kk['f'] > 26), add=(k(35, STANCE),))

STRAIGHT_LOFTED = _lofted(STRAIGHT_DRIVE, 'straight_lofted',
    'Lofted straight drive: as the straight drive, the face open and the bat rising through the ball, over the bowler, '
    'a full high finish.')
COVER_LOFTED = _lofted(COVER_DRIVE, 'cover_lofted',
    'Lofted cover drive: as the cover drive, the bat rising through the ball over the infield at cover, a high finish.')
ON_LOFTED = _lofted(ON_DRIVE, 'ondrive_lofted',
    'Lofted on drive: as the on drive, the bat rising through the ball over mid-on, a high finish.')
SQUARE_LOFTED = _lofted(SQUARE_DRIVE, 'square_lofted',
    'Lofted square drive: as the square drive, the bat rising through the ball over point, a high finish.')

TRIGGER_PRESS = dict(name='trigger_press', sport='cricket', frames=12, face='focus', prop='bat',
    events=dict(done=6),
    notes='The forward press before the release: the front foot a small step down the pitch, the weight forward, the '
          'bat rising to the pick-up. Held from events.done; the stroke clips start from here or from the guard.',
    keys=[k(0, STANCE), k(6, STANCE, footL=(-0.10, -0.25, -80, 0, 0, 0), w=(0.42,), crouch=(0.095,), **BACKLIFT_MID),
          k(11, STANCE, footL=(-0.10, -0.25, -80, 0, 0, 0), w=(0.42,), crouch=(0.095,), **BACKLIFT_MID)])
TRIGGER_BACK = dict(name='trigger_back', sport='cricket', frames=12, face='focus', prop='bat',
    events=dict(done=6),
    notes='Back-and-across before the release: the back foot steps back toward off stump, the front foot follows, the '
          'weight back, the bat rising to the pick-up. Held from events.done.',
    keys=[k(0, STANCE), k(6, STANCE, **dict(BACK_ACROSS, **BACKLIFT_MID)), k(11, STANCE, **dict(BACK_ACROSS, **BACKLIFT_MID))])

STRIDE_FRONT_POSE = dict(STANCE, footL=(-0.18, -0.34, -50, 0, 0, 0), w=(0.32,), crouch=(0.13,), offset=(-0.02, -0.04),
                         pelvis=(-80, 10, 0), trunk=(4, 12, 0), grip=(-0.32, 0.08, 0.80), shaft=(-0.45, 0.55, 0.70),
                         face=(0.44, -0.54, 0.71), ftol=(90.0,), look=(-0.2, -1.5, 0.3))
STRIDE_BACK_POSE = dict(STANCE, **dict(BACK_ACROSS, grip=(-0.54, 0.06, 0.88), shaft=(-0.20, 0.45, 0.87),
                         face=(-0.95, 0.0, 0.2), ftol=(90.0,), look=(-0.2, -2.0, 0.6), trunk=(15.0, -2.0, 0.0)))   # the bat clear of the head
STRIDE_FRONT = dict(name='stride_front', sport='cricket', frames=10, loop=True, face='focus', prop='bat',
    notes='Pose: the front-foot stride at the top of the backlift (the front foot down the pitch, weight forward). The '
          'game blends the feet between bat_stance and this pose by the read.',
    keys=[k(0, STRIDE_FRONT_POSE), k(9, STRIDE_FRONT_POSE)])
STRIDE_BACK = dict(name='stride_back', sport='cricket', frames=10, loop=True, face='focus', prop='bat',
    notes='Pose: back and across at the top of the backlift (weight back). The game blends the feet between '
          'bat_stance and this pose by the read.',
    keys=[k(0, STRIDE_BACK_POSE), k(9, STRIDE_BACK_POSE)])

SWAY = dict(name='sway', sport='cricket', frames=30, face='focus', prop='bat',
    events=dict(evade=10),
    notes='Sway under a bouncer: back and across, the head and the body sway back and away from the line, the bat '
          'lifted high out of the way, the eyes on the ball as it passes (events.evade), then back to the guard.',
    keys=[k(0, STANCE), k(3, STANCE, **TRIGGER),
          k(7, STANCE, **dict(BACK_ACROSS, pelvis=(-95, -4, 6), trunk=(-10, -15, 18), crouch=(0.04,),
                              grip=(-0.28, 0.12, 1.00), shaft=(-0.10, 0.30, 0.95), face=(-0.95, 0.0, 0.2),
                              ftol=(90.0,), look=(-0.3, -1.0, 1.4))),
          k(12, STANCE, **dict(BACK_ACROSS, pelvis=(-95, -6, 8), trunk=(-14, -22, 24), crouch=(0.04,),
                               grip=(-0.28, 0.14, 1.02), shaft=(-0.10, 0.30, 0.95), face=(-0.95, 0.0, 0.2),
                               ftol=(90.0,), look=(-0.4, 0.6, 1.3))),
          k(20, STANCE, **dict(BACK_ACROSS, pelvis=(-92, 4, 2), trunk=(0, 4, 6), grip=(-0.30, 0.06, 0.86),
                               shaft=(-0.20, 0.45, 0.87), face=(-0.95, 0.0, 0.2), ftol=(90.0,))),
          k(29, STANCE)])

SW_C = (-0.18, -0.42, 0.12)
SW_GRIP, SW_SHAFT = grip_from_contact(SW_C, (-0.20, -0.90, -0.38), SWEET_BAT)
SWEEP = dict(name='sweep', sport='cricket', frames=42, contact=22, face='focus', prop='bat',
    notes='Sweep to a full spinner: the front foot down the line, down on the back knee, the bat comes across '
          'horizontally in front of the front pad, the face to square leg at contact, round to the leg side, then up '
          'and back to the guard.',
    chain=dict(window=(14, 26), lead=dict(pelvis=1.0, trunk=0.5)),
    keys=[k(0, STANCE), k(2, STANCE, **TRIGGER), k(5, BACKLIFT_MID),
          k(10, grip=(-0.32, 0.06, 0.80), shaft=(-0.45, 0.55, 0.70), face=(0.44, -0.54, 0.71), pole=(-0.6, 0.3, -0.4),
            pelvis=(-92, 13, 0), look=(-0.1, -6.0, 0.6)),   # the backlift out in front (BACKLIFT is close in)
          k(16, footL=(-0.20, -0.32, -50, 0, 0.05, 0), footR=(-0.10, 0.22, -95, 60, 0, 30), w=(0.45,), crouch=(0.20,),
            pelvis=(-82, 26, 0), trunk=(0, 18, 0), grip=(-0.42, -0.05, 0.62), shaft=(-0.85, -0.20, 0.48),
            face=(0.10, -0.90, 0.40), look=(-0.2, -1.0, 0.15)),
          k(22, footL=(-0.20, -0.34, -50, 0, 0, 0), footR=(-0.10, 0.22, -95, 70, 0, 35), w=(0.40,), crouch=(0.22,),
            pelvis=(-75, 28, 0), trunk=(-4, 20, 0), look=SW_C, grip=SW_GRIP, shaft=SW_SHAFT,
            face=(0.95, -0.15, 0.25), pole=(-0.5, 0.4, -0.7)),
          k(27, crouch=(0.21,), pelvis=(-60, 24, 0), trunk=(-8, 18, 0), grip=(-0.02, -0.34, 0.52),
            shaft=(0.85, -0.20, -0.48), face=(0.20, 0.95, 0.20), look=(1.0, -2.0, 0.2)),
          k(33, crouch=(0.15,), pelvis=(-70, 16, 0), trunk=(0, 12, 0), grip=(-0.10, -0.30, 0.58),
            shaft=(0.70, -0.30, -0.65), face=(0.20, 0.95, 0.20)),
          k(41, STANCE)])
SLOG_SWEEP = _derive(SWEEP, 'slog_sweep',
    'Slog sweep: the sweep swung harder and higher, the face to midwicket and the bat rising through the ball, over '
    'the leg side, a high finish over the left shoulder.',
    edit={22: dict(face=(0.85, -0.40, 0.35)),
          27: dict(grip=(0.02, -0.25, 0.85), shaft=(0.60, 0.35, 0.72), face=(0.30, -0.90, 0.30)),
          33: dict(grip=(0.0, -0.24, 0.88), shaft=(0.60, 0.35, 0.72), face=(0.30, -0.90, 0.30))},
    add=(k(37, grip=(-0.30, -0.22, 0.72), shaft=(0.20, 0.10, -0.97), face=(0.0, -1.0, 0.0)),))   # down in front, then the guard

BATTING_FEEL = [OFF_DRIVE, SQUARE_DRIVE, BACK_FOOT_DRIVE, UPPER_CUT, LATE_DAB, STRAIGHT_LOFTED, COVER_LOFTED, ON_LOFTED,
                SQUARE_LOFTED, TRIGGER_PRESS, TRIGGER_BACK, STRIDE_FRONT, STRIDE_BACK, SWAY, SWEEP, SLOG_SWEEP]

# ---------------------------------------------------------------------------
# clips-feel, batch 3: fielding (the fielding-feel list). L / R = toward the fielder's left (+X) or right (-X). Throws
# go toward -Y, as pickup_throw; the game turns the root to the target. Each clip names its key events.
# ---------------------------------------------------------------------------
def _sp(f):
    return _run_pose(SPRINT, f % SPRINT['frames'])


THROW_COCK = dict(**rp(-0.20, 0.26, 1.00, -0.2, 0.98), **lp(0.10, -0.32, 0.84, (0.1, -0.8, -0.3)))
THROW_REL = dict(**rp(-0.18, -0.20, 1.04, -0.5, 0.85), **lp(0.22, 0.0, 0.58, (0.2, 0.3, -0.9)))
THROW_FOLLOW = dict(**rp(0.12, -0.28, 0.54, 0.6, -0.8), **lp(0.24, 0.06, 0.58, (0.1, 0.4, -0.9)))


def _throw_keys(f0, hop=True, long=False):
    """A crow-hop (or a plant) and an overarm throw toward -Y from frame f0; the release is f0 + 8 (+2 for a long
    throw). Returns (keys, release frame)."""
    up = 0.08 if long else 0.0
    keys = []
    if hop:
        keys.append(F(f0, footL=(0.06, -0.10, -40, 20, 0.06, 10), footR=(-0.06, 0.08, -70, 20, 0.08, 10), w=(0.5,),
                      crouch=(0.02,), offset=(0.0, 0.0), pelvis=(-70, 8, 0), trunk=(-10, 4, 0), look=(0.0, -10.0, 1.0),
                      **rp(-0.14, 0.04, 0.86, 0.2, 0.98), **lp(0.08, -0.22, 0.80, (0.0, -0.8, 0.5))))
    r = f0 + (10 if long else 8)
    keys += [F(f0 + 4, footR=(-0.04, 0.10, -85, 0, 0, 0), footL=(0.02, -0.26 - (0.06 if long else 0.0), -55, 0, 0, 0),
               w=(0.75,), crouch=(0.10,), offset=(0.0, 0.02), pelvis=(-85, 6, 4), trunk=(-12, -4 - (6 if long else 0), 6),
               **dict(THROW_COCK, grip=(-0.20, 0.26 + up, 1.00 + up))),
             F(r, footR=(-0.04, 0.10, -60, 35, 0, 20), w=(0.25,), crouch=(0.06,), offset=(0.0, -0.06),
               pelvis=(-30, 10, 0), trunk=(20, 10, -4), **dict(THROW_REL, grip=(-0.18, -0.20, 1.04 + up))),
             F(r + 5, footR=(-0.08, -0.12, -20, 20, 0.06, 10), w=(0.15,), crouch=(0.10,), offset=(0.0, -0.10),
               pelvis=(-5, 18, 0), trunk=(12, 18, 0), look=(0.0, -8.0, 0.5), ears=(0, 20, 0, 20), **THROW_FOLLOW)]
    return keys, r


def _field(name, frames, events, notes, keys, **over):
    d = dict(name=name, sport='cricket', frames=frames, face='focus', prop='none', events=events, notes=notes,
             keys=sorted(keys, key=lambda kk: kk['f']))
    d.update(over)
    return d


# 1. the first step from the ready crouch: a drop step toward the ball's side, then the run
def _field_start(side):
    sx = 1 if side == 'L' else -1
    return _field('field_start_' + side, 14, dict(push=4),
        'First step from the ready crouch to his %s: the near foot drops back and opens toward the ball, the far foot '
        'pushes (events.push), two driving steps; the root turns 90 degrees with him. Ends at sprint frame 0.'
        % ('left' if sx > 0 else 'right'),
        [F(0, FREADY), F(2, FREADY, crouch=(0.15,), w=(0.5 - 0.2 * sx,), offset=(sx * 0.03, 0.0)),
         F(4, FREADY, footL=(0.18 + 0.04 * sx, -0.02, 15 + 40 * sx, 0, 0, 0), footR=(-0.18 + 0.04 * sx, -0.06, -15 + 40 * sx, 30, 0, 15),
           w=(0.5 + 0.3 * sx,), crouch=(0.15,), pelvis=(sx * 40, 30, 0), trunk=(sx * 10, 16, 0), look=(sx * 3.0, -2.0, 0.4),
           root=(0, 0, sx * 20)),
         F(8, _sp(6), root=(0, 0, sx * 70)), F(13, _sp(0), root=(0, 0, sx * 90))],
        root_yaw_deg=sx * 90, speed=SPRINT['speed'])


# 2. a sharp plant and turn at speed
def _plant_turn(side):
    sx = 1 if side == 'L' else -1
    return _field('field_plant_turn_' + side, 16, dict(plant=4),
        'A sharp plant and turn at speed to his %s: the outside foot plants wide, the body leans in (events.plant), '
        'the hips swing round 90 degrees and he drives off. Starts and ends at sprint frame 0.' % ('left' if sx > 0 else 'right'),
        [F(0, _sp(0)), F(4, footL=(0.08 - 0.08 * sx, -0.10, -20 * sx, 0, 0, 0), footR=(-0.08 - 0.08 * sx, 0.10, -20 * sx, 30, 0.03, 15),
                         w=(0.5 + 0.4 * sx,), crouch=(0.13,), offset=(-sx * 0.03, 0.0), pelvis=(sx * 20, 24, sx * 14),
                         trunk=(sx * 10, 14, sx * 8), look=(sx * 3.0, -2.0, 0.6), root=(0, 0, 0)),
         F(8, _sp(3), root=(0, 0, sx * 60)), F(15, _sp(0), root=(0, 0, sx * 90))],
        root_yaw_deg=sx * 90, speed=SPRINT['speed'])


# 3. the full-length dive to stop a ground ball: the paws low at the ball at full stretch
def _dive_stop(side):
    base = dive_clip('dive_stop_' + side, 1 if side == 'L' else -1, False)
    sx = 1 if side == 'L' else -1
    for kk in base['keys']:   # the dive's own stretch, the paws lower at the ball (0.20 m: in reach at full stretch)
        if kk['f'] in (8, 11, 16, 28):
            if sx < 0:   # diving right: the right paw leads, low at the ball
                kk['grip'] = (kk['grip'][0], kk['grip'][1], 0.20)
            else:        # diving left: the left paw leads
                kk['free'] = (kk['free'][0], kk['free'][1], 0.20)
    base['events'] = dict(launch=8, contact=11, land=16, getUp=28, recover=40)
    base['notes'] = ('Full-length dive to stop a ground ball to his %s: launch (events.launch), the paws low at the ball '
                     'at full stretch (events.contact, 0.37 s), land and slide (events.land), up to the knees '
                     '(events.getUp) and stand (events.recover).' % ('left' if sx > 0 else 'right'))
    return base


# 4. the dive stop, then a throw from the knees (the release about 1.4 s after the contact)
def _dive_stop_throw(side):
    d = _dive_stop(side)
    sx = 1 if side == 'L' else -1
    keys = [kk for kk in d['keys'] if kk['f'] <= 16]
    keys += [F(26, footL=(0.10, 0.04, 15, 15, 0.0, 8), footR=(-0.10, 0.08, -15, 15, 0.0, 8), w=(0.5,), crouch=(0.14,),
               offset=(sx * 0.16, 0.0), pelvis=(0, 6, -sx * 20), trunk=(0, 10, -sx * 6), look=(0.0, -6.0, 0.6), **HUG),
             F(36, footL=(0.10, 0.04, 15, 15, 0.0, 8), footR=(-0.10, 0.10, -15, 15, 0.0, 8), crouch=(0.14,),
               offset=(0.0, 0.0), pelvis=(-60, 2, 0), trunk=(-10, 0, 0), look=(0.0, -10.0, 0.8), **HUG),
             F(46, crouch=(0.14,), pelvis=(-80, 0, 4), trunk=(-14, -6, 6), **THROW_COCK),
             F(53, crouch=(0.14,), pelvis=(-20, 8, 0), trunk=(20, 10, -4), **THROW_REL),
             F(58, crouch=(0.13,), pelvis=(-5, 14, 0), trunk=(12, 16, 0), **THROW_FOLLOW),
             F(70, FREADY, crouch=(0.10,)), F(77, STANDF)]
    return _field('dive_stop_throw_' + side, 78, dict(launch=8, contact=11, land=16, release=53),
        'Dive stop to his %s, then the throw from the knees: up onto the knees with the ball, the upper body turns '
        'and throws overarm (events.release, 1.4 s after events.contact), then up.' % ('left' if sx > 0 else 'right'), keys)


# 5. the slide at the rope, then up and a crow-hop throw
_st, _st_rel = _throw_keys(34, hop=True, long=True)
SLIDE_STOP_THROW = _field('slide_stop_throw', 60, dict(slide=5, sweep=13, release=_st_rel),
    'Feet-first slide at the rope (events.slide), the right paw sweeps the ball back (events.sweep), straight up '
    'with it, a crow-hop and a long throw (events.release).',
    [kk for kk in SLIDE['keys'] if kk['f'] <= 20]
    + [F(27, footL=(0.10, -0.10, 10, 30, 0.0, 15), footR=(-0.10, -0.14, -10, 0, 0.0, 0), crouch=(0.14,),
         offset=(0.0, 0.06), pelvis=(0, 20, 10), trunk=(0, 14, 0), look=(0.0, -6.0, 0.6), **HUG)]
    + _st + [F(59, STANDF)])


# 6. the attack: a one-handed pick-up on the run and a side-arm throw (the release 0.55 s after the gather)
def _attack(side):
    sx = 1 if side == 'L' else -1
    gx = 0.12 if sx > 0 else -0.32
    return _field('attack_pickup_throw_' + side, 36, dict(gather=8, release=24),
        'Attacking the ball on the run, to his %s: a one-handed pick-up beside the front foot (events.gather), two '
        'quick steps turning side-on, a side-arm throw (events.release, 0.55 s after the gather), the follow-through.'
        % ('left' if sx > 0 else 'right'),
        [F(0, _sp(0)), F(4, _sp(4)),
         F(8, footL=(0.10, -0.24, 6, 0, 0, 0), footR=(-0.08, 0.12, -6, 30, 0.04, 15), w=(0.25,), crouch=(0.16,),
           offset=(0.0, -0.06), pelvis=(sx * 10, 42, 0), trunk=(sx * 6, 20, 0), look=(gx, -0.6, 0.0),
           **rp(gx, -0.36, 0.06, -0.2, -0.98), **lp(0.24, -0.10, 0.40, (0.1, -0.4, -0.9))),
         F(13, footL=(0.04, -0.18, -40, 0, 0, 0), footR=(-0.08, 0.10, -70, 20, 0.04, 10), w=(0.6,), crouch=(0.10,),
           offset=(0.0, 0.0), pelvis=(-60, 18, 0), trunk=(-8, 10, 0), look=(0.0, -10.0, 0.8),
           **rp(-0.28, 0.10, 0.72, 0.3, 0.9), **lp(0.16, -0.26, 0.70, (0.0, -0.8, 0.4))),
         F(19, footR=(-0.06, 0.10, -85, 0, 0, 0), footL=(0.02, -0.26, -55, 0, 0, 0), w=(0.75,), crouch=(0.10,),
           pelvis=(-85, 10, 6), trunk=(-14, 2, 8), **rp(-0.42, 0.20, 0.78, 0.2, 0.9), **lp(0.12, -0.30, 0.70, (0.1, -0.8, -0.3))),
         F(24, footR=(-0.04, 0.10, -60, 35, 0, 20), w=(0.25,), crouch=(0.08,), offset=(0.0, -0.06), pelvis=(-30, 14, 0),
           trunk=(20, 12, -6), **rp(-0.22, -0.40, 0.80, -0.6, 0.6), **lp(0.24, 0.0, 0.56, (0.2, 0.3, -0.9))),
         F(29, footR=(-0.08, -0.12, -20, 20, 0.06, 10), w=(0.15,), crouch=(0.10,), offset=(0.0, -0.10), pelvis=(-5, 18, 0),
           trunk=(12, 18, 0), look=(0.0, -8.0, 0.5), **THROW_FOLLOW),
         F(35, FREADY, crouch=(0.08,))])


# 7. the underarm flick near the stumps (the release 0.35 s after the gather)
UNDERARM_FLICK = _field('underarm_flick', 26, dict(gather=6, release=16),
    'Underarm flick at the stumps, on the run within 12 m: the pick-up beside the front foot (events.gather), the '
    'paw swings through low and flicks the ball underarm at the stumps (events.release, 0.35 s later), then on.',
    [F(0, _sp(0)),
     F(6, footL=(0.10, -0.24, 6, 0, 0, 0), footR=(-0.08, 0.12, -6, 30, 0.04, 15), w=(0.25,), crouch=(0.16,),
       offset=(0.0, -0.06), pelvis=(0, 42, 0), trunk=(0, 20, 0), look=(-0.1, -0.6, 0.0),
       **rp(-0.20, -0.36, 0.06, -0.2, -0.98), **lp(0.24, -0.10, 0.40, (0.1, -0.4, -0.9))),
     F(11, footL=(0.08, -0.16, 6, 0, 0, 0), footR=(-0.08, 0.10, -6, 20, 0.02, 10), w=(0.5,), crouch=(0.14,),
       pelvis=(0, 30, 0), trunk=(0, 16, 0), look=(0.0, -6.0, 0.2), **rp(-0.24, 0.10, 0.26, -0.3, -0.9),
       **lp(0.24, -0.20, 0.50, (0.1, -0.4, -0.9))),
     F(16, crouch=(0.12,), pelvis=(0, 24, 0), trunk=(0, 12, 0), **rp(-0.20, -0.40, 0.46, -0.9, 0.3),
       **lp(0.24, -0.10, 0.52, (0.1, -0.4, -0.9))),
     F(21, _sp(4)), F(25, _sp(0))], speed=SPRINT['speed'])


# 8. the long barrier: down on a knee side-on behind a hard ball, gather, up, throw (the release 1.25 s after)
_lb, _lb_rel = _throw_keys(40, hop=True)
LONG_BARRIER = _field('long_barrier', 56, dict(gather=10, release=_lb_rel),
    'Long barrier: side-on behind a hard-hit ball, down on the right knee with the leg along the ground as a barrier, '
    'the paws together in front (events.gather), up, a crow-hop and the throw (events.release).',
    [F(0, FREADY),
     F(6, footL=(0.20, -0.10, 40, 0, 0, 0), footR=(-0.14, 0.12, -80, 55, 0, 28), w=(0.5,), crouch=(0.13,),
       pelvis=(-40, 26, 0), trunk=(30, 18, 0), look=(0.0, -1.0, 0.0), **rp(-0.04, -0.32, 0.14, -0.2, -0.98),
       **lp(0.10, -0.32, 0.14, (0.0, -0.2, -0.98))),
     F(10, footL=(0.20, -0.10, 40, 0, 0, 0), footR=(-0.14, 0.12, -80, 58, 0, 30), crouch=(0.135,), pelvis=(-40, 28, 0),
       trunk=(30, 20, 0), **rp(-0.04, -0.30, 0.13, -0.2, -0.98), **lp(0.10, -0.30, 0.13, (0.0, -0.2, -0.98))),
     F(16, crouch=(0.16,), pelvis=(-40, 20, 0), trunk=(20, 12, 0), **HUG),
     F(28, FREADY, crouch=(0.10,), pelvis=(-30, 12, 0), **HUG)] + _lb + [F(55, STANDF)])


# 9. the turn and throw: scoop a ball running away, plant, turn, throw (the release about 1.0 s after the gather)
_tp, _tp_rel = _throw_keys(20, hop=False)
TURN_PICKUP_THROW = _field('turn_pickup_throw', 44, dict(gather=6, release=_tp_rel), (
    'Chasing a ball running away: the scoop on the run (events.gather), plant, turn back 180 degrees, the throw '
    '(events.release). The root turns with him.'),
    [F(0, _sp(0)),
     F(6, footL=(0.10, -0.24, 6, 0, 0, 0), footR=(-0.08, 0.12, -6, 30, 0.04, 15), w=(0.25,), crouch=(0.17,),
       offset=(0.0, -0.06), pelvis=(0, 46, 0), trunk=(0, 22, 0), look=(-0.1, -0.5, 0.0),
       **rp(-0.14, -0.38, 0.05, -0.2, -0.98), **lp(0.06, -0.38, 0.05, (0.0, -0.2, -0.98))),
     F(11, footL=(0.08, -0.20, 20, 0, 0, 0), footR=(-0.08, 0.04, -40, 30, 0, 15), w=(0.4,), crouch=(0.12,),
       pelvis=(40, 18, 0), trunk=(20, 10, 0), look=(1.5, 1.0, 0.8), root=(0, 0, 0), **HUG),
     F(16, root=(0, 0, 150), **HUG)] + [dict(kk, root=(0, 0, 180)) for kk in _tp] + [F(43, STANDF, root=(0, 0, 180))],
    root_yaw_deg=180)


# 10. the long throw from the deep with a big crow-hop
_cl, _cl_rel = _throw_keys(6, hop=True, long=True)
CROW_HOP_LONG = _field('crow_hop_long', 36, dict(release=_cl_rel),
    'The long throw from the deep: ball in both paws, a big crow-hop, the arm right back and high, a full throw with '
    'the body (events.release), a long follow-through.',
    [F(0, STANDF, **HUG), F(3, STANDF, crouch=(0.08,), **HUG)] + _cl + [F(35, STANDF)])

# 11. the calm return to the keeper
RETURN_LOB = _field('return_lob', 28, dict(release=14),
    'A calm return to the keeper, no run on: a step, an easy overarm lob (events.release), back to a stand.',
    [F(0, STANDF, **HUG), F(6, STANDF, footL=(0.06, -0.14, -20, 0, 0, 0), pelvis=(-40, 6, 0), trunk=(-6, 2, 0),
       **dict(THROW_COCK, grip=(-0.18, 0.16, 0.92))),
     F(14, STANDF, footL=(0.06, -0.14, -20, 0, 0, 0), w=(0.4,), pelvis=(-10, 8, 0), trunk=(8, 6, 0),
       **dict(THROW_REL, grip=(-0.16, -0.22, 0.98))),
     F(20, STANDF, **THROW_FOLLOW), F(27, STANDF)])

# 12. the keeper's sprint to the stumps, ending set over the bails
KEEP_SET = dict(STANDF, footL=(0.16, 0.0, 25, 10, 0, 5), footR=(-0.16, 0.0, -25, 10, 0, 5), crouch=(0.12,),
                pelvis=(0, 24, 0), trunk=(0, 12, 0), look=(0.0, -10.0, 0.6), **rp(-0.06, -0.26, 0.40, -0.4, -0.9),
                **lp(0.06, -0.26, 0.40, (0.0, -0.4, -0.9)))
KEEPER_RUN_STUMPS = _field('keeper_run_stumps', 30, dict(arrive=24),
    'The keeper to the stumps for a throw: up out of the squat, three quick strides, set just behind the stumps '
    '(events.arrive), gloves together over the bails.',
    [F(0, KEEP_BACK), F(4, _sp(6)), F(8, _sp(0)), F(12, _sp(6)), F(16, _sp(0)), F(21, KEEP_SET, crouch=(0.08,)),
     F(24, KEEP_SET), F(29, KEEP_SET)], speed=SPRINT['speed'])


# 13 and 14. the take and break at the stumps, the keeper or the bowler
def _take_break(who, side):
    sx = 1 if side == 'L' else -1
    base = KEEP_SET if who == 'keeper' else dict(STANDF, crouch=(0.07,), pelvis=(0, 14, 0), trunk=(0, 8, 0))
    z = 0.40 if who == 'keeper' else 0.56
    return _field('%s_take_break_%s' % (who, side), 26, {'take': 8, 'break': 12},
        'The %s takes a throw to his %s over the stumps (events.take) and sweeps the gloves down onto the bails '
        '(events.break, 0.13 s later), then up.' % (who, 'left' if sx > 0 else 'right'),
        [F(0, base), F(5, base, look=(sx * 1.0, -2.0, 0.7), **rp(sx * 0.22 - 0.06, -0.30, z + 0.12, -0.9, 0.3),
                         **lp(sx * 0.22 + 0.06, -0.30, z + 0.12, (0.0, -0.9, 0.3))),
         F(8, base, crouch=(base['crouch'][0] + 0.02,), **rp(sx * 0.24 - 0.06, -0.28, z + 0.10, -0.9, 0.3),
           **lp(sx * 0.24 + 0.06, -0.28, z + 0.10, (0.0, -0.9, 0.3))),
         F(12, base, crouch=(base['crouch'][0] + 0.05,), pelvis=(0, 30, 0), look=(0.0, -0.6, 0.0),
           **rp(-0.06, -0.36, z - 0.16, -0.3, -0.95), **lp(0.06, -0.36, z - 0.16, (0.0, -0.3, -0.95))),
         F(18, base, **HUG), F(25, STANDF, **HUG)])


# 15. the watcher: an idle that turns the head and the body with the play
FIELD_WATCH = dict(name='field_watch', sport='cricket', frames=72, loop=True, face='focus', prop='none',
    notes='Watching the play: a relaxed stand, the head and then the body turn with the ball, left and back.',
    keys=[F(0, STANDF), F(18, STANDF, pelvis=(10, 4, 0), trunk=(12, 2, 0), look=(4.0, -6.0, 1.0)),
          F(36, STANDF, pelvis=(0, 4, 0), trunk=(0, 2, 0), look=(0.0, -10.0, 1.0)),
          F(54, STANDF, pelvis=(-10, 4, 0), trunk=(-12, 2, 0), look=(-4.0, -6.0, 1.0)), F(71, STANDF)])

FIELDING_FEEL = ([_field_start('L'), _field_start('R'), _plant_turn('L'), _plant_turn('R'), _dive_stop('L'), _dive_stop('R'),
                  _dive_stop_throw('L'), _dive_stop_throw('R'), SLIDE_STOP_THROW, _attack('L'), _attack('R'),
                  UNDERARM_FLICK, LONG_BARRIER, TURN_PICKUP_THROW, CROW_HOP_LONG, RETURN_LOB, KEEPER_RUN_STUMPS,
                  _take_break('keeper', 'L'), _take_break('keeper', 'R'), _take_break('bowler', 'L'),
                  _take_break('bowler', 'R'), FIELD_WATCH])

BATTING = [FORWARD_DEFENCE, BACK_DEFENCE, STRAIGHT_DRIVE, ON_DRIVE, FLICK, LEG_GLANCE, SQUARE_CUT, LATE_CUT, PULL,
           HOOK, BACK_FOOT_PUNCH, SLOG, LEAVE]

CLIPS = [READY_LOOP, SPLIT_STEP, FOREHAND, BACKHAND, BACKHAND_SLICE, VOLLEY_FH, VOLLEY_BH, SERVE, SMASH, FH_LOW, BH_LOW,
         SHUFFLE_L, SHUFFLE_R, BAT_STANCE,
         COVER_DRIVE] + BATTING + LOCOMOTION + TENNIS_GAITS + BOWLING + FIELDING + RUNNING_FEEL + BATTING_FEEL + FIELDING_FEEL

# ---------------------------------------------------------------------------
# Re-authored values. key_report.py (WRITE=1) projects every key the solver had to clamp onto the
# nearest pose Scout can reach (racquet or bat grip, shaft and face; free-paw targets beyond reach).
# Those values live in scout_clips_tuned.json and
# override the authored ones here, so this file keeps the coaching intent and the JSON keeps the fit.
# ---------------------------------------------------------------------------
import json as _json
import os as _os

TUNED_PATH = _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), 'scout_clips_tuned.json')


def apply_tuned(clips, path=TUNED_PATH):
    if not _os.path.exists(path):
        return clips
    tuned = _json.load(open(path))
    for clip in clips:
        t = tuned.get(clip['name'], {})
        byf = {k['f']: k for k in clip['keys']}
        for fs, vals in sorted(t.items(), key=lambda x: int(x[0].lstrip('+'))):
            f = int(fs.lstrip('+'))
            if fs.startswith('+'):   # a key added by clear_keys.py where the bat passed through the body between keys
                if f not in byf:
                    byf[f] = dict({kk: tuple(v) for kk, v in vals.items()}, f=f)
                    clip['keys'].append(byf[f])
            elif f in byf:   # only authored keys are re-authored; in-between frames follow the smoothed solve
                byf[f].update({kk: tuple(v) for kk, v in vals.items()})
        clip['keys'].sort(key=lambda k: k['f'])
    return clips


if not _os.environ.get('SCOUT_NO_TUNED'):   # SCOUT_NO_TUNED=1: the authored keys only (for re-authoring tools)
    apply_tuned(CLIPS)
