from PIL import Image, ImageDraw, ImageFont, ImageFilter
import random, math, os

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets')
ZH = r'C:\Windows\Fonts\msyh.ttc'
ZH_B = r'C:\Windows\Fonts\msyhbd.ttc'
EN = r'C:\Windows\Fonts\arial.ttf'
EN_B = r'C:\Windows\Fonts\arialbd.ttf'

def font(size, bold=False, english=False):
    return ImageFont.truetype(EN_B if english and bold else EN if english else ZH_B if bold else ZH, size)

def board(name, title, lines, warning):
    random.seed(name)
    w, h = 1200, 800
    base = Image.new('RGB', (w, h), (23, 57, 45))
    pixels = base.load()
    for y in range(h):
        for x in range(w):
            grain = random.randint(-10, 10)
            broad = int(5 * math.sin(x / 120) + 3 * math.cos(y / 70))
            pixels[x, y] = (max(0, 23 + grain + broad), max(0, 57 + grain + broad), max(0, 45 + grain + broad))
    overlay = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    for _ in range(65):
        y = random.randint(0, h)
        d.arc((random.randint(-200, 400), y - 40, random.randint(600, 1400), y + 40), 180, 355, fill=(170, 190, 175, random.randint(5, 15)), width=random.randint(2, 8))
    overlay = overlay.filter(ImageFilter.GaussianBlur(9))
    base = Image.alpha_composite(base.convert('RGBA'), overlay)
    d = ImageDraw.Draw(base)
    d.text((75, 43), title, font=font(46, True, title.isascii()), fill=(238, 239, 219, 230))
    y = 145
    for item in lines:
        text, size, color = item
        f = font(size, text.isascii(), text.isascii())
        x = 80 if len(text) < 26 else 70
        d.text((x, y), text, font=f, fill=(*color, 245))
        y += size + 35
    d.rounded_rectangle((65, 670, 1125, 750), radius=5, outline=(235, 203, 100, 220), width=3)
    d.text((88, 687), warning, font=font(30, False, warning.isascii()), fill=(239, 209, 104, 245))
    base.convert('RGB').save(os.path.join(OUT, name + '.png'), quality=92)

board('calculus-blackboard', '求导', [
    ("(x^n)' = n·x^(n-1)", 38, (230, 235, 222)),
    ("(uv)' = u'v + uv'", 38, (230, 235, 222)),
    ("(sin x)' = cos x", 38, (230, 235, 222)),
    ('链式法则：y = f(u), u = g(x)', 36, (231, 234, 220)),
    ("y' = f'(u)·g'(x)", 40, (231, 234, 220)),
    ('例：y = (2x+1)^3 → y\' = 6(2x+1)^2', 32, (231, 234, 220)),
], '复合函数别漏内层导数')

board('physics-blackboard', '牛顿运动定律', [
    ('第一定律：不受力 → 匀速直线运动 / 静止', 32, (230, 235, 222)),
    ('第二定律：F合 = ma', 40, (230, 235, 222)),
    ('第三定律：作用力与反作用力', 34, (230, 235, 222)),
    ('大小相等、方向相反', 34, (230, 235, 222)),
    ('例：m = 2 kg, a = 3 m/s²', 34, (231, 234, 220)),
    ('F = ma = 2 × 3 = 6 N', 40, (231, 234, 220)),
], '注意：F合 才是加速度的原因')

board('english-blackboard', 'Argumentative Writing', [
    ('Introduction: Hook → Background → Thesis', 32, (230, 235, 222)),
    ('Body: Topic sentence → Evidence → Explanation', 30, (230, 235, 222)),
    ('Conclusion: Restate thesis → Final thought', 31, (230, 235, 222)),
    ('Thesis: Because [reason 1], [reason 2],', 31, (231, 234, 220)),
    ('[reason 3], [claim].', 33, (231, 234, 220)),
], 'Evidence is not explanation')
