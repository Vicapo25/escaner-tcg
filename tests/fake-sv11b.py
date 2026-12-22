# Maqueta: ilustración inglesa de Larvesta con el pie de la edición japonesa SV11B 103/086 (no es una foto real)
import sys
from PIL import Image,ImageDraw,ImageFont
im=Image.open(sys.argv[1]).convert('RGB').resize((1200,1650),Image.LANCZOS);d=ImageDraw.Draw(im)
code=sys.argv[3] if len(sys.argv)>3 else 'sv11B'
F=lambda n,s:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',s)
im.paste(im.crop((400,1548,700,1592)),(75,1548));d.rounded_rectangle((72,1548,98,1590),6,fill='white',outline='black',width=3)
d.rounded_rectangle((112,1548,188,1590),6,fill='#111',outline='white',width=2);d.text((150,1569),code,font=F('DejaVuSansCondensed-Bold.ttf',22),fill='white',anchor='mm')
d.text((200,1553),'103/086 AR',font=F('DejaVuSans-BoldOblique.ttf',29),fill='black',stroke_width=3,stroke_fill='white')
im.save(sys.argv[2])
