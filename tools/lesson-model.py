"""Blender 4.5 production scene. Run with bpy from the repository root.
Arguments are the web asset root, a render directory, and optionally a pose list.
The reference STL is front +Z, lanyard +Y, buttons +X. Dimensions are mm.
"""
import math
from math import pi, sin, cos
import bpy
from mathutils import Matrix, Vector
from pathlib import Path
import sys

assets, out = map(Path,sys.argv[1:3])
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.render.threads_mode='FIXED'
sc.render.threads=6
sc.cycles.samples=4
sc.cycles.use_denoising=True
sc.cycles.max_bounces=2
sc.render.film_transparent=True
sc.render.use_persistent_data=True
sc.render.resolution_x,sc.render.resolution_y=720,520
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGBA'
sc.view_settings.view_transform='AgX'
sc.world=bpy.data.worlds.new('Fill')
sc.world.color=(.42,.46,.56)
def new(name,data=None):
    o=bpy.data.objects.new(name,data)
    sc.collection.objects.link(o)
    return o
def material(name,color,m=0,r=.36,glow=0):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    node=mat.node_tree.nodes.get("Principled BSDF")
    for key,value in {'Base Color':(*color,1),'Metallic':m,'Roughness':r,'Emission Color':(*color,1),'Emission Strength':glow}.items():
        node.inputs[key].default_value=value
    return mat
def Rx(x):return Matrix.Rotation(math.radians(x),4,'X')
def Ry(x):return Matrix.Rotation(math.radians(x),4,'Y')
def Rz(x):return Matrix.Rotation(math.radians(x),4,'Z')
def move(x,y,z=0):return Matrix.Translation((x,y,z))
def box(parent,name,xyz,size,mat,r=0):
    bpy.ops.mesh.primitive_cube_add(size=1)
    ob=bpy.context.object
    ob.name=name
    ob.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    ob.parent=parent
    ob.location=xyz
    ob.data.materials.append(mat)
    if r:
        mod=ob.modifiers.new('Fillet','BEVEL')
        mod.width=r;mod.segments=5
        ob.modifiers.new('Normals','WEIGHTED_NORMAL')
    return ob
def pill(parent,a,b,r,mat,depth=1):
    a=Vector(a);b=Vector(b)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=16)
    ob=bpy.context.object
    ob.parent=parent
    ob.location=(a+b)/2
    ob.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    ob.scale=(r,r*depth,(b-a).length/2+r*.58)
    ob.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    return ob
def area(name,xyz,rgb,size,strength):
    data=bpy.data.lights.new(name,'AREA')
    ob=new(name,data);ob.location=xyz
    data.shape='DISK';data.size=size;data.energy=strength;data.color=rgb
    ob.rotation_euler=(-ob.location).to_track_quat('-Z','Y').to_euler()
area("Softbox",(-115,130,155),(1,.92,.84),130,410000)
area("Turquoise edge",(20,110,-130),(.14,.92,1),110,610000)
area("Warm bounce",(160,-110,55),(1,.72,.45),90,250000)
camera=new("Player",bpy.data.cameras.new("Camera"))
camera.location=(0,0,590)
camera.data.type='ORTHO'
camera.data.ortho_scale=187
sc.camera=camera
rig=new('Wrist')
device=new('Motion')
device.parent=rig
bpy.ops.wm.stl_import(filepath=str(assets/'models/ai-passport-reference/2026-09-18/ai-passport-solid-reference.stl'))
shell=bpy.context.object
shell.parent=device
shell.name='AI Passport • Motion'
case=material('Graphite rail',(.145,.182,.202),.54,.27)
cover=material('Face',(.06,.08,.105),.06,.34,.42)
nt=cover.node_tree
node=nt.nodes.get("Principled BSDF")
tex=nt.nodes.new('ShaderNodeTexImage')
tex.image=bpy.data.images.load(str(assets/'guides/p20/p20-motion-front-live.webp'))
tex.image.pack()
nt.links.new(tex.outputs[0],node.inputs['Base Color'])
nt.links.new(tex.outputs[0],node.inputs['Emission Color'])
shell.data.materials.append(case);shell.data.materials.append(cover)
uv=shell.data.uv_layers.new()
for poly in shell.data.polygons:
    if poly.center.z>2.4 and poly.normal.z>.15:
        poly.material_index=1
    for li in poly.loop_indices:
        v=shell.data.vertices[shell.data.loops[li].vertex_index].co
        uv.data[li].uv=(v.x/60+.5,(v.y+.2)/96+.5)
black=material('Socket',(.012,.019,.026),.1)
gold=material('Side buttons',(.97,.52,.09),.45,.26)
light=material('Key pressed',(1,.33,.015),.18,.33,2)
cyan=material('Teal inlay',(.028,.49,.42),.34,.25,.19)
for x in [-1,1]:
    box(device,'Rail',(x*29.87,-.2,-.1),(.21,81,2.8),case,.1)
box(device,'USB-C',(-30.05,-1,-.1),(.38,10,3.5),black,.17)
box(device,'USB-C tongue',(-30.26,-1,-.1),(.16,7.4,.65),case,.07)
keys=[]
for i,y in enumerate([29,14,-1]):
    keys.append(box(device,'Key '+str(i),(30.42,y,0),(2.45,10,3.2),gold,1.18))
# Layered technical gloves. Fingers wrap behind the short edges, thumbs
# land on the face rim. Independent fingertip presses the lower key.
glove=material('Navy neoprene',(.041,.073,.119),.09,.53)
panel=material('Raised knuckle',(.095,.155,.208),.14,.47)
trim=material('Textile edge',(.245,.31,.32),.19,.47)
pair=new('Two hands');pair.parent=rig
for h in [-1,1]:
    def pad(a,b,r,mat=glove,d=1):return pill(pair,(a[0]*h,*a[1:]),(b[0]*h,*b[1:]),r,mat,d)
    pad((52,-8,-9),(66,-33,-4),16,glove,.81)
    pad((69,-36,-4),(86,-63,0),14,glove)
    pad((63,-27,-5),(68,-34,-5),16,panel)
    pad((64,-31,-5),(65,-32,-5),16.4,cyan)
    for j in range(4):
        y=17-j*10
        pad((34,y,-10),(52,y-2,-8),5.5,panel)
        pad((51,y,-8),(55,y-6,-2),5.5,glove)
    pad((61,-14,0),(50,-1,6),8.7,glove)
    pad((50,-1,6),(41,10,9),6.45,panel)
    pad((46,5,12),(42,9,13),3.2,glove,.55)
    pad((60,-9,5),(52,-4,9),1.1,cyan)
one=new('One hand');one.parent=rig
pill(one,(4,-41,-10),(35,-43,-7),14,glove)
pill(one,(31,-43,-7),(65,-74,-11),16,glove)
pill(one,(36,-47,-7),(44,-55,-7),17,panel)
pill(one,(36,-47,-7),(38,-49,-7),17.1,cyan)
for j in range(4):
    y=-14-j*10
    pill(one,(-30,y,-4),(18,y-6,-10),5.7,glove)
    pill(one,(-31,y,-3),(-26,y,6),5.65,panel)
pill(one,(32,-39,-4),(32,-20,5),9,glove)
pill(one,(32,-20,5),(15,-11,9),7.2,panel)
pill(one,(24,-15,13),(16,-12,14),3.3,glove,.57)
finger=new('Index');finger.parent=pair
pill(finger,(-51,-17,-12),(-27,-32,-6),6.4,glove)
pill(finger,(-30,-31,-6),(-13,-37,-4),5.3,panel)
pill(finger,(-14,-37,-4),(0,-36,1),5.35,glove)
def pose(name,t):
    dual=name in ('grip','left','right','down','up','item')
    for group,visible in [(pair,dual),(one,not dual and name not in ('home','flat'))]:
        for ob in group.children_recursive: ob.hide_render=not visible
    for ob in finger.children:ob.hide_render=name!='item'
    finger.location.y=-6*(1-t)
    device.rotation_euler.z=-pi/2 if dual else 0
    camera.data.ortho_scale=185 if dual else 195
    for i,k in enumerate(keys):
        active=(i==2 and name=='item') or (i==1 and name=='wand')
        k.data.materials[0]=light if active and t>.3 else gold
        k.location.x=30.42-(t if active else 0)
    if name=='home':
        matrix=Ry(-33+20*t)@Rx(-5)
        camera.data.ortho_scale=151
    elif name=='flat':
        matrix=Ry(-18)@Rx(-13-46*t)
        camera.data.ortho_scale=153
    elif dual:
        matrix=move(0,5)@Rx(-8)
        if name=='grip':matrix=move(0,4)@Rx(-28*(1-t)-5)@Ry(-12*(1-t))
        if name in ('left','right'):matrix=move(0,4)@Rz((23 if name=='left' else -23)*t)@Rx(-6)
        if name in ('up','down'):matrix=move(0,4)@Ry(-47)@Rx(-36*t if name=='up' else 36*t)
        if name=='item':matrix=move(0,15)@Rx(-33)
    else:
        def arc(turn,pitch,yaw=0):
            return move(0,-12)@Rz(turn)@Ry(yaw)@Rx(pitch)@move(0,24)
        matrix=arc(0,-9,-26)
        if name=='wand':matrix=arc(3,-17,-61)
        if name=='spell':matrix=arc(26-52*t,-17,-51)
        if name=='rod':
            matrix=move(21,-19)@Ry(60)@Rx(-82+49*t)@move(0,28)
        if name=='reel':matrix=arc(25*cos(t*2*pi),-46+23*sin(t*2*pi),-18)
        if name=='forehand':matrix=arc(-45+56*t,-8-45*t,-24+35*t)
        if name=='backhand':matrix=arc(41-59*t,-10-46*t,26-35*t)
        if name=='drop':matrix=arc(-8+10*t,-15-24*t,-28)
        if name=='fast':matrix=arc(-22+38*t,10-78*t,-22)
    rig.matrix_world=matrix
    bpy.context.view_layer.update()
poses={'home':10,'flat':12,'grip':12,'left':15,'right':15,'down':16,'up':16,'item':8,'rod':21,'reel':30,'forehand':16,'backhand':16,'drop':12,'fast':16,'wand':7,'spell':17}
out.mkdir(exist_ok=True,parents=True)
for name in sys.argv[3:] or list(poses):
    n=poses[name]
    for i in range(n):
        path=out/f'{name}-{i:02}.png'
        if path.exists():continue
        pose(name,i/(n if name=='reel' else n-1))
        if name=='grip' and i==0: bpy.ops.wm.save_as_mainfile(filepath=str(out.parent/'motion.blend'))
        sc.render.filepath=str(path)
        bpy.ops.render.render(write_still=True)
        print('rendered',path.name,flush=True)
