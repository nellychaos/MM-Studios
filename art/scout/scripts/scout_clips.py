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

NET_READY = dict(READY, crouch=(0.09,), pelvis=(0, 9, 0), trunk=(0, 11, 0), grip=(-0.06, -0.30, 0.70),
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
BAT_TOE_REST = (-0.24, 0.12, 0.02)
STANCE = dict(footL=(-0.10, -0.17, -80, 0, 0, 0), footR=(-0.10, 0.19, -95, 0, 0, 0), w=(0.5,), crouch=(0.085,),
              offset=(0.0, 0.0), pelvis=(-90, 14, 0), trunk=(15, 14, 0), look=(0.0, -12.0, 0.9), tilt=(0,),
              grip=(-0.16, 0.02, 0.73), shaft=(-0.26, 0.26, -0.93), face=(0.0, -1.0, 0.0), pole=(-0.5, 0.5, -0.6),
              two=(-0.09, 1.0), freePole=(0.2, -0.6, -0.6), ears=(0, -4, 0, -4))

BAT_STANCE = dict(
    name='bat_stance', sport='cricket', frames=48, loop=True, face='focus', prop='bat',
    notes='Side-on guard: feet either side of the crease line, knees flexed, head level and turned fully to the '
          'bowler, bat tapped behind the back toe, both paws on the handle (left paw on top).',
    keys=[
        k(0, STANCE),
        k(10, grip=(-0.16, 0.02, 0.765), shaft=(-0.25, 0.26, -0.93), crouch=(0.09,)),
        k(16, STANCE),
        k(30, w=(0.48,), crouch=(0.08,)),
        k(40, grip=(-0.16, 0.02, 0.755), shaft=(-0.255, 0.26, -0.93)),
        k(46, STANCE),
    ])

CD_C = (-0.30, -0.60, 0.12)
CD_GRIP, CD_SHAFT = grip_from_contact(CD_C, (-0.10, -0.15, -0.98), 0.50)

COVER_DRIVE = dict(
    name='cover_drive', sport='cricket', frames=40, contact=24, face='focus', prop='bat',
    notes='Front-foot cover drive. High backlift with the face open, the front foot strides late to the pitch of '
          'the ball (front ankle inside the line), head over the front knee, high front elbow, contact under the '
          'eyes beside the front pad, the bat face to cover, hands through to a high finish, back toe drags. '
          'The stride is a small lunge-hop for a rabbit (0.30 m legs).',
    chain=dict(window=(14, 28), lead=dict(pelvis=2.0, trunk=1.0)),
    keys=[
        k(0, STANCE),
        k(5, STANCE, footR=(-0.11, 0.19, -95, 0, 0, 0)),
        k(11, grip=(-0.12, 0.08, 0.80), shaft=(-0.25, 0.55, 0.80), face=(-0.9, -0.1, 0.3), pole=(-0.6, 0.3, -0.4),
          pelvis=(-95, 12, -2), trunk=(10, 12, -4), look=(-0.1, -6.0, 0.6)),
        k(15, footL=(-0.16, -0.29, -65, 0, 0.05, 0), w=(0.6,), crouch=(0.10,),
          grip=(-0.06, 0.10, 0.92), shaft=(-0.15, 0.45, 0.88), face=(-0.95, 0.0, 0.2), look=(-0.25, -1.5, 0.3)),
        k(20, footL=(-0.18, -0.34, -50, 0, 0, 0), w=(0.32,), crouch=(0.13,), offset=(-0.02, -0.04),
          pelvis=(-72, 10, 0), trunk=(0, 14, 0), grip=(-0.14, -0.20, 0.82), shaft=(-0.10, 0.20, 0.97),
          face=(-0.80, -0.55, 0.0), look=(-0.30, -0.65, 0.15)),
        k(24, footR=(-0.11, 0.15, -95, 30, 0, 15), w=(0.24,), crouch=(0.135,), offset=(-0.03, -0.05),
          pelvis=(-60, 11, 0), trunk=(-8, 16, 4), look=CD_C, grip=CD_GRIP, shaft=CD_SHAFT,
          face=(-0.60, -0.80, 0.0), pole=(-0.5, 0.4, -0.7)),
        k(29, w=(0.2,), crouch=(0.12,), pelvis=(-48, 9, 0), trunk=(4, 13, 2), grip=(-0.30, -0.58, 0.80),
          shaft=(-0.50, -0.55, 0.67), face=(-0.30, 0.60, -0.70), look=(-0.9, -3.0, 0.3)),
        k(35, w=(0.22,), crouch=(0.11,), pelvis=(-40, 7, 0), trunk=(10, 10, 0), grip=(-0.12, -0.40, 1.02),
          shaft=(0.35, 0.45, 0.82), face=(0.80, -0.60, 0.0), footR=(-0.12, 0.09, -95, 45, 0, 25)),
        k(39, w=(0.24,), crouch=(0.11,), pelvis=(-40, 7, 0), trunk=(10, 10, 0), grip=(-0.12, -0.40, 1.03),
          shaft=(0.35, 0.45, 0.82), face=(0.80, -0.60, 0.0)),
    ])

CLIPS = [READY_LOOP, SPLIT_STEP, FOREHAND, BACKHAND, BACKHAND_SLICE, VOLLEY_FH, VOLLEY_BH, SERVE, SMASH, BAT_STANCE, COVER_DRIVE]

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
        for fs, vals in sorted(t.items(), key=lambda x: int(x[0])):
            f = int(fs)
            if f in byf:   # only authored keys are re-authored; in-between frames follow the smoothed solve
                byf[f].update({kk: tuple(v) for kk, v in vals.items()})
        clip['keys'].sort(key=lambda k: k['f'])
    return clips


apply_tuned(CLIPS)
