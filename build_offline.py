"""Bundle both static games so a user can double-click either page offline."""
import argparse
import base64
import json
from pathlib import Path
import re
import shutil

def embed(path, mime):
    return 'data:'+mime+';base64,'+base64.b64encode(path.read_bytes()).decode('ascii')

def bundle(folder, root):
    html=(folder/'index.html').read_text()
    def script(m):
        source=(folder/m[1]).read_text()
        return '<script>'+re.sub(r'</script',r'<\\/script',source,flags=re.I)+'</script>'
    def css(m):
        source=(folder/m[1]).read_text()
        for photo in ('coast.jpg','pit-night.jpg','scenery/night/arc.jpg'):
            url='url("'+photo+'")'
            if url in source:
                source=source.replace(url,'url("'+embed(folder/photo,'image/jpeg')+'")')
        return '<style>'+source+'</style>'
    html=re.sub(r'<script src="([^"]+)"></script>',script,html)
    html=re.sub(r'<link rel="stylesheet" href="([^"]+)">',css,html)
    if 'src="assets/keyart.webp"' in html:
        html=html.replace('src="assets/keyart.webp"', 'src="'+embed(folder/'assets/keyart.webp','image/webp')+'"')
    html=html.replace('href="../index.html"','href="Bay-Run.html"').replace('href="badminton/index.html"','href="Tideline-Club.html"').replace('href="index.html"','href="Bay-Run.html"')
    if folder==root:
        thumbnails={p.stem:embed(p,'image/webp') for p in (root/'showroom').glob('*.webp')}
        html=html.replace('</head>','<script>window.BayThumbnails='+json.dumps(thumbnails)+';</script></head>')
        views={p.stem:embed(p,'image/jpeg') for p in (root/'scenery/night').glob('*.jpg')}
        html=html.replace('</head>','<script>window.BayVenueImages='+json.dumps(views)+';</script></head>')
    # Inline only the movie and practice poses that belong to this game.
    game='race' if folder==root else 'badminton'
    names=['grip','left','right','up','down','item'] if folder==root else ['forehand','backhand','drop','fast']
    media={p.name:embed(p,'video/mp4' if p.suffix=='.mp4' else 'image/webp')
           for p in (root/'motion/lessons').iterdir() if p.stem in [game,game+'-en',*names]}
    html=html.replace('const file = name => new URL(name,prefix).href;', 'const files='+json.dumps(media)+';const file=name=>files[name];')
    license=(root/'badminton/assets/THREE-LICENSE.txt').read_text()
    return html.replace('</head>','<!-- '+license+' -->\n</head>')

if __name__=='__main__':
    folder=Path(__file__).resolve().parent
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--web',type=Path,default=folder/'site/dist')
    parser.add_argument('--out',type=Path,default=folder/'playtest')
    args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    for web,name in [(args.web,'Bay-Run.html'),(args.web/'badminton','Tideline-Club.html')]:
        (args.out/name).write_text(bundle(web,args.web),encoding='utf-8')
    for package in [*args.web.glob('Tideline-*-partitions.zip'),*args.web.glob('Tideline-*-full.bin'),args.web/'上手与刷机.txt']:
        target=args.out/package.name
        if package.resolve()!=target.resolve():
            shutil.copy2(package,target)
    shutil.copy2(args.web/'模型署名.txt',args.out/'模型署名.txt')
    (args.out/'fonts').mkdir(exist_ok=True)
    shutil.copy2(args.web/'fonts/OFL.txt',args.out/'fonts/OFL.txt')
    shutil.copy2(folder/'iPad球场.command',args.out/'iPad球场.command')
