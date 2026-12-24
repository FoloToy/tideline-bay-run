"""Wordless hand loops for the big screen, one per game, all with the gloves of the lessons.

Run with bpy from the repository root:
  python tools/hands-loop.py <web asset root> <frame directory> [game[:move] ...] [--every N]

Every move starts and ends in the hold it teaches. Nothing turns the pad over first,
because players copied that. Beside every frame a small JSON file says where the pad's
screen and keys ended up, so build-hands.py can light the screen in any language.
"""
import json, sys
from math import pi, sin
from pathlib import Path

args = sys.argv[1:]
every = int(args[args.index('--every') + 1]) if '--every' in args else 1
if '--every' in args: del args[args.index('--every'):args.index('--every') + 2]
wanted = args[2:]
frames_dir = Path(args[1])

# The scene, materials, gloves and the pad come from the lesson model.
source = Path(__file__).with_name('lesson-model.py').read_text()
scene = source[:source.index('\nposes={')]
sys.argv = ['lesson-model.py', args[0], args[1]]
exec(compile(scene, 'lesson-model.py', 'exec'))
reach = 141  # The rod's fingers reuse this name for something else.

sc.render.resolution_x, sc.render.resolution_y = 1000, 690
sc.cycles.samples = 24
FPS = 25
prefs = bpy.context.preferences.addons['cycles'].preferences
try:
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = d.type == 'METAL'
    if any(d.use for d in prefs.devices): sc.cycles.device = 'GPU'
except TypeError: pass  # Not a Mac: the CPU gives the same picture.

# The photo on the pad shows its own menu, upright. Cover it with a dark screen.
LCD = ((-19.1, 35.7), (11.1, 35.7), (-19.1, -6.4))
front = max(v.co.z for v in shell.data.vertices)
dark = material('Screen, off', (0, 0, 0), 0, 1)
dark.node_tree.nodes.get('Principled BSDF').inputs['Specular IOR Level'].default_value = 0
glass = box(device, 'Screen', (-4, 14.65, front + .06), (30.4, 42.3, .1), dark)
# The winding move shows a second pad, the still rod. It needs the same cover.
glass_rod = glass.copy(); sc.collection.objects.link(glass_rod); glass_rod.parent = rod_reference

# The outer key on the right, for games that use both thumbs.
finger_right = new('Index right'); finger_right.parent = pair
pill(finger_right, (62, -20, -12), (47, -33, -6), 6.4, glove)
pill(finger_right, (49, -32, -6), (37, -37, -4), 5.3, panel)
pill(finger_right, (38, -37, -4), (29, -36, 1), 5.35, glove)

# A wand is held higher up, with the thumb along the rail on the top key.
thumb_low = [ob for ob in one.children if min((ob.location - Vector(p)).length for p in ((32, -29.5, .5), (23.5, -15.5, 7), (20, -13.5, 13.5))) < .5]
thumb_high = new('Thumb on the top key'); thumb_high.parent = one
pill(thumb_high, (34, -39, -4), (38, -17, 3), 9, glove)
pill(thumb_high, (38, -17, 3), (35, 3, 6), 7.4, panel)
thumb_nail = pill(thumb_high, (36, -3, 11), (34, 4, 11), 3.2, glove, .57)

def ease(x):
    x = max(0, min(1, x))
    return x * x * (3 - 2 * x)
def there_and_back(u, a=.16, b=.4, c=.62, d=.86):
    """0 at rest, 1 while the movement is held."""
    return ease((u - a) / (b - a)) - ease((u - c) / (d - c))
def taps(u, at=(.28, .62), width=.1):
    return max(ease(1 - abs(u - t) / width) for t in at)
def swing(u):
    """A short wind-up, a quick stroke through the shuttle, a calm return."""
    if u < .3: return -.0 + .0 * u
    if u < .46: return ease((u - .3) / .16)
    if u < .66: return 1
    return 1 - ease((u - .66) / .26)

now = [None, 0]
def press(index, depth):
    now[:] = [index, depth]
    for i, k in enumerate(keys):
        on = i == index and depth > .35
        k.data.materials[0] = light if on else gold
        k.location.x = 30.42 - (depth if i == index else 0)

def breathe(u): return sin(u * 2 * pi)

def two_hands(u, roll=0, pitch=0, side=0, key=None, depth=0):
    pose('left', 0)
    for ob in finger.children: ob.hide_render = key != 2
    for ob in finger_right.children: ob.hide_render = key != 0
    finger.location.y = finger_right.location.y = -5 * (1 - depth)
    press(key, depth)
    camera.data.ortho_scale = 186
    rig.matrix_world = move(0, 7) @ Ry(side) @ Rz(roll) @ Rx(-6 + pitch)
    bpy.context.view_layer.update()

def one_hand(turn=0, pitch=0, yaw=0, key=None, depth=0, scale=176, wand=False):
    pose('forehand', 0)
    one.location.y = 24 if wand else 0
    for ob in thumb_low: ob.hide_render = wand
    for ob in thumb_high.children: ob.hide_render = not wand
    for ob in finger_right.children: ob.hide_render = True
    press(key, depth)
    camera.data.ortho_scale = scale
    rig.matrix_world = move(-2, -13) @ Rz(turn) @ Ry(yaw) @ Rx(pitch) @ move(0, 24)
    bpy.context.view_layer.update()

def rod(t, key=None, depth=0, side=True):
    pose('rod', t, side)
    # Slide the pad back in the hand until the thumb rests on the top key.
    rig.matrix_world = rig.matrix_world @ move(0, -14, 0)
    now[:] = [key, depth]
    for ob in finger_right.children: ob.hide_render = True
    for i, k in enumerate(keys):
        on = i == key and depth > .35
        k.data.materials[0] = mid if on else rail
        k.location.x = 30.42 - (depth if i == key else 0)
    camera.data.ortho_scale = 214 if side else 211
    bpy.context.view_layer.update()

def reel(u):
    pose('reel', u * 2 % 1)
    now[:] = [None, 0]
    for ob in finger_right.children: ob.hide_render = True
    bpy.context.view_layer.update()

mix = lambda a, b, t: a + (b - a) * t
MOVES = {
    'race': [
        (2.6, lambda u: two_hands(u, roll=1.2 * breathe(u))),
        (2.6, lambda u: two_hands(u, roll=24 * there_and_back(u))),
        (2.6, lambda u: two_hands(u, roll=-24 * there_and_back(u))),
        (2.6, lambda u: two_hands(u, side=-40, pitch=-32 * there_and_back(u))),
        (2.6, lambda u: two_hands(u, side=-40, pitch=32 * there_and_back(u))),
        (2.4, lambda u: two_hands(u, pitch=-20, key=2, depth=taps(u))),
    ],
    'gold-trail': [
        (2.6, lambda u: two_hands(u, roll=1.2 * breathe(u))),
        (2.6, lambda u: two_hands(u, roll=24 * there_and_back(u))),
        (2.6, lambda u: two_hands(u, roll=-24 * there_and_back(u))),
        (2.4, lambda u: two_hands(u, pitch=-20, key=0, depth=taps(u, (.3, .52)))),
        (2.4, lambda u: two_hands(u, pitch=-20, key=2, depth=taps(u, (.42,)))),
    ],
    'badminton': [
        (2.6, lambda u: one_hand(turn=-6 + 1.5 * breathe(u), pitch=-9, yaw=-24)),
        (2.4, lambda u: one_hand(turn=mix(-6, -44, ease(u / .28)) + 56 * swing(u) - 0, pitch=mix(-9, -8, ease(u / .28)) - 44 * swing(u), yaw=-24 + 34 * swing(u))),
        (2.4, lambda u: one_hand(turn=mix(-6, 40, ease(u / .28)) - 58 * swing(u), pitch=-9 - 44 * swing(u), yaw=mix(-24, 24, ease(u / .28)) - 34 * swing(u))),
        (2.4, lambda u: one_hand(turn=-8 + 10 * there_and_back(u), pitch=-15 - 26 * there_and_back(u), yaw=-28)),
        (2.4, lambda u: one_hand(turn=mix(-6, -22, ease(u / .28)) + 38 * swing(u), pitch=mix(-9, 12, ease(u / .28)) - 80 * swing(u), yaw=-22)),
    ],
    'fishing': [
        (2.6, lambda u: rod(.03 + .03 * breathe(u))),
        (3.0, lambda u: rod(mix(0, .92, ease((u - .14) / .3)) * (1 - ease((u - .54) / .14)), key=0, depth=ease((u - .04) / .08) - ease((u - .62) / .06))),
        (2.6, lambda u: rod(.85 * (ease((u - .34) / .12) - ease((u - .74) / .22)))),
        (3.0, reel),
    ],
    'magic': [
        (2.6, lambda u: one_hand(turn=3 + 1.5 * breathe(u), pitch=-14, yaw=-46, scale=172, wand=True)),
        (3.0, lambda u: one_hand(turn=mix(3, 27, ease((u - .06) / .18)) - 52 * ease((u - .34) / .3) + 28 * ease((u - .78) / .2), pitch=-15, yaw=-44, key=0, wand=True,
                                 depth=ease((u - .24) / .06) - ease((u - .68) / .06), scale=188)),
        (3.0, lambda u: one_hand(turn=3, pitch=mix(-14, 16, ease((u - .06) / .18)) - 44 * ease((u - .34) / .3) + 14 * ease((u - .78) / .2), yaw=-44, key=0, wand=True,
                                 depth=ease((u - .24) / .06) - ease((u - .68) / .06), scale=188)),
    ],
}
def shoot(path, second=False, wand=False):
    """Renders one frame, with a note of where the screen and the keys are in it."""
    if not wand:
        for ob in thumb_high.children: ob.hide_render = True
    size = sc.render.resolution_x / camera.data.ortho_scale
    matrix = (rod_reference if second else device).matrix_world
    def place(x, y, z):
        p = matrix @ Vector((x, y, z))
        return [round(sc.render.resolution_x / 2 + p.x * size, 2), round(sc.render.resolution_y / 2 - p.y * size, 2)]
    path.with_suffix('.json').write_text(json.dumps({
        'lcd': [place(x, y, front + .1) for x, y in LCD],
        'facing': round((matrix.to_3x3() @ Vector((0, 0, 1))).z, 3),
        'keys': [place(31.6, y, 0) for y in (29, 14, -1)], 'mm': round(size, 3), 'key': now[0], 'depth': round(now[1], 3)}))
    sc.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    print('rendered', path.name, flush=True)

frames_dir.mkdir(parents=True, exist_ok=True)
for game, moves in MOVES.items():
    for index, (seconds, draw) in enumerate(moves):
        if wanted and game not in wanted and f'{game}:{index}' not in wanted: continue
        count = round(seconds * FPS)
        for i in range(0, count, every):
            path = frames_dir / f'{game}-{index}-{i:03}.png'
            if path.exists(): continue
            draw(i / count)
            shoot(path, draw is reel, game == 'magic')

# The practice pictures: one pose from rest to its end, drawn at the speed of the player.
# Asked for as pose:<name>. build-hands.py lays the frames out as one sheet each.
arc = lambda t, turn, pitch, yaw: one_hand(turn=turn[0] + turn[1] * t, pitch=pitch[0] + pitch[1] * t, yaw=yaw[0] + yaw[1] * t, scale=195)
POSES = {
    'grip': (12, lambda t: two_hands(0, pitch=2 - 6 * (1 - t))),
    'left': (15, lambda t: two_hands(0, roll=23 * t)),
    'right': (15, lambda t: two_hands(0, roll=-23 * t)),
    'up': (16, lambda t: two_hands(0, side=-47, pitch=6 - 36 * t)),
    'down': (16, lambda t: two_hands(0, side=-47, pitch=6 + 36 * t)),
    'item': (8, lambda t: two_hands(0, pitch=-20, key=2, depth=t)),
    'forehand': (16, lambda t: arc(t, (-45, 56), (-8, -45), (-24, 35))),
    'backhand': (16, lambda t: arc(t, (41, -59), (-10, -46), (26, -35))),
    'drop': (12, lambda t: arc(t, (-8, 10), (-15, -24), (-28, 0))),
    'fast': (16, lambda t: arc(t, (-22, 38), (10, -78), (-22, 0))),
    'rod': (21, lambda t: rod(t, side=False)),
    'rod-side': (21, lambda t: rod(t)),
    'reel': (30, lambda t: reel(t / 2)),
}
for name, (count, draw) in POSES.items():
    if f'pose:{name}' not in wanted and 'poses' not in wanted: continue
    for i in range(count):
        path = frames_dir / f'pose-{name}-{i:03}.png'
        if path.exists(): continue
        draw(i / (count if name == 'reel' else count - 1))
        shoot(path, name == 'reel')
