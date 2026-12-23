"""python3 tools/lab/flicker.py <pictures> <heat.jpg>

Finds what flashes. A pixel pops when one picture differs from the mean of its two neighbours by more than motion explains.
Record at 30 or 60 pictures a second first, for example: record.cjs dist race out '{"fps":60,"until":3}'.
"""
import glob
import sys

import numpy as np
from PIL import Image

source, target = sys.argv[1], sys.argv[2]
names = sorted(glob.glob(source + '/f*.jpg'))
if len(names) < 3:
    sys.exit('Needs at least three pictures in ' + source)
grey = np.stack([np.asarray(Image.open(n).convert('L'), dtype=np.float32) for n in names])
jump = np.abs(grey[1:-1] - (grey[:-2] + grey[2:]) / 2) - np.abs(grey[2:] - grey[:-2]) / 2
popped = jump > 18
heat = popped.mean(0)
print(f'{len(names)} pictures, {100 * (heat > .15).mean():.3f}% of the frame pops in more than 15% of them')
print('worst pictures:', ', '.join(f'{names[i + 1].rsplit("/", 1)[-1]} {100 * popped[i].mean():.2f}%' for i in np.argsort(-popped.mean((1, 2)))[:5]))
view = np.asarray(Image.open(names[len(names) // 2]).convert('RGB'), dtype=np.float32) * .45
view[..., 0] = np.clip(view[..., 0] + heat * 900, 0, 255)
Image.fromarray(view.astype('uint8')).save(target, quality=90)
side = 24
rows, cols = heat.shape[0] // side, heat.shape[1] // side
blocks = heat[:rows * side, :cols * side].reshape(rows, side, cols, side).mean((1, 3))
for k in np.argsort(-blocks.ravel())[:8]:
    y, x = divmod(int(k), cols)
    print(f'around x {x * side}, y {y * side}: {blocks[y, x]:.3f}')
