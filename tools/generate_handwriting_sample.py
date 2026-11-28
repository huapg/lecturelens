from PIL import Image, ImageDraw, ImageFont
import random, os

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets')
W, H = 840, 1040
random.seed(47)
img = Image.new('RGB', (W, H), (250, 248, 241))
d = ImageDraw.Draw(img)
for _ in range(7000):
    x, y = random.randrange(W), random.randrange(H)
    d.point((x, y), fill=(225 + random.randrange(20), 221 + random.randrange(20), 207 + random.randrange(20)))
font_path = r'C:\Windows\Fonts\simkai.ttf'
rows = [
    ('中值定理 / 罗尔定理', 36, 70, True),
    ('2026 · 数学', 18, 125, False),
    ('核心概念', 25, 195, True),
    ('连续 → 可微', 28, 250, False),
    ('端点等高：f(a) = f(b)', 28, 310, False),
    ('∴ 内部有水平切线', 28, 370, False),
    ('① 检查条件', 28, 440, False),
    ('② 找 f′(c) = 0', 30, 500, False),
    ('③ 罗尔定理', 28, 560, False),
    ("f′(c) = 0", 34, 660, False),
    ('考试重点', 25, 770, True),
    ('先验证连续与可微', 27, 825, False),
]
angle = -0.012
y_drift = 0
for text, size, y, bold in rows:
    f = ImageFont.truetype(font_path, size)
    layer = Image.new('RGBA', (W, 110), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    ld.text((10, 8), text, font=f, fill=(116, 113, 106, 245))
    layer = layer.rotate(angle, resample=Image.Resampling.BICUBIC, expand=False)
    img.paste(layer, (55, int(y + y_drift)), layer)
    angle += random.uniform(-0.004, 0.004)
    y_drift += random.uniform(-1.5, 1.5)
d = ImageDraw.Draw(img)
d.arc((78, 785, 690, 885), 185, 355, fill=(163, 78, 69), width=3)
d.line([(74, 430), (65, 430), (66, 585), (76, 585)], fill=(116, 113, 106), width=2)
img.save(os.path.join(OUT, 'math-handwriting-sample.png'))
