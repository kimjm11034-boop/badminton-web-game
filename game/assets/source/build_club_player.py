"""Build the game-ready club player. Run with Blender --background --python this_file."""
from math import cos, sin, pi
from pathlib import Path
import bpy
from mathutils import Vector

assets = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)

def xyz(x, y, z):
    return Vector((x, -z, y))

def material(name, color, roughness):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    rgb = [int(color[i:i+2], 16) / 255 for i in (0, 2, 4)]
    linear = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in rgb]
    bsdf.inputs['Base Color'].default_value = (*linear, 1)
    bsdf.inputs['Roughness'].default_value = roughness
    mat.diffuse_color = (*linear, 1)
    return mat

blue = material('jersey', '3158b7', .62)
white = material('trim', 'fbfaf4', .57)
black = material('shorts', '191e29', .73)
skin = material('skin', 'efd0ad', .54)
hair = material('hair', '2b2420', .49)
shoe = material('shoe', 'f5f4ec', .53)
sole = material('shoeAccent', 'dddfd8', .68)
eye = material('eye', '261d1d', .21)

def group(name, pos=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = xyz(*pos)
    return obj

def surface(name, rings, materials, bands, parent, segments=32, cap_bottom=True):
    # Rings progress bottom to top; each ring maps its azimuth to game XYZ.
    verts = [xyz(*ring(i * 2 * pi / segments)) for ring in rings for i in range(segments)]
    faces = [(r*segments+i, r*segments+(i+1)%segments,
              (r+1)*segments+(i+1)%segments, (r+1)*segments+i)
             for r in range(len(rings)-1) for i in range(segments)]
    side_faces = len(faces)
    if cap_bottom:
        faces.append(tuple(reversed(range(segments))))
    faces.append(tuple(range(len(verts)-segments, len(verts))))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    for mat in materials:
        mesh.materials.append(mat)
    for i, poly in enumerate(mesh.polygons):
        poly.material_index = bands[min(i // segments, len(bands)-1)] if i < side_faces else (bands[0] if cap_bottom and i == side_faces else bands[-1])
        poly.use_smooth = True
    return obj

def ellipse(y, rx, rz, dip=0, shift=0):
    return lambda a: (rx*sin(a), y-dip*cos(a)**2, rz*cos(a)+shift)

def profile(name, rows, materials, bands, parent):
    return surface(name, [ellipse(*row) for row in rows], materials, bands, parent)

def oval(name, pos, radii, mat, parent):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16)
    obj = bpy.context.object
    obj.name = name
    obj.parent = parent
    obj.location = xyz(*pos)
    obj.scale = (radii[0], radii[2], radii[1])
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj

root = group('ClubPlayer')
pelvis = group('Body', (0, .6, 0), root)
profile('DoubleStripeJersey', [(-.07,.256,.173),(-.057,.273,.181),(-.028,.274,.181),
    (.12,.251,.169),(.239,.261,.170),(.291,.259,.167,.023),(.308,.255,.164,.023),
    (.328,.249,.161,.023),(.343,.243,.158,.023),(.373,.214,.140,.013),(.398,.135,.105)],
    [blue,white], [0,0,0,0,0,1,0,1,0,0], pelvis)
profile('ShortsWaist', [(-.204,.187,.13),(-.187,.228,.158),(-.127,.244,.166),
    (-.038,.238,.158),(-.02,.218,.148)],[black],[0]*4,pelvis)
oval('Collar', (0,.387,0),(.139,.040,.11),blue,pelvis)
oval('Neck', (0,.401,0),(.100,.073,.090),skin,pelvis)
head = group('Head', (0,.69,-.01), pelvis)
head.scale = (1.1,)*3
oval('Face',(0,-.015,-.007),(.294,.287,.282),skin,head)

def hair_ring(t):
    def point(a):
        back = (1+cos(a))*.5
        limit = 1.22 + 1.81 * back + .115*sin(2*a)*(1-back)
        phi = limit * t
        return (.311*sin(phi)*sin(a), .012+.321*cos(phi)-.012*back*t, .305*sin(phi)*cos(a))
    return point

# Close along the same hairline just beneath the skin so there is no flat cap across the face.
def hair_edge(a):
    x,y,z = hair_ring(1)(a)
    return (x*.93,y-.008,z*.92)
surface('MouldedHair',[hair_edge]+[hair_ring(1-i/19*.998) for i in range(20)],
        [hair],[0]*20,head,64,cap_bottom=False)
for side in [-1,1]:
    oval('DarkEye', (side*.097,-.012,-.278),(.029,.039,.016),eye,head)
    oval('Catchlight', (side*.097-.007,.000,-.293),(.006,.007,.003),white,head)

def link(name, start, end):
    a, b = xyz(*start), xyz(*end)
    g = group(name, start, root)
    g.rotation_mode = 'QUATERNION'
    g.rotation_quaternion = Vector((0,0,1)).rotation_difference((b-a).normalized())
    g.scale.z = (b-a).length / .2
    return g

for s, side in [(-1,'L'),(1,'R')]:
    wrist=(s*.414,.887 if s>0 else .79,-.13)
    palm=group('Hand'+side,wrist,root)
    oval('Mitten',(0,0,0),(.065,.070,.062),skin,palm)
    hip=(s*.135,.472,0)
    knee=(s*.19,.305,-.038)
    ankle=(s*.232,.137,.023)
    thigh=link('Thigh'+side,hip,knee)
    profile('ShortsLeg',[(-.106,.100,.108),(-.065,.135,.142),(.071,.129,.137),
        (.155,.128,.131),(.176,.118,.121)], [black],[0]*4,thigh)
    shin=link('Shin'+side,knee,ankle)
    profile('BareLeg',[(-.062,.071,.074),(-.018,.088,.091),(.06,.086,.086),
        (.15,.072,.075),(.228,.065,.068)],[skin],[0]*4,shin)
    foot=group('Shoe'+side,(ankle[0],0,ankle[2]),root)
    profile('CourtShoe',[(0,.091,.135,0,-.029),(.012,.122,.159,0,-.027),
        (.035,.132,.172,0,-.034),(.062,.133,.173,0,-.037),(.105,.120,.158,0,-.031),
        (.151,.099,.111,0,-.010),(.177,.069,.073)], [shoe,sole],[1,1,0,0,0,0],foot)

bpy.ops.export_scene.gltf(filepath=str(assets/'club-player.glb'),export_format='GLB',
                          export_yup=True,export_animations=False,export_cameras=False,export_lights=False)
