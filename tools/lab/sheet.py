"""python3 tools/lab/sheet.py <out.jpg> <columns> <width> <picture>...

Lays pictures out on one sheet, each with its file name, to look at a whole run or two builds side by side.
"""
import os
import sys

from PIL import Image, ImageDraw

out, columns, width, files = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
pictures = [Image.open(f).convert('RGB') for f in files]
height = max(round(p.height * width / p.width) for p in pictures)
sheet = Image.new('RGB', (columns * width, (len(pictures) + columns - 1) // columns * height))
draw = ImageDraw.Draw(sheet)
for i, (p, f) in enumerate(zip(pictures, files)):
    x, y = i % columns * width, i // columns * height
    sheet.paste(p.resize((width, round(p.height * width / p.width)), Image.LANCZOS), (x, y))
    draw.text((x + 6, y + 4), os.path.join(os.path.basename(os.path.dirname(f)), os.path.basename(f)), fill='white', stroke_width=2, stroke_fill='black')
sheet.save(out, quality=88)
