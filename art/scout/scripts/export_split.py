"""Per-game clip files: scout_clips_tennis.glb (Smash) and scout_clips_cricket.glb (Sixes).

Run after build_scout.py:  Blender -b --python export_split.py
Each file holds the skeleton and the clips for one game (plus the clips marked 'both', the clips whose `games`
list names the game, and idle), no mesh.
scout_clips.glb (all clips) stays for tools and the viewer. The glTF exporter writes every action in the file,
so this opens the saved scout.blend, removes the other game's actions and exports; the .blend is not saved.
"""
import os
import json
import bpy

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLEND = os.path.join(ART, 'scout.blend')
meta = json.load(open(os.path.join(ART, 'scout_anims.json')))['clips']
sizes = {}
for sport in ('tennis', 'cricket'):
    bpy.ops.wm.open_mainfile(filepath=BLEND)
    rig = bpy.data.objects['Scout_Rig']
    keep = {n for n, c in meta.items() if c.get('sport') in (sport, 'both') or sport in c.get('games', []) or n == 'idle'}
    for a in list(bpy.data.actions):
        if a.name in meta and a.name not in keep:
            bpy.data.actions.remove(a)
    rig.animation_data.action = None
    for pb in rig.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.scale = (1, 1, 1)
    bpy.ops.object.select_all(action='DESELECT')
    rig.hide_set(False)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    path = os.path.join(ART, 'scout_clips_%s.glb' % sport)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
        export_skins=True, export_all_influences=False, export_def_bones=False, export_morph=False,
        export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1,
        export_optimize_animation_size=True, export_anim_single_armature=True, export_reset_pose_bones=True,
        export_rest_position_armature=True, export_extras=False, export_lights=False, export_cameras=False)
    sizes[os.path.basename(path)] = dict(bytes=os.path.getsize(path), clips=sorted(keep))
print('SPLIT_STATS', json.dumps({k: dict(bytes=v['bytes'], n=len(v['clips'])) for k, v in sizes.items()}))
# upper-body layers (call_yes, call_wait): only their chest-and-up channels stay in every Scout .glb
import subprocess, sys as _sys
subprocess.run(['python3', os.path.join(ART, 'scripts', 'strip_layers.py')], check=True)

