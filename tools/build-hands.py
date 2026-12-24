"""Turns the frames of hands-loop.py into one silent loop per game and language.

  python tools/build-hands.py <frame directory> <lcd program> <output directory> [game ...]
  python tools/build-hands.py <frame directory> <lcd program> site/dist/motion/lessons poses [name ...]

The second form lays the practice poses out as sheets, four pictures of 400 x 288 to a row.

The pad's screen is drawn by the firmware's own renderer, built for this computer, from the
same commands the games send. So the film shows what a player's pad will show. The lcd
program is pad-lcd.c next to this file, linked with the firmware's main/ directory.
Needs numpy and ffmpeg.
"""
import json, shutil, subprocess, sys
from math import atan2, degrees
from pathlib import Path
import numpy as np

frames, lcd, out = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3])
only = sys.argv[4:]
W, H, FPS = 1000, 690, 25
TEXT, NUMBER, BAR, METER, KEYS, GUARD = 1, 2, 3, 4, 5, 6
KEY = np.array([242, 163, 60], np.float32)

# Upright hands reach the top edge of the render. They stand on the lower edge, a bit smaller.
SIZE = {'badminton': .93, 'magic': .95}

def bars(steer, gas): return [(BAR, 0, 100, steer), (BAR, 1, 100, gas)]
def race(zh, item):
    word = {None: ('拾取道具箱', 'FIND ITEM BOX'), 'boost': ('道具：加速', 'ITEM: BOOST')}[item][0 if zh else 1]
    return dict(rotation=1, lines=['1P 1/3圈 第3名' if zh else '1P LAP 1/3 3RD', '', word],
                widgets=[*bars(*(('转向', '油门') if zh else ('STEER', 'GAS'))), (NUMBER, 2, 0, '时速' if zh else 'KM/H'), (KEYS, 0, 0, '道具|菜单|' if zh else 'ITEM|MENU|')])
def trail(zh, hint):
    return dict(rotation=1, lines=['P1 跑酷' if zh else 'P1 Run', hint[0 if zh else 1], '长按中键菜单' if zh else 'Hold = menu'],
                widgets=[(BAR, 0, 100, '倾斜' if zh else 'Steer'), (NUMBER, 2, 0, '距离米' if zh else 'Dist m'), (KEYS, 0, 0, '躲|菜单|跳' if zh else 'SLD|MENU|JUMP')])
def words(zh, *pairs): return dict(rotation=0, lines=[p[0 if zh else 1] for p in pairs], widgets=[])
court = lambda zh, hint: words(zh, ('P1 潮汐羽球', 'P1 Badminton'), ('3 : 2', '3 : 2'), hint)
wand = lambda zh, name, how: words(zh, name, how, ('按住上键画咒', 'HOLD TOP + DRAW'))

SCREENS = {
    'race': [lambda zh, i=i: race(zh, 'boost' if i == 5 else None) for i in range(6)],
    'badminton': [lambda zh, h=h: court(zh, h) for h in (('准备接球', 'GET READY'), ('正手', 'FOREHAND'), ('反手', 'BACKHAND'), ('吊球', 'DROP SHOT'), ('扣杀', 'SMASH'))],
    'fishing': [
        lambda zh: words(zh, ('听潮 · 钓鱼', 'TIDE FISHING'), ('后带再前甩', 'SWING & CAST'), ('自动收线', 'AUTO REEL')),
        lambda zh: words(zh, ('蓄力', 'CHARGE'), ('80%', '80%'), ('松开抛竿', 'RELEASE')),
        lambda zh: words(zh, ('鱼咬钩了！', 'FISH ON!'), ('现在扬竿', 'LIFT NOW'), ('向上抬！', 'LIFT THE TIP')),
        lambda zh: words(zh, ('转轮', 'REEL'), ('1.6 圈/秒', '1.6 TURN/S'), ('张力 45%', 'TENSION 45%'))],
    'magic': [
        lambda zh: wand(zh, ('魔法学院', 'FOLO MAGIC'), ('下键 = 确认', 'BOTTOM KEY = OK')),
        lambda zh: wand(zh, ('流星击', 'ASTRA'), ('向右一扫', 'SWEEP RIGHT')),
        lambda zh: wand(zh, ('星盾术', 'SCUTUM'), ('向上一挑', 'FLICK UP'))],
    'gold-trail': [lambda zh, h=h: trail(zh, h) for h in (('居中', 'CENTER'), ('< 向左', '< LEFT'), ('向右 >', 'RIGHT >'), ('居中', 'CENTER'), ('居中', 'CENTER'))],
}

drill = lambda zh, name, do, keys='|菜单|退出': dict(rotation=1, lines=[('1P 练习' if zh else '1P DRILL'), name[0 if zh else 1], do[0 if zh else 1]],
    widgets=[(KEYS, 0, 0, keys if zh else {'|菜单|退出': '|MENU|EXIT', '道具||退出': 'ITEM||EXIT'}[keys])])
POSES = {
    'grip': lambda zh: drill(zh, ('握稳', 'HOLD STILL'), ('三键朝下', 'KEYS DOWN')),
    'left': lambda zh: drill(zh, ('向左转', 'TURN LEFT'), ('左手压低', 'LEFT HAND DOWN')),
    'right': lambda zh: drill(zh, ('向右转', 'TURN RIGHT'), ('右手压低', 'RIGHT HAND DOWN')),
    'up': lambda zh: drill(zh, ('加速', 'THROTTLE'), ('顶边往前压', 'TOP EDGE AWAY')),
    'down': lambda zh: drill(zh, ('刹车', 'BRAKE'), ('顶边往回拉', 'TOP EDGE BACK')),
    'item': lambda zh: drill(zh, ('用道具', 'USE ITEM'), ('按最左边的键', 'LEFTMOST KEY'), '道具||退出'),
    'forehand': SCREENS['badminton'][1], 'backhand': SCREENS['badminton'][2], 'drop': SCREENS['badminton'][3], 'fast': SCREENS['badminton'][4],
    'rod': SCREENS['fishing'][0], 'rod-side': SCREENS['fishing'][0], 'reel': SCREENS['fishing'][3],
}

def commands(screen, values):
    say = lambda *b: 'W ' + bytes(b).hex()
    yield say(1, 1, 1, 3, 50)
    yield say(0x22, *[x for v in values for x in int(v).to_bytes(2, 'little', signed=True)])
    for i, line in enumerate(screen['lines']):
        text = line.encode()
        assert len(text) <= 18, line
        yield say(0x10 + i, 1, *text)
    for i, (kind, source, span, label) in enumerate(screen['widgets']):
        text = label.encode()
        assert len(text) <= 14, label
        yield say(0x20, 1, i, kind, source, span, *text)
    yield say(0x21, 1, len(screen['widgets']), screen['rotation'])

screens = {}
def draw(zh, game, index, values):
    """The pad's screen as the player sees it, 240 x 320, light values from 0 to 1."""
    key = (zh, game, index, values)
    if key not in screens:
        work = out / f'lcd-{game}'; work.mkdir(exist_ok=True)
        text = '\n'.join([*commands(SCREENS[game][index](zh), values), 'S now', ''])
        subprocess.run([str(Path(lcd).resolve()), '.', 'zh' if zh else 'en'], input=text.encode(), cwd=work, check=True, capture_output=True)
        raw = (work / 'now.ppm').read_bytes()
        wide, high = map(int, raw[:15].split()[1:3])
        picture = np.frombuffer(raw[-wide * high * 3:], np.uint8).reshape(high, wide, 3).astype(np.float32) / 255
        # Saved the way it is read. The glass itself is upright, with the keys at its right.
        if wide > high: picture = picture.transpose(1, 0, 2)[::-1]
        # Four neighbours at once, because the film shows the screen at two thirds of its size.
        screens[key] = np.pad(picture, ((1, 1), (1, 1), (0, 0)))
    return screens[key]

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
far = np.clip(np.hypot((xx - W / 2) / (W * .62), (yy - H * .47) / (H * .74)), 0, 1)[..., None]
near, edge = np.array([20, 70, 86], np.float32), np.array([7, 18, 26], np.float32)
mix = far * far * (3 - 2 * far)
ground = near * (1 - mix) + edge * mix
# A little fixed grain keeps the large gradient from showing steps after compression.
ground += np.random.default_rng(7).normal(0, .7, (H, W, 1)).astype(np.float32)

def light(canvas, render, info, picture):
    tl, tr, bl = (np.array(p, np.float32) for p in info['lcd'])
    right, down = tr - tl, bl - tl
    det = right[0] * down[1] - right[1] * down[0]
    if info['facing'] < .08 or abs(det) < 60: return
    corners = np.array([tl, tr, bl, tr + bl - tl])
    x0, y0 = np.maximum(np.floor(corners.min(0)).astype(int) - 1, 0)
    x1, y1 = np.minimum(np.ceil(corners.max(0)).astype(int) + 2, (W, H))
    if x0 >= x1 or y0 >= y1: return
    total = np.zeros((y1 - y0, x1 - x0, 3), np.float32)
    spots = [(-.33, -.33), (0, -.33), (.33, -.33), (-.33, 0), (0, 0), (.33, 0), (-.33, .33), (0, .33), (.33, .33)]
    for ox, oy in spots:
        dx, dy = xx[y0:y1, x0:x1] + ox - tl[0], yy[y0:y1, x0:x1] + oy - tl[1]
        u = (dx * down[1] - dy * down[0]) / det * 240 + .5
        v = (dy * right[0] - dx * right[1]) / det * 320 + .5
        inside = (u > 0) & (u < 241) & (v > 0) & (v < 321)
        u, v = np.clip(u, 0, 240.99), np.clip(v, 0, 320.99)
        i, j = u.astype(int), v.astype(int)
        fu, fv = (u - i)[..., None], (v - j)[..., None]
        total += ((picture[j, i] * (1 - fu) + picture[j, i + 1] * fu) * (1 - fv) + (picture[j + 1, i] * (1 - fu) + picture[j + 1, i + 1] * fu) * fv) * inside[..., None]
    # Whatever lies over the black glass in the render, a thumb for one, hides the screen.
    part = render[y0:y1, x0:x1, :3]
    free = np.clip(1.25 - part.max(-1, keepdims=True) / 26, 0, 1)
    glow = min(1, .55 + .5 * info['facing'])
    canvas[y0:y1, x0:x1] += total / len(spots) * free * 255 * glow

def ring(canvas, info):
    if info['key'] is None: return
    x, y = info['keys'][info['key']]
    press = max(0, min(1, info['depth']))
    r = info['mm'] * (6.6 - 1.4 * press)
    d = np.hypot(xx - x, yy - y)
    line = np.exp(-((d - r) / 2.1) ** 2) * (.5 + .5 * press) + np.exp(-(d / (r * 1.5)) ** 2) * .5 * press
    line = np.clip(line, 0, 1)[..., None]
    canvas[:] = canvas * (1 - line) + KEY * line

def turn(info, rest):
    a, b = (np.array(i['lcd'][1]) - np.array(i['lcd'][0]) for i in (info, rest))
    return (degrees(atan2(a[1], a[0]) - atan2(b[1], b[0])) + 540) % 360 - 180

def sheets(names):
    for name, screen in POSES.items():
        files = sorted(frames.glob(f'pose-{name}-*.png'))
        if names and name not in names or not files: continue
        SCREENS[name] = [screen]
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(files[0]).replace('-000.png', '-%03d.png'), '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], capture_output=True, check=True).stdout
        pictures = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 4)
        rows = -(-len(files) // 4)
        for zh in (True, False):
            cells = np.zeros((rows * 4, H, W, 4), np.uint8)
            for i, (render, file) in enumerate(zip(pictures, files)):
                info, picture = json.loads(file.with_suffix('.json').read_text()), render.astype(np.float32)
                light(picture[..., :3], picture[..., :3] * (picture[..., 3:] / 255), info, draw(zh, name, 0, (0, 0, 0, 0)))
                cells[i] = np.clip(picture + .5, 0, 255).astype(np.uint8)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{W}x{H}', '-i', '-',
                '-vf', f'scale=417:288:flags=lanczos,crop=400:288,tile=4x{rows}', '-frames:v', '1', '-c:v', 'libwebp', '-quality', '84', '-compression_level', '6',
                str(out / f"{name}{'' if zh else '-en'}.webp")], input=cells.tobytes(), check=True)
        shutil.rmtree(out / f'lcd-{name}', ignore_errors=True)
        print(name, len(files), flush=True)

out.mkdir(parents=True, exist_ok=True)
if only[:1] == ['poses']:
    sheets(only[1:])
    sys.exit()
for game, moves in SCREENS.items():
    if only and game not in only: continue
    shots = [(index, sorted(frames.glob(f'{game}-{index}-*.png'))) for index in range(len(moves))]
    assert all(files for _, files in shots), f'{game}: frames are missing'
    films = []
    for zh in (True, False):
        path = out / f"{game}{'' if zh else '-en'}.mp4"
        films.append((zh, subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
            '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
            '-vf', 'scale=out_color_matrix=bt709', '-movflags', '+faststart', str(path)], stdin=subprocess.PIPE)))
    distance = 128
    for index, files in shots:
        size = SIZE.get(game, 1)
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(files[0]).replace('-000.png', '-%03d.png'), '-vf', f'scale=iw*{size}:ih*{size}:flags=lanczos,pad={W}:{H}:(ow-iw)/2:oh-ih:color=black@0' if size < 1 else 'null', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], capture_output=True, check=True).stdout
        pictures = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 4)
        infos = [json.loads(file.with_suffix('.json').read_text()) for file in files]
        assert len(pictures) == len(infos), f'{game}-{index}'
        for info in infos:
            for name in ('lcd', 'keys'): info[name] = [[W / 2 + (x - W / 2) * size, H + (y - H) * size] for x, y in info[name]]
            info['mm'] *= size
        for render, info in zip(pictures, infos):
            render = render.astype(np.float32)
            alpha = render[..., 3:] / 255
            base = ground * (1 - alpha) + render[..., :3] * alpha
            values = (0, 0, 0, 0)
            if game == 'race':
                lean = info['facing'] - infos[0]['facing']
                gas = round(min(1, abs(lean) / .16) * 5) * 20 * (1 if index == 3 else -1) if index in (3, 4) else 0
                steer = round(max(-1, min(1, turn(info, infos[0]) / 22)) * 10) * 10 if index in (1, 2) else 0
                values = (steer, gas, 128 + gas // 4, 0)
            elif game == 'gold-trail':
                distance += .4
                values = (round(max(-1, min(1, turn(info, infos[0]) / 20)) * 10) * 10, 0, int(distance), 0)
            for zh, film in films:
                canvas = base.copy()
                light(canvas, render * alpha, info, draw(zh, game, index, values))
                ring(canvas, info)
                film.stdin.write(np.clip(canvas + .5, 0, 255).astype(np.uint8).tobytes())
    for zh, film in films:
        film.stdin.close()
        assert film.wait() == 0
    shutil.rmtree(out / f'lcd-{game}', ignore_errors=True)
    print(game, sum(len(f) for _, f in shots) / FPS, 's', flush=True)
