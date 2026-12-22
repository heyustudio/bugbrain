import bpy
import math
import os
from mathutils import Vector

OUT_DIR = os.path.abspath("public/assets/props")
os.makedirs(OUT_DIR, exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    # Use EEVEE Next / EEVEE for fast, crisp stylized renders (fallback to CYCLES if headless GPU unavailable)
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transparent_max_bounces = 4

    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.resolution_x = 222
    scene.render.resolution_y = 256
    scene.render.resolution_percentage = 100

    # Color management: Standard with proper sRGB->linear materials gives crisp Kenney-matched colors
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = -0.05

    # Soft sunny sky ambient world (balanced so shadows keep rich color, not washed out)
    world = bpy.data.worlds.new("SunlitWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.42, 0.68, 0.95, 1.0)
        bg.inputs[1].default_value = 0.28

    # Main warm key sun from top-left (matches Kenney bright top, medium left, shaded right)
    sun_data = bpy.data.lights.new(name="SunKey", type='SUN')
    sun_data.energy = 3.6
    sun_data.color = (1.0, 0.95, 0.84)
    sun_data.angle = math.radians(10)
    sun_obj = bpy.data.objects.new(name="SunKey", object_data=sun_data)
    scene.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(38), math.radians(-18), math.radians(52))

    # Gentle warm bounce fill from opposite side
    fill_data = bpy.data.lights.new(name="FillLight", type='SUN')
    fill_data.energy = 0.45
    fill_data.color = (0.78, 0.88, 1.0)
    fill_data.angle = math.radians(35)
    fill_obj = bpy.data.objects.new(name="FillLight", object_data=fill_data)
    scene.collection.objects.link(fill_obj)
    fill_obj.rotation_euler = (math.radians(55), math.radians(25), math.radians(-120))

    return scene


def setup_iso_camera(scene, target_z=0.5, ortho_scale=1.632993):
    cam_data = bpy.data.cameras.new("IsoCam")
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = ortho_scale
    cam_data.clip_start = 0.1
    cam_data.clip_end = 100.0
    cam_obj = bpy.data.objects.new("IsoCam", cam_data)
    scene.collection.objects.link(cam_obj)

    # True 30-degree isometric camera at (+10, +10, +10 + target_z) looking at (0, 0, target_z)
    # In this view: +Y goes down-right (+gx), +X goes down-left (+gy), +Z goes up!
    target = Vector((0.0, 0.0, target_z))
    cam_pos = target + Vector((10.0, 10.0, 10.0))
    cam_obj.location = cam_pos
    direction = target - cam_pos
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam_obj
    return cam_obj


def srgb_to_linear(rgba):
    return tuple((c ** 2.2) if i < 3 else c for i, c in enumerate(rgba))


def make_mat(name, rgba, roughness=0.72, specular=0.25, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = srgb_to_linear(rgba)
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = srgb_to_linear(emission)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_cylinder(name, location, radius, depth, mat, vertices=16, rotation=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices,
        radius=radius,
        depth=depth,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    return obj


def add_cone(name, location, radius1, radius2, depth, mat, vertices=16, rotation=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices,
        radius1=radius1,
        radius2=radius2,
        depth=depth,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    return obj


def add_sphere(name, location, radius, mat, scale=(1, 1, 1), rotation=(0, 0, 0), segments=20):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments,
        ring_count=14,
        radius=radius,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    return obj


def add_cube(name, location, size, mat, scale=(1, 1, 1), rotation=(0, 0, 0), bevel=0.04):
    bpy.ops.mesh.primitive_cube_add(size=size, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(mat)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", 'BEVEL')
        mod.width = bevel
        mod.segments = 2
    return obj


def render_to(scene, filename):
    scene.render.filepath = os.path.join(OUT_DIR, filename)
    bpy.ops.render.render(write_still=True)
    print(f"Rendered {filename}")


# ------------------------------------------------------------------
# 1 & 2. FLIMSY NARROW TWIG (aligned flush with z=1.0 top surface!)
# ------------------------------------------------------------------
def build_twig(along_gx=True):
    scene = reset_scene()
    # Exact unit-block framing (target_z=0.5) so twig overlays/replaces a tile cleanly!
    setup_iso_camera(scene, target_z=0.5, ortho_scale=1.632993)

    bark_light = make_mat("TwigBark", (0.72, 0.50, 0.25, 1.0), roughness=0.76)
    bark_dark = make_mat("TwigBarkDark", (0.50, 0.31, 0.14, 1.0), roughness=0.82)
    leaf_bright = make_mat("LeafBright", (0.24, 0.78, 0.24, 1.0), roughness=0.52)
    leaf_sun = make_mat("LeafSun", (0.46, 0.86, 0.20, 1.0), roughness=0.48)

    # In our camera (+10,+10,+10): +Y is down-right (+gx), +X is down-left (+gy)
    axis_rot = (math.radians(90), 0, 0) if along_gx else (0, math.radians(90), 0)

    def place_vec(along, cross, z):
        return (cross, along, z) if along_gx else (along, cross, z)

    # Main slender slightly bent twig just under z=1.0 (flush with adjacent oak blocks, full span!)
    add_cylinder("TwigMain1", place_vec(-0.26, -0.02, 0.90), 0.082, 0.62, bark_light, vertices=14, rotation=axis_rot)
    add_cylinder("TwigMain2", place_vec(0.26, 0.025, 0.89), 0.074, 0.62, bark_light, vertices=14, rotation=axis_rot)

    # Cracked knot in the middle to signal fragility
    add_sphere("TwigKnot", place_vec(0.0, 0.0, 0.91), 0.105, bark_dark, scale=(1.1, 0.85, 0.78))

    # Secondary tiny parallel sliver twig
    add_cylinder("TwigThin", place_vec(0.02, 0.12, 0.86), 0.042, 0.74, bark_dark, vertices=10, rotation=axis_rot)

    # Cute tiny sprouting offshoot twigs + leaves
    sprig_rot = (math.radians(52), math.radians(-24), math.radians(28)) if along_gx else (math.radians(28), math.radians(52), math.radians(-24))
    add_cylinder("Sprig1", place_vec(-0.18, -0.14, 0.95), 0.026, 0.26, bark_dark, vertices=8, rotation=sprig_rot)
    add_sphere("TwigLeaf1", place_vec(-0.24, -0.25, 1.03), 0.095, leaf_bright, scale=(1.35, 0.75, 0.34), rotation=(0.2, -0.3, 0.5))
    add_sphere("TwigLeaf2", place_vec(0.22, 0.22, 0.98), 0.085, leaf_sun, scale=(1.25, 0.72, 0.32), rotation=(-0.2, 0.2, -0.6))

    render_to(scene, "twig_x.png" if along_gx else "twig_y.png")


# ------------------------------------------------------------------
# 3. MOSSY OAK STUMP OBSTACLE (sits on top of a block, anchorY=0.75)
# ------------------------------------------------------------------
def build_oak_stump():
    scene = reset_scene()
    # Base sits at z=0; target_z=0.50 with scale=1.80 puts z=0 nicely at ~75% down
    setup_iso_camera(scene, target_z=0.45, ortho_scale=1.75)

    bark = make_mat("StumpBark", (0.50, 0.30, 0.14, 1.0), roughness=0.82)
    bark_ridge = make_mat("StumpRidge", (0.39, 0.22, 0.09, 1.0), roughness=0.86)
    wood_top = make_mat("StumpWood", (0.90, 0.73, 0.45, 1.0), roughness=0.68)
    wood_ring = make_mat("StumpRing", (0.70, 0.49, 0.24, 1.0), roughness=0.72)
    moss = make_mat("StumpMoss", (0.28, 0.78, 0.22, 1.0), roughness=0.78)
    cap_red = make_mat("ShroomCap", (0.92, 0.14, 0.14, 1.0), roughness=0.25, specular=0.6)
    cream = make_mat("ShroomCream", (0.99, 0.96, 0.88, 1.0), roughness=0.60)

    # Flared trunk body
    add_cone("StumpBody", (0, 0, 0.38), 0.46, 0.36, 0.76, bark, vertices=18)

    # Flared roots gripping the branch
    for i in range(5):
        ang = i * (2 * math.pi / 5) + 0.35
        rx = math.cos(ang) * 0.34
        ry = math.sin(ang) * 0.34
        add_cone(
            f"Root_{i}",
            (rx, ry, 0.14),
            0.16,
            0.09,
            0.34,
            bark_ridge,
            vertices=10,
            rotation=(math.sin(ang) * 0.55, -math.cos(ang) * 0.55, 0),
        )

    # Cut fresh wood top & concentric heartwood rings
    add_cylinder("CutTop", (0, 0, 0.755), 0.34, 0.04, wood_top, vertices=20)
    add_cylinder("Ring1", (0, 0, 0.772), 0.23, 0.015, wood_ring, vertices=18)
    add_cylinder("Ring2", (0, 0, 0.780), 0.14, 0.015, wood_top, vertices=16)
    add_cylinder("Ring3", (0, 0, 0.786), 0.06, 0.015, wood_ring, vertices=14)

    # Velvety moss tufts on top edge & side
    add_sphere("Moss1", (-0.20, 0.22, 0.74), 0.14, moss, scale=(1.2, 0.9, 0.55))
    add_sphere("Moss2", (-0.30, 0.12, 0.68), 0.11, moss, scale=(1.0, 1.1, 0.6))
    add_sphere("Moss3", (0.28, -0.18, 0.20), 0.15, moss, scale=(1.2, 1.0, 0.6))

    # Cute miniature red toadstool tucked at base facing camera
    add_cylinder("ShroomStem", (0.36, 0.22, 0.10), 0.045, 0.18, cream, vertices=12)
    add_sphere("ShroomCap", (0.36, 0.22, 0.21), 0.125, cap_red, scale=(1.0, 1.0, 0.62))
    add_sphere("Spot1", (0.43, 0.25, 0.25), 0.026, cream)
    add_sphere("Spot2", (0.33, 0.31, 0.25), 0.022, cream)

    render_to(scene, "oak_stump.png")


# ------------------------------------------------------------------
# 4. GLOWING RED BERRY SIGNPOST (Level 6 Berry Sign landmark!)
# ------------------------------------------------------------------
def build_berry_sign():
    scene = reset_scene()
    setup_iso_camera(scene, target_z=0.52, ortho_scale=1.80)

    stem_mat = make_mat("BerryStem", (0.45, 0.27, 0.12, 1.0), roughness=0.75)
    wood_sign = make_mat("SignWood", (0.80, 0.56, 0.28, 1.0), roughness=0.68)
    leaf_mat = make_mat("BerryLeaf", (0.16, 0.68, 0.24, 1.0), roughness=0.48)
    leaf_hi = make_mat("BerryLeafHi", (0.36, 0.82, 0.24, 1.0), roughness=0.46)
    berry_mat = make_mat(
        "RubyBerry",
        (0.88, 0.06, 0.14, 1.0),
        roughness=0.12,
        specular=0.85,
        emission=(0.95, 0.08, 0.16, 1.0),
        emission_strength=0.28,
    )
    gold_cap = make_mat("GoldCap", (0.99, 0.76, 0.12, 1.0), roughness=0.28, specular=0.7)

    # Mossy wooden base + botanical arched branch post
    add_cylinder("BasePad", (0, 0, 0.06), 0.26, 0.12, leaf_mat, vertices=16)
    add_cylinder("PostMain", (-0.06, -0.06, 0.42), 0.065, 0.80, stem_mat, vertices=12, rotation=(0.1, -0.1, 0))
    add_cylinder("ArchArm", (0.08, 0.08, 0.76), 0.045, 0.46, stem_mat, vertices=10, rotation=(0.95, -0.85, 0))

    # Mini wooden botanical marker plaque
    add_cube("Plaque", (-0.06, -0.06, 0.85), 0.16, wood_sign, scale=(1.1, 1.1, 0.45), bevel=0.02)
    add_sphere("Finial", (-0.06, -0.06, 0.94), 0.065, gold_cap)

    # Lush radiating emerald leaves behind the berry cluster
    leaf_specs = [
        ((-0.24, 0.06, 0.62), (0.3, -0.4, 0.5), leaf_mat),
        ((0.06, -0.24, 0.62), (-0.4, 0.3, -0.5), leaf_hi),
        ((0.26, 0.04, 0.70), (0.2, 0.5, 0.2), leaf_hi),
        ((0.04, 0.26, 0.70), (-0.5, -0.2, -0.2), leaf_mat),
    ]
    for idx, (loc, rot, mat) in enumerate(leaf_specs):
        add_sphere(f"Leaf_{idx}", loc, 0.15, mat, scale=(1.3, 0.65, 0.25), rotation=rot)

    # Cluster of 5 glossy luminous ruby berries hanging proudly in front!
    berry_positions = [
        (0.18, 0.18, 0.56, 0.145),
        (0.05, 0.24, 0.46, 0.13),
        (0.25, 0.06, 0.46, 0.13),
        (0.16, 0.16, 0.34, 0.125),
        (0.24, 0.24, 0.42, 0.115),
    ]
    for idx, (bx, by, bz, br) in enumerate(berry_positions):
        add_sphere(f"Berry_{idx}", (bx, by, bz), br, berry_mat, segments=24)

    render_to(scene, "berry_sign.png")


# ------------------------------------------------------------------
# 5. SUNLIT CANOPY FLOWERS (decorative branch wildflowers)
# ------------------------------------------------------------------
def build_canopy_flowers():
    scene = reset_scene()
    setup_iso_camera(scene, target_z=0.35, ortho_scale=1.75)

    leaf = make_mat("FlwLeaf", (0.28, 0.74, 0.28, 1.0), roughness=0.65)
    stem = make_mat("FlwStem", (0.22, 0.60, 0.22, 1.0), roughness=0.72)
    petal_white = make_mat("PetalW", (1.0, 0.98, 0.92, 1.0), roughness=0.50)
    petal_pink = make_mat("PetalP", (1.0, 0.64, 0.76, 1.0), roughness=0.50)
    center_gold = make_mat("CenterG", (1.0, 0.76, 0.12, 1.0), roughness=0.45)

    # Base leaf tuft
    for i in range(5):
        a = i * (2 * math.pi / 5)
        add_sphere(
            f"Tuft_{i}",
            (math.cos(a) * 0.18, math.sin(a) * 0.18, 0.08),
            0.14,
            leaf,
            scale=(1.35, 0.7, 0.35),
            rotation=(0, 0, a),
        )

    # Three cute daisies/blossoms at varied heights
    blooms = [
        (-0.10, 0.08, 0.34, petal_white, 1.0),
        (0.16, -0.06, 0.26, petal_pink, 0.85),
        (0.06, 0.18, 0.22, petal_white, 0.75),
    ]
    for b_idx, (fx, fy, fz, pmat, sc) in enumerate(blooms):
        add_cylinder(f"Stem_{b_idx}", (fx * 0.7, fy * 0.7, fz * 0.5), 0.022 * sc, fz, stem, vertices=8)
        add_sphere(f"Center_{b_idx}", (fx, fy, fz + 0.02), 0.075 * sc, center_gold, scale=(1, 1, 0.7))
        for p in range(6):
            pa = p * (math.pi / 3)
            add_sphere(
                f"Petal_{b_idx}_{p}",
                (fx + math.cos(pa) * 0.105 * sc, fy + math.sin(pa) * 0.105 * sc, fz),
                0.065 * sc,
                pmat,
                scale=(1.2, 0.8, 0.38),
                rotation=(0, 0, pa),
            )

    render_to(scene, "canopy_flowers.png")


# ------------------------------------------------------------------
# 6. MINIATURE RED TOADSTOOL CLUSTER (forest decor + Ch2 preview)
# ------------------------------------------------------------------
def build_canopy_mushroom():
    scene = reset_scene()
    setup_iso_camera(scene, target_z=0.38, ortho_scale=1.75)

    cap_red = make_mat("MushRed", (0.93, 0.19, 0.16, 1.0), roughness=0.36, specular=0.45)
    cream = make_mat("MushCream", (0.98, 0.94, 0.84, 1.0), roughness=0.68)
    moss = make_mat("MushMoss", (0.28, 0.73, 0.26, 1.0), roughness=0.78)

    add_sphere("MossBase", (0, 0, 0.05), 0.28, moss, scale=(1.1, 1.1, 0.3))

    # Big toadstool
    add_cone("Stem1", (-0.04, -0.04, 0.19), 0.10, 0.075, 0.34, cream, vertices=14)
    add_sphere("Cap1", (-0.04, -0.04, 0.37), 0.25, cap_red, scale=(1.0, 1.0, 0.62))
    for i, (sx, sy, sz, sr) in enumerate([
        (0.08, 0.12, 0.45, 0.045),
        (-0.15, 0.10, 0.43, 0.04),
        (0.12, -0.14, 0.43, 0.04),
        (-0.02, -0.02, 0.51, 0.048),
    ]):
        add_sphere(f"Spot1_{i}", (sx, sy, sz), sr, cream)

    # Little baby toadstool beside it
    add_cone("Stem2", (0.22, 0.18, 0.12), 0.06, 0.045, 0.20, cream, vertices=12)
    add_sphere("Cap2", (0.22, 0.18, 0.23), 0.145, cap_red, scale=(1.0, 1.0, 0.65))
    add_sphere("Spot2_0", (0.26, 0.24, 0.29), 0.028, cream)
    add_sphere("Spot2_1", (0.16, 0.22, 0.28), 0.024, cream)

    render_to(scene, "canopy_mushroom.png")


# ------------------------------------------------------------------
# 7. GOLDEN ACORN & OAK LEAF CLUSTER (canopy storytelling accent)
# ------------------------------------------------------------------
def build_acorn_cluster():
    scene = reset_scene()
    setup_iso_camera(scene, target_z=0.32, ortho_scale=1.75)

    acorn_body = make_mat("AcornBody", (0.76, 0.48, 0.18, 1.0), roughness=0.35, specular=0.55)
    acorn_cap = make_mat("AcornCap", (0.38, 0.22, 0.10, 1.0), roughness=0.88)
    oak_leaf = make_mat("OakLeaf", (0.34, 0.76, 0.26, 1.0), roughness=0.60)

    # Curled oak leaf bed
    add_sphere("LeafBase", (0.0, 0.0, 0.05), 0.30, oak_leaf, scale=(1.35, 0.85, 0.18), rotation=(0.1, -0.05, 0.4))

    # Big golden acorn tilted cheerfully
    add_sphere("Acorn1", (-0.06, 0.04, 0.22), 0.16, acorn_body, scale=(1.0, 1.0, 1.25), rotation=(0.45, -0.25, 0))
    add_sphere("Cap1", (-0.12, -0.04, 0.33), 0.175, acorn_cap, scale=(1.0, 1.0, 0.65), rotation=(0.45, -0.25, 0))
    add_cylinder("Tip1", (-0.16, -0.09, 0.43), 0.024, 0.12, acorn_cap, vertices=8, rotation=(0.45, -0.25, 0))

    # Small companion acorn
    add_sphere("Acorn2", (0.18, 0.14, 0.15), 0.11, acorn_body, scale=(1.0, 1.0, 1.2), rotation=(-0.3, 0.4, 0))
    add_sphere("Cap2", (0.24, 0.10, 0.22), 0.12, acorn_cap, scale=(1.0, 1.0, 0.65), rotation=(-0.3, 0.4, 0))

    render_to(scene, "acorn_cluster.png")


if __name__ == "__main__":
    build_twig(along_gx=True)
    build_twig(along_gx=False)
    build_oak_stump()
    build_berry_sign()
    build_canopy_flowers()
    build_canopy_mushroom()
    build_acorn_cluster()
    print("All isometric props rendered successfully!")
