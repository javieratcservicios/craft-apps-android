import sys, hashlib
from PIL import Image, ImageDraw, ImageFont
name, out = sys.argv[1], sys.argv[2]
h = hashlib.md5(name.encode()).digest()
colors = [(38,111,103),(35,59,72),(120,60,140),(170,80,40),(40,90,160),(150,40,60),(60,120,50),(110,90,30)]
bg = colors[h[0] % len(colors)]
S = 192; im = Image.new('RGBA', (S, S), (0,0,0,0)); d = ImageDraw.Draw(im)
d.rounded_rectangle([8,8,S-8,S-8], radius=40, fill=bg)
txt = (name[0] + (name[name.index('Craft')-1] if 'Craft' in name and name.index('Craft')>1 else '')).upper()
txt = ''.join(ch for ch in name if ch.isupper())[:2] or name[:2]
font = None
for f in ['/system/fonts/Roboto-Bold.ttf','/system/fonts/RobotoStatic-Regular.ttf','/system/fonts/Roboto-Regular.ttf']:
    try: font = ImageFont.truetype(f, 84); break
    except Exception: pass
font = font or ImageFont.load_default()
bb = d.textbbox((0,0), txt, font=font)
d.text(((S-(bb[2]-bb[0]))/2-bb[0], (S-(bb[3]-bb[1]))/2-bb[1]), txt, fill=(238,250,255), font=font)
im.save(out)
