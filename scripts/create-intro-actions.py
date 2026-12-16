"""Run in the open Santa Blender file to build the separate rooftop intro clips."""

import bpy
import datetime
import json
import math
import os
import struct
from mathutils import Matrix, Vector


PROJECT = r"C:\Users\iarovaia\OneDrive - roth-france.fr\Bureau\SANTA\game-jam-vanilla"
OUTPUT = os.path.join(PROJECT, "static", "models", "Santa", "Santa Intro.glb")
NAMES = (
    "Intro Sitting Drinking",
    "Intro Stand Up",
    "Intro Drunk Turn Step",
    "Intro Jump Into Chimney",
)
rig = bpy.data.objects["Armature"]
scene = bpy.context.scene
original_action = rig.animation_data.action
original_action_name = original_action.name if original_action else None
original_slot = rig.animation_data.action_slot
original_frame = scene.frame_current
original_selection = list(bpy.context.selected_objects)
original_active = bpy.context.view_layer.objects.active
original_pose = {p.name: p.matrix_basis.copy() for p in rig.pose.bones}
fps = scene.render.fps / scene.render.fps_base
hips = rig.pose.bones["mixamorig:Hips"]
base_xy = hips.bone.head_local.copy()
base_xy.z = 0


def activate(action):
    rig.animation_data.action = action
    rig.animation_data.action_slot = action.slots[0]


def sample(name, frame):
    activate(bpy.data.actions[name])
    scene.frame_set(math.floor(frame), subframe=frame % 1)
    bpy.context.view_layer.update()
    return {p.name: p.matrix_basis.decompose() for p in rig.pose.bones}, hips.matrix.copy()


def heading(matrix):
    forward = matrix.to_3x3() @ Vector((0, 0, 1))
    return math.atan2(forward.x, -forward.y)


def normalized(name, frame, reference_frame, *, fixed_xy=False, fixed_height=None):
    pose, root = sample(name, frame)
    _, reference = sample(name, reference_frame)
    yaw = Matrix.Rotation(-heading(reference), 4, "Z")
    reference_xy = reference.translation.copy()
    reference_xy.z = 0
    position = root.translation.copy()
    root = yaw @ root
    root.translation = yaw.to_3x3() @ (position - reference_xy) + base_xy
    if fixed_xy:
        root.translation.x = base_xy.x
        root.translation.y = base_xy.y
    if fixed_height is not None:
        root.translation.z = fixed_height
    pose[hips.name] = (hips.bone.matrix_local.inverted() @ root).decompose()
    return pose


def blend(a, b, weight):
    return {
        name: (loc.lerp(b[name][0], weight), rot.slerp(b[name][1], weight), scale.lerp(b[name][2], weight))
        for name, (loc, rot, scale) in a.items()
    }


def smooth(value):
    value = max(0, min(1, value))
    return value * value * (3 - 2 * value)


def write_action(name, poses):
    existing = bpy.data.actions.get(name)
    if existing:
        if not existing.get("santa_intro_generated"):
            raise RuntimeError("Refusing to overwrite an existing user action: " + name)
        for track in list(rig.animation_data.nla_tracks):
            if any(strip.action == existing for strip in track.strips):
                rig.animation_data.nla_tracks.remove(track)
        bpy.data.actions.remove(existing)
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    action["santa_intro_generated"] = True
    rig.animation_data.action = action
    previous = {}
    for frame, pose in enumerate(poses, 1):
        for bone_name, (loc, rot, scale) in pose.items():
            p = rig.pose.bones[bone_name]
            rot = rot.copy()
            if bone_name in previous:
                rot.make_compatible(previous[bone_name])
            previous[bone_name] = rot.copy()
            p.location = loc
            p.rotation_quaternion = rot
            p.scale = scale
            for channel in ("location", "rotation_quaternion", "scale"):
                p.keyframe_insert(channel, frame=frame, group=bone_name)
    for layer in action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for curve in bag.fcurves:
                    for key in curve.keyframe_points:
                        key.interpolation = "LINEAR"
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    track.mute = True
    strip = track.strips.new(name, 1, action)
    strip.action_slot = action.slots[0]
    return action


def keep_intro_animations(path):
    # The exporter's action filter may reset when called from Python. Keep only the
    # four intro clips and repack their accessors, without carrying unused actions.
    with open(path, "rb") as file:
        data = file.read()
    json_size = struct.unpack_from("<I", data, 12)[0]
    gltf = json.loads(data[20:20 + json_size])
    binary = data[28 + json_size:]
    gltf["animations"] = [a for a in gltf["animations"] if a["name"] in NAMES]
    used = sorted({s[k] for a in gltf["animations"] for s in a["samplers"] for k in ("input", "output")})
    remap = {old: new for new, old in enumerate(used)}
    accessors, views, chunks = [], [], bytearray()
    inputs = {s["input"] for a in gltf["animations"] for s in a["samplers"]}
    for index in used:
        accessor = dict(gltf["accessors"][index])
        view = gltf["bufferViews"][accessor["bufferView"]]
        start = view.get("byteOffset", 0) + accessor.pop("byteOffset", 0)
        count = accessor["count"] * {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[accessor["type"]]
        values = bytearray(binary[start:start + count * 4])
        if index in inputs:
            times = list(struct.unpack("<" + "f" * count, values))
            first = times[0]
            times = [time - first for time in times]
            values = struct.pack("<" + "f" * count, *times)
            accessor["min"], accessor["max"] = [min(times)], [max(times)]
        accessor["bufferView"] = len(views)
        views.append({"buffer": 0, "byteOffset": len(chunks), "byteLength": len(values)})
        chunks.extend(values)
        accessors.append(accessor)
    for animation in gltf["animations"]:
        for sampler in animation["samplers"]:
            sampler["input"] = remap[sampler["input"]]
            sampler["output"] = remap[sampler["output"]]
    gltf["accessors"], gltf["bufferViews"] = accessors, views
    gltf["buffers"] = [{"byteLength": len(chunks)}]
    encoded = json.dumps(gltf, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    chunks.extend(b"\0" * (-len(chunks) % 4))
    with open(path, "wb") as file:
        file.write(struct.pack("<III", 0x46546C67, 2, 28 + len(encoded) + len(chunks)))
        file.write(struct.pack("<II", len(encoded), 0x4E4F534A))
        file.write(encoded)
        file.write(struct.pack("<II", len(chunks), 0x004E4942))
        file.write(chunks)


backup = os.path.join(os.path.dirname(bpy.data.filepath), "Last santa.before-intro-" + datetime.datetime.now().strftime("%Y%m%d-%H%M%S") + ".blend")
bpy.ops.wm.save_as_mainfile(filepath=backup, copy=True)

# Cut away the approach to the chair. Close the drinking cycle with a short pose blend.
idle_start, idle_end = 145, 345
idle = []
idle_first = normalized("Sitting Drinking", idle_start, idle_start, fixed_xy=True)
for frame in range(idle_start, idle_end + 1):
    pose = normalized("Sitting Drinking", frame, idle_start, fixed_xy=True)
    idle.append(blend(pose, idle_first, smooth((frame - (idle_end - 20)) / 20)))

# Reverse only the actual sit-down, then recover into the first drunken walking pose.
stand = []
seated = normalized("Sitting Drinking", 101, 101)
for i in range(7):
    stand.append(blend(idle_first, seated, smooth(i / 6)))
for i in range(1, 27):
    stand.append(normalized("Sitting Drinking", 101 - 24 * smooth(i / 26), 101))
walking_first = normalized("Drunk Walking Turn", 1, 1, fixed_xy=True)
stand_end = stand[-1]
for i in range(1, 13):
    stand.append(blend(stand_end, walking_first, smooth(i / 12)))

# The web scene controls travel and the turn towards the actual chimney.
turn = [normalized("Drunk Walking Turn", frame, 1, fixed_xy=True) for frame in range(1, 38)]

# Keep the crouch; remove airborne root travel so the scene owns the jump arc.
_, jump_root = sample("Jump Into Chimney", 1)
jump = []
for frame in range(1, 34):
    raw = normalized("Jump Into Chimney", frame, 1, fixed_xy=True)
    locked = normalized("Jump Into Chimney", frame, 1, fixed_xy=True, fixed_height=jump_root.translation.z)
    jump.append(blend(raw, locked, smooth((frame - 17) / 5)))

actions = [write_action(name, poses) for name, poses in zip(NAMES, (idle, stand, turn, jump))]

# An animation-only glTF uses the same bone names and rest transforms as Santa Animated.glb.
# No meshes or textures are duplicated, and the gameplay model remains untouched.
for obj in bpy.context.selected_objects:
    obj.select_set(False)
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
old_filters = [(item.action, item.keep) for item in scene.gltf_action_filter] if hasattr(scene, "gltf_action_filter") else []
if hasattr(scene, "gltf_action_filter"):
    scene.gltf_action_filter.clear()
    for action in bpy.data.actions:
        item = scene.gltf_action_filter.add()
        item.action = action
        item.keep = action in actions
bpy.ops.export_scene.gltf(
    filepath=OUTPUT,
    export_format="GLB",
    use_selection=True,
    export_animations=True,
    export_animation_mode="ACTIONS",
    export_action_filter=True,
    export_frame_range=False,
    export_force_sampling=True,
    export_skins=True,
    export_extras=False,
)
keep_intro_animations(OUTPUT)
if hasattr(scene, "gltf_action_filter"):
    scene.gltf_action_filter.clear()
    for action, keep in old_filters:
        item = scene.gltf_action_filter.add()
        item.action = action
        item.keep = keep
if original_action_name and original_action_name not in NAMES:
    rig.animation_data.action = original_action
    rig.animation_data.action_slot = original_slot
else:
    activate(actions[0])
for name, matrix in original_pose.items():
    rig.pose.bones[name].matrix_basis = matrix
scene.frame_set(original_frame)
for obj in bpy.context.selected_objects:
    obj.select_set(False)
for obj in original_selection:
    obj.select_set(True)
bpy.context.view_layer.objects.active = original_active
bpy.ops.wm.save_mainfile()
print(json.dumps({"export": OUTPUT, "backup": backup, "clips": [{"name": a.name, "frames": list(a.frame_range), "seconds": (a.frame_range[1] - a.frame_range[0]) / fps} for a in actions]}, indent=2))
