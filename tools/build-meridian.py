"""Build the Meridian Court with Blender 4.3 (bpy). No external art assets.

Use python tools/build-meridian.py [--blend path]. Geometry is authored in game
space and stored Z-up in the editor. The game reads quantised geometry, one
palette and the instance transforms rather than a complete Blender scene.
"""
from pathlib import Path
import base64, json, math, struct, argparse
import bpy
from math import cos, sin, pi
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument('--blend', type=Path)
parser.add_argument('--out', type=Path, default=Path(__file__).resolve().parents[1]/'site/dist/magic/meridian.js')
args = parser.parse_args()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
palette = ['303c71','212c55','5778b3','131c45','25366c','6689be','b58960','ffcb76','8adfff','fde4ae','171c39']
materials = []
for i, value in enumerate(palette):
    mat = bpy.data.materials.new(['Wall','Shadow','Trim','Slate','Shingle','Lead','Bronze','Lantern','Astral','Ivory','Recess'][i])
    mat.diffuse_color = tuple((int(value[n:n+2],16)/255)**2.2 for n in (0,2,4)) + (1,)
    mat.use_nodes = True
    core = mat.node_tree.nodes.get('Principled BSDF')
    core.inputs['Base Color'].default_value = mat.diffuse_color
    if i in (7,8,9):
        core.inputs['Emission Color'].default_value = mat.diffuse_color
        core.inputs['Emission Strength'].default_value = 3
    materials.append(mat)

class Module:
    def __init__(self):
        self.verts,self.ix,self.faces,self.paint = [],{},[],[]

    def face(self, paint, *points):
        face = []
        for x,y,z in points:
            p = (round(x,5),round(-z,5),round(y,5))
            if p not in self.ix:
                self.ix[p] = len(self.verts)
                self.verts.append(p)
            face.append(self.ix[p])
        self.faces.append(face)
        self.paint.append(paint)

    def lathe(self, rings, sides=12, ox=0, oz=0):
        last = None
        for radius,y,colour in rings:
            ring = [(ox+radius*sin(2*pi*i/sides),y,oz+radius*cos(2*pi*i/sides)) for i in range(sides)]
            if last:
                for j in range(sides):
                    self.face(colour,last[j-1],last[j],ring[j],ring[j-1])
            last = ring

    def window(self,x,y,z,w,h,a,lit):
        for scale,lift,c in [(1.28,0,6),(1.17,.009,10),(.85,.018,lit)]:
            def point(dx,dy):
                return (x+cos(a)*dx*scale+sin(a)*lift,y+dy*scale,z-sin(a)*dx*scale+cos(a)*lift)
            self.face(c,point(-w,-h),point(w,-h),point(w,h*.54),point(0,h),point(-w,h*.54))

    def save(self,name,instances):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts,[],self.faces)
        for mat in materials:
            mesh.materials.append(mat)
        for poly,c in zip(mesh.polygons,self.paint):
            poly.material_index = c
        mesh.update()
        mesh.calc_loop_triangles()
        for i,(x,y,z,k) in enumerate(instances):
            obj=bpy.data.objects.new(f'{name} {i+1:02}',mesh)
            scene.collection.objects.link(obj)
            obj.location = (x,-z,y)
            obj.scale = (k,k,k)
        # One packed source per architectural module. Face colours are
        # illuminated at build time to keep the WebGL path to one draw.
        pack = bytearray(struct.pack('<H',len(mesh.vertices)))
        for vert in mesh.vertices:
            x,z,y = vert.co
            pack.extend(struct.pack('<hhh',round(2000*x),round(2000*y),round(-2000*z)))
        for tri in mesh.loop_triangles:
            n = tri.normal
            moon = max(0,n.dot(Vector((-.69,-.26,.66))))
            ink = tri.material_index
            power = .58+.84*moon
            if ink in (7,8,9):
                power = [1.32,.68,1.62][ink-7]
            pack.extend(struct.pack('<HHHBB',*tri.vertices,ink,round(power*80)))
        parts.append((base64.b64encode(pack).decode(),instances))
        print(name,len(mesh.vertices),'vertices',len(mesh.loop_triangles),'triangles x',len(instances))

parts=[]
spire=Module()
rings=[(.99,-5,1),(.97,-1.8,1),(1.06,-1.71,2),(1.06,-1.6,6),(.95,-1.56,3),
       (.95,.31,0),(1.04,.4,2),(1.06,.47,6),(.92,.52,3),(.92,1.91,0),
       (1.03,2.11,2),(1.12,2.16,3),(1.15,2.27,6),(.91,2.35,1),(.91,3.48,0),
       (1.22,3.59,1),(1.22,3.67,6)]
for i in range(7):
    s=(i+1)/7
    r=1.16*(1-s)**1.34+.058
    y=3.67+2.56*s
    rings.extend([(r,y,3+i%2),(r+.038,y+.034,5 if i%3==0 else 4)])
rings.extend([(.05,6.48,6),(.103,6.54,7),(.04,6.62,9),(.008,7,6)])
spire.lathe(rings)
for j in range(12):
    a=(j+.5)*pi/6
    for k,(r,y,h) in enumerate([(.93,-.62,.43),(.91,1.22,.46),(.89,2.96,.32)]):
        for dx in (-.092,.092):
            spire.window(r*sin(a)+dx*cos(a),y,r*cos(a)-dx*sin(a),.054,h,a,
                         10 if (j*5+k*7+(dx>0))%5<2 else [7,9,8,7][(j+k)%4])
    if j%2==0:
        x,z=sin(a),cos(a)
        spire.lathe([(.09,.4,0),(.106,2.05,2),(.24,2.2,6),(.214,3.19,0),(.26,3.26,6),(.01,4.38,3),(.038,4.41,7),(.01,4.5,9)],6,x,z)
        spire.window(1.21*x,2.83,1.21*z,.042,.23,a,7)
spire.save('Lantern tower',[(-13,-1,-14,1.31),(-9.7,-1.4,-12,1.02),(-7.4,-1.5,-14,.83),(-5.86,-1.96,-12,.65),
                             (-4.75,-2.21,-13,.56),(.84,-1.76,-15,.76),(2.35,-1.37,-14,.85),(4.58,-.14,-13,1.26),
                             (6.43,-1.08,-12,.69),(8.26,-1.7,-14,.89),(11.14,-.61,-13,1.25),(13.8,-.7,-14,1.1)])
bridge=Module()
for side in (-1,1):
    for i in range(12):
        def arch(j):
            u=j/12
            return (side*(1-(1-u)**1.51),.18-u*.77-u*u*1.46)
        a,b=arch(i),arch(i+1)
        bridge.face(0,(*a,.22),(*b,.22),(b[0],.39,.22),(a[0],.39,.22))
        bridge.face(1,(*a,-.21),(*b,-.21),(*b,.22),(*a,.22))
        bridge.face(6,(*a,.23),(*b,.23),(b[0],b[1]+.06,.23),(a[0],a[1]+.06,.23))
    for k in range(3):
        bridge.window(side*(.16+k*.33),.73,.23,.061,.214,0,7 if k else 8)
for y,h,ink in [(.34,.07,6),(.41,.64,1),(1.05,.06,6)]:
    bridge.face(ink,(-1,y,.22),(1,y,.22),(1,y+h,.22),(-1,y+h,.22))
bridge.face(3,(-1,1.11,.31),(1,1.11,.31),(1,1.49,0),(-1,1.49,0))
bridge.save('Arcade',[(i*2,-1.14,-11.3,1) for i in range(-7,8)]+[(i*2+.3,.32,-14,1) for i in [1,2,3,4,5,-5,-4]])

if args.blend:
    bpy.ops.object.camera_add(location=(0,-11,3.6))
    cam=bpy.context.object
    cam.rotation_euler=(Vector((0,0,1.6))-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=38
    scene.camera=cam
    bpy.ops.object.light_add(type='SUN',rotation=(.7,-.8,0))
    bpy.context.object.data.energy=2.3
    scene.world=bpy.data.worlds.new('Night')
    scene.world.color=(.026,.047,.121)
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()),compress=True)
js="""/* Generated by tools/build-meridian.py. Original Meridian Court modules. */
window.addMeridianCourt=function(scene){
  const T=window.THREE,positions=[],colors=[];
  const palette=PALETTE.map(c=>new T.Color('#'+c));
  for(const [data,instances] of MODULES){
    const raw=new DataView(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
    const start=2+6*raw.getUint16(0,true);
    for(const [x,y,z,k] of instances){
      for(let i=start;i<raw.byteLength;i+=8){
        const c=palette[raw.getUint8(i+6)], power=raw.getUint8(i+7)/80;
        for(let j=i;j<i+6;j+=2){
          const t=2+raw.getUint16(j,true)*6;
          positions.push(x+raw.getInt16(t,true)*k/2000,y+raw.getInt16(t+2,true)*k/2000,z+raw.getInt16(t+4,true)*k/2000);
          colors.push(c.r*power,c.g*power,c.b*power);
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const court=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  court.name='Meridian Court';scene.add(court);
};
"""
args.out.write_text(js.replace('PALETTE',json.dumps(palette)).replace('MODULES',json.dumps(parts)))
