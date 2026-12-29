"""Build the Rookback look-development scene from the rigged V4 Blender asset.

blender -b Rookback-Cub-V4.blend --python-exit-code 1 --python render_rookback.py -- output-dir
"""
from array import array
from bisect import bisect_left
from math import sqrt
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view


def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def area_light(collection, name, location, target, energy, size, color):
    light = bpy.data.lights.new(name, 'AREA')
    light.energy = energy
    light.shape = 'DISK'
    light.size = size
    light.color = color
    obj = bpy.data.objects.new(name, light)
    collection.objects.link(obj)
    obj.location = location
    aim(obj, target)


def principled(name, color, roughness):
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*color, 1)
    material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = roughness
    return material, shader


def noise(tree, coordinates, scale, detail, location):
    node = tree.nodes.new('ShaderNodeTexNoise')
    node.location = location
    node.inputs['Scale'].default_value = scale
    node.inputs['Detail'].default_value = detail
    tree.links.new(coordinates, node.inputs['Vector'])
    return node.outputs['Fac']


def bump(tree, height, normal, strength, distance, location):
    node = tree.nodes.new('ShaderNodeBump')
    node.location = location
    node.inputs['Strength'].default_value = strength
    node.inputs['Distance'].default_value = distance
    tree.links.new(height, node.inputs['Height'])
    if normal is not None:
        tree.links.new(normal, node.inputs['Normal'])
    return node.outputs['Normal']


def refine_coat(material, scale, center):
    tree = material.node_tree
    shader = tree.nodes.get('Principled BSDF')
    source = shader.inputs['Base Color'].links[0].from_socket
    image = source.node.image
    tint = tree.nodes.new('ShaderNodeMixRGB')
    tint.name = 'Coat exposure and warmth'
    tint.blend_type = 'MULTIPLY'
    tint.inputs[0].default_value = 1
    tint.inputs[2].default_value = (0.57, 0.43, 0.33, 1)
    tint.location = (-220, 270)
    tree.links.new(source, tint.inputs[1])
    tree.links.new(tint.outputs[0], shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value = 0.62
    shader.inputs['Specular IOR Level'].default_value = 0.24
    old_normal = shader.inputs['Normal'].links[0].from_socket
    old_normal.node.inputs['Strength'].default_value = 0.58
    coords = tree.nodes.new('ShaderNodeTexCoord')
    coords.location = (-810, -440)
    grain = noise(tree, coords.outputs['Object'], 155 / scale, 2, (-610, -450))
    # The original atlas includes both fur and baked plate forms. Restrict
    # the cooler grade to the upper shell and keep the fur grade on the face.
    separate = tree.nodes.new('ShaderNodeSeparateXYZ')
    dot = tree.nodes.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    rear_axis = Vector((0.72, -0.69, 0.0)).normalized()
    dot.inputs[1].default_value = rear_axis
    tree.links.new(coords.outputs['Object'], separate.inputs[0])
    tree.links.new(coords.outputs['Object'], dot.inputs[0])

    def falloff(source, low, high):
        ramp = tree.nodes.new('ShaderNodeMapRange')
        ramp.interpolation_type = 'SMOOTHERSTEP'
        ramp.clamp = True
        ramp.inputs['From Min'].default_value = low
        ramp.inputs['From Max'].default_value = high
        tree.links.new(source, ramp.inputs['Value'])
        return ramp.outputs[0]

    mask = tree.nodes.new('ShaderNodeMath')
    mask.operation = 'MULTIPLY'
    tree.links.new(falloff(separate.outputs['Z'], center.z + 0.025 * scale,
                           center.z + 0.113 * scale), mask.inputs[0])
    mid = center.dot(rear_axis)
    tree.links.new(falloff(dot.outputs['Value'], mid - 0.15 * scale,
                           mid - 0.035 * scale), mask.inputs[1])
    shell = tree.nodes.new('ShaderNodeMixRGB')
    shell.name = 'Grade upper shell toward slate'
    shell.blend_type = 'MULTIPLY'
    tree.links.new(mask.outputs[0], shell.inputs[0])
    tree.links.new(source, shell.inputs[1])
    shell.inputs[2].default_value = (0.23, 0.25, 0.23, 1)
    blend = tree.nodes.new('ShaderNodeMixRGB')
    blend.name = 'Blend coat and upper shell'
    tree.links.new(mask.outputs[0], blend.inputs[0])
    tree.links.new(tint.outputs[0], blend.inputs[1])
    tree.links.new(shell.outputs[0], blend.inputs[2])
    tree.links.new(blend.outputs[0], shader.inputs['Base Color'])
    detail = bump(tree, grain, old_normal, 0.24, 0.0014 * scale, (-230, -270))
    tree.links.new(detail, shader.inputs['Normal'])
    return image


def refine_slate(material, shade, scale):
    tree = material.node_tree
    shader = tree.nodes.get('Principled BSDF')
    color = (0.082 * shade, 0.092 * shade, 0.097 * shade)
    material.diffuse_color = (*color, 1)
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = 0.78
    coords = tree.nodes.new('ShaderNodeTexCoord')
    coords.location = (-840, 110)
    source = coords.outputs['Object']
    grain = noise(tree, source, 36 / scale, 5, (-620, 230))
    layer = tree.nodes.new('ShaderNodeValToRGB')
    layer.location = (-345, 280)
    tree.links.new(grain, layer.inputs['Fac'])
    low, high = layer.color_ramp.elements
    low.position = 0.20
    low.color = (0.032 * shade, 0.038 * shade, 0.043 * shade, 1)
    high.position = 0.77
    high.color = (0.24 * shade, 0.20 * shade, 0.143 * shade, 1)
    middle = layer.color_ramp.elements.new(0.54)
    middle.color = (*color, 1)
    tree.links.new(layer.outputs[0], shader.inputs['Base Color'])
    chips = noise(tree, source, 170 / scale, 3, (-620, -130))
    relief = bump(tree, grain, None, 0.50, 0.004 * scale, (-340, -40))
    micro = bump(tree, chips, relief, 0.40, 0.001 * scale, (-125, -60))
    tree.links.new(micro, shader.inputs['Normal'])


def sample_coat(mesh, image, strand_count, collection, scale, center):
    """Grow preview-only fibers from the existing UV color on the evaluated pose."""
    mesh.calc_loop_triangles()
    rng = Random(397)
    widths = image.size[:]
    px = array('f', [0]) * (widths[0] * widths[1] * 4)
    image.pixels.foreach_get(px)
    uv = mesh.uv_layers.active.data
    triangles = mesh.loop_triangles
    areas, total = [], 0
    for tri in triangles:
        total += tri.area
        areas.append(total)

    hair = bpy.data.curves.new('Cub coat fibers', 'CURVE')
    hair.dimensions = '3D'
    hair.resolution_u = 1
    hair.bevel_depth = 0.00024 * scale
    hair.bevel_resolution = 0
    palette = [
        ('Undercoat', (0.098, 0.042, 0.017)),
        ('Chestnut', (0.176, 0.074, 0.028)),
        ('Copper', (0.245, 0.119, 0.050)),
        ('Guard hairs', (0.340, 0.173, 0.069)),
        ('Moss shadow', (0.062, 0.076, 0.012)),
        ('Moss tips', (0.149, 0.177, 0.027)),
    ]
    for name, color in palette:
        mat, shader = principled(name, color, 0.77)
        shader.inputs['Sheen Weight'].default_value = 0.14
        hair.materials.append(mat)

    for _ in range(strand_count):
        tri = triangles[bisect_left(areas, rng.random() * total)]
        root = sqrt(rng.random())
        second = rng.random()
        weights = (1 - root, root * (1 - second), root * second)
        coord = sum((uv[loop].uv * w for loop, w in zip(tri.loops, weights)), Vector((0, 0)))
        x = int((coord.x % 1) * widths[0])
        y = int((coord.y % 1) * widths[1])
        offset = (y * widths[0] + x) * 4
        red, green, blue = px[offset:offset + 3]
        moss = green > red * 0.84 and green > blue * 1.6 and green > 0.20
        fur = red > green * 1.12 and green > blue * 1.13 and red > 0.25
        if not (moss or fur):
            continue

        vertices = [mesh.vertices[i] for i in tri.vertices]
        pos = sum((v.co * w for v, w in zip(vertices, weights)), Vector())
        rear = Vector((0.72, -0.69, 0.0)).dot(pos - center)
        if not moss and pos.z > center.z + 0.070 * scale and rear > -0.105 * scale:
            continue
        normal = sum((v.normal * w for v, w in zip(vertices, weights)), Vector()).normalized()
        down = Vector((0.29, -0.27, -0.91))
        side = down - normal * down.dot(normal)
        length = rng.uniform(0.0035, 0.011) * scale
        if moss:
            length *= 0.70
        drift = side * length * rng.uniform(0.45, 0.95)
        tip = pos + normal * length * 0.61 + drift
        middle = pos + normal * length * 0.43 + drift * 0.35
        start = pos - normal * (0.00025 * scale)
        spline = hair.splines.new('POLY')
        spline.points.add(2)
        spline.material_index = rng.choice([4, 4, 5]) if moss else rng.choice([0, 1, 1, 2, 2, 3])
        for point, location, radius in zip(spline.points, (start, middle, tip), (1.0, 0.75, 0.09)):
            point.co = (*location, 1)
            point.radius = radius

    obj = bpy.data.objects.new('Coat and moss fibers (hero still)', hair)
    collection.objects.link(obj)
    return obj


def build(output):
    scene = bpy.context.scene
    scene.frame_set(0)
    body = bpy.data.objects['geometry_0']
    evaluated = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.to_mesh()
    points = [evaluated.matrix_world @ vertex.co for vertex in mesh.vertices]
    minimum = Vector(tuple(min(p[i] for p in points) for i in range(3)))
    maximum = Vector(tuple(max(p[i] for p in points) for i in range(3)))
    center = (minimum + maximum) / 2
    scale = max(maximum.x - minimum.x, maximum.y - minimum.y) / 0.65
    image = refine_coat(body.data.materials[0], scale, center)

    for index, shade in enumerate((0.93, 1.10, 0.80)):
        refine_slate(bpy.data.materials[f'Slate {index}'], shade, scale)

    for plate in (obj for obj in scene.objects if obj.name.startswith('Rear armor')):
        bevel = plate.modifiers.new('Weathered slate edges', 'BEVEL')
        bevel.width = 0.0017 * scale
        bevel.segments = 2

    studio = bpy.data.collections.new('Spyder-Net | Cub Look Development')
    scene.collection.children.link(studio)
    fibers = sample_coat(mesh, image, 39000, studio, scale, center)
    fibers.matrix_world = evaluated.matrix_world.copy()
    evaluated.to_mesh_clear()

    floor_height = minimum.z + 0.003 * scale
    bpy.ops.mesh.primitive_plane_add(size=200 * scale, location=(center.x, center.y, floor_height))
    floor = bpy.context.object
    floor.name = 'Matte forest-gray sweep'
    for collection in tuple(floor.users_collection):
        collection.objects.unlink(floor)
    studio.objects.link(floor)
    ground, shader = principled('Forest-gray sweep', (0.049, 0.063, 0.052), 0.92)
    floor.data.materials.append(ground)

    data = bpy.data.cameras.new('Portrait 53mm')
    data.lens = 53
    cam = bpy.data.objects.new('Rookback portrait', data)
    studio.objects.link(cam)
    scene.camera = cam
    target = center + Vector((0, 0, 0.018)) * scale
    cam.location = target + Vector((-1.15, 0.53, 0.38)) * scale
    aim(cam, target)
    area_light(studio, 'Warm softbox', center + Vector((-0.68, -0.33, 0.84)) * scale,
               target, 25 * scale**2, 0.69 * scale, (1, 0.83, 0.68))
    area_light(studio, 'Cool eye fill', center + Vector((-0.68, 0.52, 0.25)) * scale,
               target, 9 * scale**2, 0.55 * scale, (0.75, 0.86, 1))
    area_light(studio, 'Amber edge', center + Vector((0.49, 0.37, 0.70)) * scale,
               target, 37 * scale**2, 0.45 * scale, (1, 0.78, 0.49))
    area_light(studio, 'Slate edge', center + Vector((0.37, -0.48, 0.34)) * scale,
               target, 10 * scale**2, 0.45 * scale, (0.67, 0.83, 1))
    scene.world = bpy.data.worlds.new('Muted woodland studio')
    scene.world.use_nodes = True
    background = scene.world.node_tree.nodes.get('Background')
    background.inputs[0].default_value = (0.16, 0.21, 0.19, 1)
    background.inputs[1].default_value = 0.33

    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = -0.83
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 44
    scene.cycles.adaptive_threshold = 0.035
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 960
    scene.render.resolution_percentage = 100
    bpy.context.view_layer.update()
    # Fit the full silhouette regardless of lens and output aspect ratio.
    bounds = [
        world_to_camera_view(scene, cam, Vector((x, y, z)))
        for x in (minimum.x, maximum.x)
        for y in (minimum.y, maximum.y)
        for z in (minimum.z, maximum.z + 0.035 * scale)
    ]
    extent = max(abs(coordinate[axis] - 0.5) for coordinate in bounds for axis in (0, 1))
    data.lens *= min(1.0, 0.43 / extent)

    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = '//Rookback-Cub-Hero.png'

    output.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(output / 'Rookback-Cub-Hero.blend'), compress=True)
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    build(Path(sys.argv[sys.argv.index('--') + 1]).resolve())
