"""Scout hero model: every number in one place.

Units: metres. Blender Z up, Scout faces -Y, Scout's left is +X.
Heights come from refs/scout-official-silhouette.png at 2.0 mm per px (820 px = 1.64 m).
"""
import math

SCALE = 1.0  # change this one number to resize Scout (1.0 = 1.64 m to the ear tips)

# ---------------------------------------------------------------------------
# Core loft: body + neck + head. Control rows: (z, rx half width, yf front, yb back, yc centre shift)
# ---------------------------------------------------------------------------
CORE_ROWS = [
    # v4 (2026-10-21). v3 filled the neck but also widened the seat and the mid torso: the body read as an
    # hourglass, the arms sank into the sides (no shoulder) and it sat too bottom-heavy. v4 keeps the softer
    # neck and cheeks, makes the bottom a little narrower and shallower (more upright, less pear), and
    # brings the mid torso back toward v2 so the arms and the sloped shoulders read again.
    (0.150, 0.214, 0.160, 0.176, 0.004),
    (0.190, 0.245, 0.190, 0.205, 0.002),
    (0.250, 0.262, 0.212, 0.214, 0.000),
    (0.320, 0.274, 0.226, 0.214, -0.003),
    (0.380, 0.276, 0.230, 0.208, -0.004),
    (0.450, 0.268, 0.224, 0.198, -0.003),
    (0.550, 0.250, 0.208, 0.186, 0.000),
    (0.650, 0.220, 0.186, 0.170, 0.003),
    (0.750, 0.196, 0.164, 0.157, 0.004),
    (0.850, 0.181, 0.146, 0.150, 0.004),   # a slightly fuller shoulder line
    (0.915, 0.160, 0.140, 0.150, 0.002),
    (0.955, 0.153, 0.138, 0.150, -0.001),
    (0.990, 0.168, 0.148, 0.154, -0.005),
    (1.030, 0.186, 0.157, 0.158, -0.010),
    (1.062, 0.191, 0.160, 0.158, -0.012),
    (1.100, 0.186, 0.160, 0.160, -0.013),
    (1.150, 0.171, 0.151, 0.156, -0.012),
    (1.200, 0.150, 0.136, 0.142, -0.008),
    (1.240, 0.130, 0.118, 0.124, -0.004),
    (1.268, 0.112, 0.100, 0.106, 0.000),
]
CORE_RING_Z = [0.150, 0.190, 0.240, 0.300, 0.360, 0.420, 0.480, 0.540, 0.600, 0.655, 0.705,
               0.750, 0.792, 0.832, 0.872, 0.910, 0.940, 0.962, 0.985, 1.010, 1.035, 1.060,
               1.085, 1.110, 1.135, 1.160, 1.185, 1.210, 1.232, 1.252, 1.268]
SUPER_N = 2.25           # superellipse exponent of the cross-section (2 = ellipse)
BOTTOM_DOME = 0.090      # how far the seat cap bulges below the last ring
TOP_DOME = 0.040         # head top cap bulge
ARM_HOLE_RING = 13       # index in CORE_RING_Z of the ring at the middle of the shoulder hole (0.832)

# Face shaping on the core (bumps added on top of the loft)
CHEEK = dict(z=1.045, zw=0.050, ang=58.0, angw=30.0, amp=0.007)   # v3: softer cheeks   # cheek puffs, front-sides
MUZZLE = dict(z=1.045, zw=0.045, ang=0.0, angw=34.0, amp=0.014)   # muzzle, front
BROW = dict(z=1.120, zw=0.030, ang=28.0, angw=14.0, amp=0.0)   # soft eye sockets

# ---------------------------------------------------------------------------
# Arms (left side, +X; the right side mirrors). Centre-line control points and radii.
# ---------------------------------------------------------------------------
ARM_PATH = [  # (point, radius_forward, radius_side). v3: the arm is 2 cm longer and the paw smaller
    ((0.180, 0.000, 0.834), 0.064, 0.046),   # at the shoulder hole (v4: a little wider: a shoulder corner)
    ((0.198, -0.008, 0.790), 0.059, 0.053),
    ((0.214, -0.016, 0.750), 0.055, 0.051),
    ((0.230, -0.025, 0.706), 0.052, 0.049),
    ((0.242, -0.034, 0.667), 0.050, 0.048),   # elbow loops
    ((0.258, -0.045, 0.630), 0.048, 0.047),
    ((0.274, -0.058, 0.594), 0.046, 0.045),   # wrist
    ((0.292, -0.073, 0.558), 0.049, 0.049),   # paw
    ((0.306, -0.088, 0.523), 0.054, 0.053),
    ((0.313, -0.100, 0.491), 0.051, 0.050),
]
ARM_TIP = (0.315, -0.110, 0.458)

SHOULDER = (0.136, 0.000, 0.852)
ELBOW = (0.212, -0.019, 0.729)   # mid-arm (v3 arm 2 cm longer)
FOREARM_MID = (0.244, -0.039, 0.660)
WRIST = (0.274, -0.058, 0.594)
PAW_CENTRE = (0.304, -0.088, 0.522)
PAW_TIP = ARM_TIP

# ---------------------------------------------------------------------------
# Legs and feet (left side)
# ---------------------------------------------------------------------------
FOOT_YAW = math.radians(40.0)   # turned out
HIP = (0.110, 0.000, 0.360)
KNEE = (0.140, -0.020, 0.190)
ANKLE = (0.162, 0.012, 0.068)
FOOT_LEN = 0.215                 # heel to toe
FOOT_BALL = 0.125                # ankle to ball of the foot, along the foot
TOE_TIP = 0.175

# ---------------------------------------------------------------------------
# Ears (left; right mirrors). s runs from the base (0) to the tip (EAR_LEN).
# ---------------------------------------------------------------------------
EAR_BASE = (0.087, 0.014, 1.266)
EAR_LEN = 0.360
EAR_SPLAY = math.radians(15.0)   # outward lean in the bind pose
EAR_BACK = math.radians(9.0)     # backward lean
EAR_YAW = math.radians(30.0)     # front face turned outward
EAR_S = [-0.056, -0.022, 0.000, 0.024, 0.056, 0.094, 0.139, 0.183, 0.228, 0.272, 0.313, 0.346, 0.373]
EAR_W = [(-0.056, 0.042), (0.000, 0.055), (0.028, 0.070), (0.067, 0.081), (0.111, 0.083), (0.167, 0.078),
         (0.222, 0.070), (0.278, 0.057), (0.322, 0.042), (0.355, 0.028), (0.383, 0.013)]
EAR_T = [(-0.056, 0.020), (0.000, 0.020), (0.089, 0.015), (0.222, 0.012), (0.333, 0.010), (0.383, 0.008)]
EAR_CUP = [(-0.056, 0.000), (0.022, 0.002), (0.089, 0.012), (0.222, 0.013), (0.322, 0.008), (0.383, 0.000)]
EAR_BONE_S = [0.0, 0.133, 0.266, 0.397]   # ear0 head, ear1 head, ear2 head, ear3 head (tip)

# ---------------------------------------------------------------------------
# Tail
# ---------------------------------------------------------------------------
TAIL_C = (0.0, 0.222, 0.268)   # v4: sits on the shallower seat
TAIL_R = (0.060, 0.050, 0.056)

# ---------------------------------------------------------------------------
# Face (game mode). 2D layout in the front plane: x across, z up.
# ---------------------------------------------------------------------------
EYE = dict(x=0.076, z=1.114, w=0.044, h=0.063)
NOSE = dict(z=1.066, w=0.030, h=0.017)
MOUTH = dict(z=1.036, w=0.050)
FACE_OFFSET = 0.0016

# ---------------------------------------------------------------------------
# Colours (sRGB hex)
# ---------------------------------------------------------------------------
COL = dict(
    fur='#FF5408', fur_shade='#D23F00', fur_deep='#A83000', inner='#FF7E40',
    dark='#0A0805', catch='#F2EBE8', outline='#5A1D00', rim='#FFB48A',
    frame='#F2EBE8', strings='#C2BAB8', grip='#2E2421', wood='#E8D3A0', bat_grip='#2E2421',
    snow='#F2EBE8', brown='#0A0805',
)
PALETTE_ORDER = ['fur', 'inner', 'dark', 'catch', 'frame', 'strings', 'grip', 'wood', 'fur_shade', 'outline']

# The cricket bat is scaled about the grip centre (hand_R_prop). At 1.0 it is 0.885 m (an adult bat): too long for
# Scout, whose crouched shoulders are at 0.73 m; the toe could not rest by his back foot with the paws at his hip.
# At 0.68 it is 0.60 m, a junior size (Nelson 2026-10-26: the toe of the bat on the toes, the hands by the front
# thigh). The Sixes kit bat (smash/kit3d.js buildBat) must use the same scale.
BAT_SCALE = 0.68

