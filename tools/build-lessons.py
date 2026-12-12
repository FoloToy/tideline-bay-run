"""Produce four narrated Motion video lessons and the in-game Blender pose strips.

Run from the repo root with Python 3.11 + Pillow, numpy, FFmpeg and ffprobe.
Pass the folder containing frames/ from lesson-model.py and sound/ with the
two mentor renditions of lesson-lines.json (<key>-zh.mp3 and <key>-en-GB.mp3).
"""
from pathlib import Path
from functools import lru_cache
import subprocess as sp
import sys, math, wave, json
from PIL import Image, ImageDraw, ImageFont
import numpy as np

root=Path(sys.argv[1])
out=Path('site/dist/motion/lessons')
out.mkdir(exist_ok=True,parents=True)
scripts=json.loads(Path('tools/lesson-lines.json').read_text())
chapters={
 'race':('海湾竞速','BAY RUN','grip left right up down item'),
 'fishing':('听潮 · 深蓝之约','TIDE CALL','rod lift cast strike reel'),
 'badminton':('潮汐羽球','TIDELINE CLUB','forehand backhand drop fast'),
 'magic':('Folo 魔法学院','FOLO ACADEMY','wand aim spell duo')}
poses={'home':10,'flat':12,'grip':12,'left':15,'right':15,'down':16,'up':16,'item':8,'rod':21,'reel':30,'forehand':16,'backhand':16,'drop':12,'fast':16,'wand':7,'spell':17}
pick={'lift':'rod','strike':'rod','cast':'rod','pair':'home','aim':'spell','duo':'wand'}
fps=20
teal='#71f4ce'
white='#f1f8f5'
gold='#ffd27e'
def clip(x):return max(0,min(1,x))
def smooth(x):
    x=clip(x)
    return x*x*(3-2*x)
@lru_cache(40)
def font(size,bold=False):
    return ImageFont.truetype('/System/Library/Fonts/STHeiti '+('Medium' if bold else 'Light')+'.ttc',size)
def text(d,xy,msg,size,colour=white,bold=False,anchor='lm'):
    d.text(xy,msg,font=font(size,bold),anchor=anchor,fill=colour)
def wrap(msg,size,limit):
    words=msg.split() if msg.isascii() else list(msg)
    lines=['']
    for word in words:
        nextline=lines[-1]+(' ' if msg.isascii() and lines[-1] else '')+word
        if font(size).getlength(nextline)>limit and word not in '，。！、':
            lines.append(word)
        else:lines[-1]=nextline
    return lines
@lru_cache(34)
def model(name,i):
    return Image.open(root/'frames'/f'{name}-{i:02}.png').convert('RGBA')
def background():
    y,x=np.ogrid[0:720,0:1280]
    v=np.clip(1-((x-877)/684)**2-((y-325)/550)**2,0,1)**2
    im=Image.fromarray(np.stack([8+16*v,20+55*v,31+59*v],axis=2).astype('uint8'))
    d=ImageDraw.Draw(im)
    for xx in range(540,1260,34):
        for yy in range(92,597,34):
            d.ellipse((xx,yy,xx+1,yy+1),fill='#41606a')
    d.ellipse((654,115,1124,585),outline='#244a54',width=2)
    d.line((57,99,1223,99),fill='#28424c',width=2)
    d.line((57,602,1223,602),fill='#28424c',width=2)
    return im
base=background()
def position(key,u):
    if key in ('home','pair','flat','wand','duo'):return smooth(u*2)
    if key=='reel':return (u*3)%1
    if key=='rod':return 0
    q=u*2%1
    if key=='cast':return smooth((q-.05)/.41)-smooth((q-.51)/.16)
    if key=='strike':return smooth((q-.3)/.14)-smooth((q-.75)/.25)
    a=.15 if key=='fast' else .35
    return smooth((q-.04)/a)-smooth((q-.68)/.29)
def arrow(d,a,b,colour=teal):
    x,y=b;ang=math.atan2(y-a[1],x-a[0])
    d.line([a,b],fill=colour,width=6)
    d.polygon([(x+9*math.cos(ang),y+9*math.sin(ang))]+[(x+20*math.cos(ang+s),y+20*math.sin(ang+s)) for s in [2.57,-2.57]],fill=colour)
def scene(key,t,index,count,game,en):
    name=pick.get(key,key)
    i=round(position(key,t)*(poses[name]-1))
    pic=base.copy()
    d=ImageDraw.Draw(pic)
    text(d,(56,57),'AI PASSPORT     /     MOTION',24,teal,True)
    text(d,(1224,57),chapters[game][int(en)],24,white,True,'rm')
    text(d,(55,175),f'{index+1:02}   /   {count:02}',27,gold,True)
    title=scripts[key][int(en)]
    size=51 if en else 54
    while font(size,True).getlength(title)>484:size-=1
    text(d,(53,264),title,size,white,True)
    copy=scripts[key][2+int(en)]
    for j,line in enumerate(wrap(copy,29,455)):
        text(d,(56,353+j*48),line,29,'#d8e5ec')
    if key=='pair':
        d.rounded_rectangle((586,162,1184,530),radius=26,fill='#0a202e',outline='#47707b',width=2)
        text(d,(629,217),'BLUETOOTH',24,teal,True)
        for j,num in enumerate(['B107','A12B']):
            y=265+83*j
            if j and t>.37:d.rounded_rectangle((615,y,1155,y+69),16,fill='#173e43',outline=teal,width=3)
            text(d,(655,y+36),'Passport-'+num,30,white if j else '#88a5b3')
            if j and t>.37:text(d,(1103,y+36),'✓',34,teal,True,'mm')
        text(d,(629,477),'LCD     /     Passport-A12B',28,gold,True)
    elif key=='duo':
        for j,c in enumerate(['P1','P2']):
            x=709+j*337
            m=model(name,i).resize((475,343),Image.Resampling.LANCZOS)
            pic.paste(m,(x-237,152),m)
            text(d,(x,533),c,36,gold if not j else teal,True,'mm')
    else:
        m=model(name,i)
        pic.paste(m,(531,91),m)
        if key=='home' and t>.44:
            d.rounded_rectangle((824,308,887,364),9,outline=gold,width=4)
            arrow(d,(1120,351),(1054,351),gold)
        if key in ('left','right'):
            x=625 if key=='left' else 1150
            arrow(d,(x,188),(x,294))
        if key in ('up','down'):
            a,b=(823,161),(629,224)
            arrow(d,a,b) if key=='up' else arrow(d,b,a,gold)
        if key=='item':arrow(d,(895,568),(895,505),gold)
        if key in ('spell','aim'):
            x=706+int(378*position(key,t))
            d.line((706,157,x,157),fill=gold,width=6)
            d.ellipse((x-10,147,x+10,167),fill=white)
        if key=='reel':
            a=2*math.pi*t*3
            d.ellipse((625,175,747,297),outline=teal,width=3)
            x,y=686+61*math.cos(a),236+61*math.sin(a)
            d.ellipse((x-10,y-10,x+10,y+10),fill=gold)
        if key in ('strike','lift'):arrow(d,(655,364),(694,190),gold)
        if key=='strike' and t*2%1>.26:
            d.rounded_rectangle((749,110,1030,164),radius=22,fill=gold)
            text(d,(888,137),'STRIKE!' if en else '咬钩了！',30,'#101c26',True,'mm')
        if key=='cast':
            d.arc((586,191,924,449),194,303,fill=gold,width=5)
            arrow(d,(637,233),(591,293),gold)
    text(d,(56,661),'MOTION   /   '+('QUICK START' if en else '跟着做'),20,'#a0bac2',True)
    w=812/count
    for j in range(count):
        x=412+j*w
        d.rounded_rectangle((x,655,x+w-9,663),radius=4,fill='#304854')
        if j<=index:d.rounded_rectangle((x,655,x+(w-9)*(t if j==index else 1),663),radius=4,fill=teal)
    return pic
def strip(name):
    n=poses[name]
    img=Image.new('RGBA',(4*400,((n+3)//4)*288))
    for i in range(n):
        frame=model(name,i).resize((400,288),Image.Resampling.LANCZOS)
        img.paste(frame,(i%4*400,i//4*288))
    img.save(out/(name+'.webp'),quality=82,method=4)
def film(game,en):
    lang='en-GB' if en else 'zh'
    keys=('home pair flat '+chapters[game][2]).split()
    target=out/(game+('-en' if en else '')+'.mp4')
    lengths=[];audio=bytearray()
    for key in keys:
        voice=sp.check_output(['ffmpeg','-v','error','-i',str(root/'sound'/(key+'-'+lang+'.mp3')),'-ar','24000','-ac','1','-f','s16le','-'])
        length=max(70,math.ceil(len(voice)/2400)+14)
        lengths.append(length)
        audio+=bytes(12000)+voice+bytes(2400*length-len(voice)-12000)
    pcm=root/'lesson.pcm';pcm.write_bytes(audio)
    args=['ffmpeg','-nostdin','-y','-v','error','-f','rawvideo','-s','1280x720','-r',str(fps),'-pix_fmt','rgb24','-i','-','-f','s16le','-ar','24000','-ac','1','-i',str(pcm),'-c:v','libx264','-threads','3','-preset','veryfast','-crf','21','-pix_fmt','yuv420p','-movflags','+faststart','-c:a','aac','-b:a','88k',str(target)]
    with sp.Popen(args,stdin=sp.PIPE) as proc:
        for index,(key,n) in enumerate(zip(keys,lengths)):
            for i in range(n):
                frame=scene(key,i/(n-1),index,len(keys),game,en)
                if i==int(n*.72) and not en:frame.save(root/(key+'-proof.jpg'),quality=92)
                proc.stdin.write(frame.tobytes())
        proc.stdin.close()
        if proc.wait():raise RuntimeError(game)
    print(target,round(sum(lengths)/fps,2),flush=True)
if __name__=='__main__':
    for game in sys.argv[2:] or chapters:
        for name in dict.fromkeys(pick.get(k,k) for k in chapters[game][2].split()):
            if name not in ('home','spell','wand'):strip(name)
        for english in [False,True]: film(game,english)
