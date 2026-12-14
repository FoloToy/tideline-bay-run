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
# P2 is held edge-on in the left hand, with the thumb alongside the
# button rail. The wrist is the pivot. Only the tip draws a full loop.
reel_path=new('Left hand • winding path')
guide=material('Winding marks',(.04,.8,.65),.12,.3,1.15)
def reel_tip(t):
    a=t*2*pi
    return (-8+26*cos(a)-12*sin(a),15+39*sin(a))
rod_reference=new('Right hand • steady rod')
rod_hand=new('Rod • right side grip')
reel_grip=new('Left hand • edge grip')
reel_arm=new('Left forearm')
wrist=Vector((-69,-74,32))
reach=141
if not sys.argv[3:] or {'rod','reel'}.intersection(sys.argv[3:]):
    # The rod stays still at camera right. Only P2 circles at its side.
    for part in device.children:
        copy=part.copy()
        sc.collection.objects.link(copy)
        copy.parent=rod_reference
    rod_reference.matrix_world=move(71,22,-135)@Rz(17)@Ry(-24)@Rx(-21)
    # Anatomical grips in millimetres. Each row describes an elliptical
    # cross-section through a joint. Parallel transport prevents the profile
    # from twisting around a bent finger. Fuse the phalanges, webbing and
    # palm before smoothing, so the back of the hand has one continuous skin.
    def form(parent,name,sections,cloth=glove,across=(1,0,0)):
        pts=[Vector(row[:3]) for row in sections]
        count=16
        verts,faces=[],[]
        u=Vector(across)
        for i,p in enumerate(pts):
            axis=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
            u=(u-u.dot(axis)*axis).normalized()
            v=axis.cross(u)
            a,b=sections[i][3:]
            for j in range(count):
                angle=2*pi*j/count
                verts.append(p+u*(a*cos(angle))+v*(b*sin(angle)))
                if i:
                    k=(i-1)*count+j
                    n=(i-1)*count+(j+1)%count
                    faces.append((k,n,n+count,k+count))
        faces.extend([list(reversed(range(count))),list(range(len(verts)-count,len(verts)))])
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(verts,[],faces)
        ob=new(name,mesh)
        ob.parent=parent
        mesh.materials.append(cloth)
        for poly in mesh.polygons:poly.use_smooth=True
        sub=ob.modifiers.new('Contour','SUBSURF')
        sub.levels=sub.render_levels=2
        return ob
    def fuse(parts):
        bpy.ops.object.select_all(action='DESELECT')
        for obj in parts:
            obj.select_set(True)
        active=bpy.context.view_layer.objects
        active.active=parts[0]
        bpy.ops.object.convert(target='MESH')
        bpy.ops.object.join()
        hand=active.active
        hand.data.remesh_voxel_size=.78
        bpy.ops.object.voxel_remesh()
        bpy.ops.object.shade_smooth()
        smooth=hand.modifiers.new('Webbing','SMOOTH')
        smooth.factor=.85
        smooth.iterations=16
        return hand
    def stitch(parent,hand,xy,radius,thread):
        # Drape a seam over the smoothed glove, also on a bent wrist.
        spline=bpy.data.curves.new('Welt','CURVE')
        spline.dimensions='3D'
        spline.bevel_depth=radius
        spline.bevel_resolution=2
        obj=new('Sewn welt',spline)
        obj.parent=parent
        spline.materials.append(thread)
        line=spline.splines.new('POLY')
        path=[]
        for a,b in zip(xy,xy[1:]):
            for i in range(12):
                p=Vector(a).lerp(Vector(b),i/12)
                hit,point,normal,_=hand.ray_cast((p.x,p.y,70),(0,0,-1))
                if hit:path.append(point+normal*(radius*.14))
        line.points.add(len(path)-1)
        for point,co in zip(line.points,path):point.co=(*co,1)
    def sleeve(parent,transform):
        for label,a,b,width,cloth in [
                ('Forearm',-125,-12,23,glove),('Cuff',-32,-5,25,panel),
                ('Binding',-28,-25,25.6,cyan),('Hem',-9,-6,24.7,glove)]:
            ob=form(parent,label,[(0,z,0,w,w*.79) for z,w in
                [(a,width*.93),(a+.6,width),(b-.6,width),(b,width*.97)]],cloth)
            ob.matrix_basis=transform
    reel_arm.location=wrist
    sleeve(reel_arm,move(0,6,1)@Rx(-9))
    # The card spans x = ±3, z = -60..0. The thumb rests on the
    # button rail, the index presses the opposite face. The outer three
    # fingers tuck away from the viewer, below the index and into the palm.
    left=[
        form(reel_grip,'Left • metacarpals',[
            (0,-19,1,20,14),(0,-4,1,21,16),(-5,14,2,24,17),
            (-14,34,1,32,21),(-20,50,1,30,20),(-23,62,3,24,15),
            (-24,70,5,18,12),(-22,74,5,11,8)]),
        form(reel_grip,'Left • index',[
            (-20,46,9,12,11),(-23,66,11,11,10),(-24,76,11,10,10),
            (-23,82,10,9,9),(-19,89,8,8.8,8.5),(-14,98,5,8.4,8.1),
            (-11,103,2,8.3,8.3),(-10,105,-5,7.3,7.6),
            (-10,105,-15,7.2,7.4),(-10,103,-22,6,6),(-10,100,-25,3,3)]),
        form(reel_grip,'Left • thumb saddle',[
            (0,4,1,14,12),(3,24,6,17,13),(6,39,10,15,13),
            (8,55,11,11.3,10.5),(9,63,10,10.6,10.5),
            (8,76,9,9.4,9.1),(8,86,8,9.6,9.5),
            (7,95,7,9,8.4),(5,104,7,8.3,7.9),(4,110,7,6,5.8),
            (4,112,7,3.1,3)]),
        form(reel_grip,'Left • thumb web',[
            (-6,22,8,16,8),(-6,42,12,20,8),(-7,54,12,19,7),
            (-9,62,11,16,6),(-9,67,10,8,3)]),
    ]
    for name,x,y,z,r in [('Middle',-36,65,4,9.1),('Ring',-41,56,-6,8.4),('Little',-37,46,-11,7.2)]:
        left.append(form(reel_grip,'Left • '+name,[
            (x*.69,y-24,1,r*1.4,r*1.5),(x,y-6,z,r*1.14,r*1.15),
            (x,y+3,z,r*1.12,r*1.1),(x+1,y+10,z-4,r,r),
            (x+5,y+17,z-16,r*.93,r*.95),(x+9,y+19,z-25,r*.97,r),
            (x+16,y+19,z-31,r*.95,r*.97),(-17,y+13,z-35,r*.9,r*.89),
            (-11,y+7,z-35,r*.85,r*.84),(-10,y+1,z-31,r*.72,r*.72),(-10,y,z-28,3,3)]))
    back=fuse(left)
    bpy.context.view_layer.update()
    stitch(reel_grip,back,[(-17,0),(-23,21),(-30,33),(-37,47),(-36,60)],.58,panel)
    stitch(reel_grip,back,[(14,9),(7,32),(-5,48),(-7,59)],.58,panel)
    stitch(reel_grip,back,[(-21,25),(-12,32),(-6,27)],1.28,cyan)
    stitch(reel_grip,back,[(-20,32),(-13,37),(-8,34)],.68,trim)
    # The right hand holds the rod still at the lower half of the face.
    right=[
        form(rod_reference,'Right • palm',[
            (58,-65,-9,20,16),(44,-47,-10,22,16),(34,-35,-14,27,17),
            (21,-26,-19,31,16),(5,-20,-19,29,14),(-5,-17,-19,24,11)],across=(0,1,0)),
        form(rod_reference,'Right • thumb',[
            (39,-41,-12,15,14),(39,-29,-5,14,13),(37,-17,5,12,12),
            (35,-9,10,10,10),(32,-2,12,9.1,9.1),(29,2,12,9.3,9),
            (23,7,11,8.7,8.4),(17,11,10,7,7.3),(14,12,10,3.6,4)],across=(0,0,1))]
    for j,(y,x,r) in enumerate([(9,-21,7.2),(-9,-20,7.5),(-24,-24,6.9),(-38,-28,6.2)]):
        right.append(form(rod_reference,'Right • digit '+str(j),[
            (15,y-7,-19,r*1.35,12),(-8,y-2,-17,r*1.16,10),(-24,y,-14,r,r),
            (-33,y,-12,r,r),(-37,y,-7,r,r),(-37,y,-1,r*.95,r*.95),
            (-35,y,5,r*.93,r*.93),(-31,y-1,9,r*.89,r*.88),(x,y-3,10,r*.86,r*.84),
            (x+4,y-4,10,3.2,3.2)],across=(0,1,0)))
    front=fuse(right)
    bpy.context.view_layer.update()
    stitch(rod_reference,front,[(31,-12),(36,-16),(39,-26),(45,-34),(54,-42)],.65,panel)
    sleeve(rod_reference,move(55,-60,-10)@Rz(39)@Rx(-13))
    for i in range(30):
        x,y=reel_tip(i/30)
        pill(reel_path,(x,y,-148),(x,y,-147),1.1 if i%5 else 1.6,guide)
    marker=pill(reel_path,(0,0,51),(0,0,53),3.6,light)
# The rod is held on its narrow edge. In grip coordinates the device
# spans x = ±3, z = ±30, long axis +Y. The far end rises about the wrist.
if not sys.argv[3:] or 'rod' in sys.argv[3:]:
    rail=material('Orange side keys',(1,.155,.014),.12,.38,.38)
    mid=material('Middle key',(1,.34,.035),.14,.32,1.18)
    right=[
        form(rod_hand,'Rod • palm',[
            (20,-76,-4,18,16),(21,-61,-4,21,18),(19,-51,-3,20,22),
            (17,-36,-2,17,28),(17,-19,-4,15,28),(16,-6,-6,13,24),
            (15,6,-8,10,19),(14,12,-9,6,12)]),
        form(rod_hand,'Rod • thenar',[
            (20,-62,0,20,16),(19,-42,8,18,20),(18,-29,13,16,17),
            (16,-22,16,14,16),(12,-9,18,10,11)]),
        form(rod_hand,'Rod • thumb',[
            (21,-45,6,16,18),(20,-30,16,13,13),(18,-19,22,12,12),
            (14,-14,29,11,10),(9,-8,35,10.1,9.4),(4,-3,38,9.6,8.8),
            (3,3,39,9.6,8.3),(2,8,38,8.6,7.3),(1,12,36.4,6.1,5.6),
            (1,15,34.7,2.4,2.4)])]
    for j,(y,r,tip) in enumerate([(14,7.6,3),(-7,8.2,1),(-24,7.65,-3),(-39,6.7,-8)]):
        reach=(7,3,1,0)[j]
        right.append(form(rod_hand,'Rod • curled finger '+str(j),[
            (20,y-18,-7,12,14),(20,y-10,-17,r+3,r+2),
            (16,y-6,-29,r+1,r+2),(11,y-4,-36,r,r+1),
            (3,y-2,-39,r,r),(-7,y,-39,r,r),(-13,y+1,-35,r*.98,r),
            (-15,y+2,-27,r*.97,r*.97),(-14-reach*.65,y+2,-19,r*.97,r*.96),
            (-12-reach,y+2,tip-6,r*.85,r*.87),(-10-reach,y+1,tip,r*.82,r*.8),
            (-10-reach,y,tip+4,r*.48,r*.48),(-10-reach,y,tip+5,2,2)],across=(0,1,0)))
    palm=fuse(right)
    bpy.context.view_layer.update()
    stitch(rod_hand,palm,[(31,-48),(30,-34),(26,-20),(21,-9),(19,-4)],.64,panel)
    stitch(rod_hand,palm,[(11,-3),(8,-5),(5,-6),(-2,-9)],.55,panel)
    sleeve(rod_hand,move(18,-51,-3)@Rz(22)@Rx(4))

def pose(name,t,side=False):
    for group in (reel_path,rod_reference,reel_grip,reel_arm):
        for ob in group.children: ob.hide_render=name!='reel'
    for ob in rod_hand.children: ob.hide_render=name!='rod'
    dual=name in ('grip','left','right','down','up','item')
    for group,visible in [(pair,dual),(one,not dual and name not in ('home','flat','reel','rod'))]:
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
            # Keep the two cameras on the same grip and wrist pivot. The
            # first looks down the button rail, the other shows elevation.
            if side:
                camera.data.ortho_scale=220
                view=Matrix(((0,-1,0,0),(0,0,1,0),(-1,0,0,0),(0,0,0,1)))
                camera_pose=move(38,-22,0)@Rx(12)@view
            else:
                camera.data.ortho_scale=211
                camera_pose=move(11,-42,0)@Ry(3)@Rx(-47)
            pivot=camera_pose@Rx(46*t)@move(-17,52,0)
            rod_hand.matrix_world=pivot
            matrix=pivot@Ry(-90)
            for j,k in enumerate(keys):
                k.data.materials[0]=mid if j==1 else rail
        if name=='reel':
            camera.data.ortho_scale=291
            x,y=reel_tip(t)
            marker.location=(x,y,52)
            dx,dy=x-wrist.x,y-wrist.y
            yaw=-math.degrees(math.atan2(dx,dy))
            elevation=-math.degrees(math.acos(min(1,math.hypot(dx,dy)/reach)))
            roll=-1+17*cos(t*2*pi+.35)
            pivot=Matrix.Translation(wrist)@Rz(yaw)@Rx(elevation)@Ry(roll)
            reel_grip.matrix_world=pivot
            matrix=pivot@move(0,reach-48,-30)@Ry(-90)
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
        for view_name in (('rod','rod-side') if name=='rod' else (name,)):
            path=out/f'{view_name}-{i:02}.png'
            if path.exists():continue
            pose(name,i/(n if name=='reel' else n-1),view_name=='rod-side')
            if name=='grip' and i==0: bpy.ops.wm.save_as_mainfile(filepath=str(out.parent/'motion.blend'))
            sc.render.filepath=str(path)
            bpy.ops.render.render(write_still=True)
            print('rendered',path.name,flush=True)
