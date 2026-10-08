# Break-even chart in the costing guide (word/media/image1.png). Per-message costs come from
# docs/deployment/costs.py. Writes chart.html in the current folder; render it to PNG with headless Edge:
#   msedge --headless=new --hide-scrollbars --force-device-scale-factor=1 --window-size=1340,720 \
#          --screenshot=breakeven.png file:///<folder>/chart.html
import math
W, H = 1340, 720
L, R, T, B = 130, 975, 170, 600          # plot box
XS = [500, 5000, 10000, 20000, 50000, 100000]
YMAX = 400_000
PM = {"premium_lo": 0.00741, "premium_hi": 0.00988, "value_hi": 0.00370, "value_lo": 0.00052}
def x(n): return L + (math.log10(n) - math.log10(500)) / (math.log10(100000) - math.log10(500)) * (R - L)
def y(v): return B - v / YMAX * (B - T)
yr = lambda pm, n: pm * n * 365
o = []
o.append(f'<rect width="{W}" height="{H}" fill="#fcfcfb"/>')
o.append(f'<text x="0" y="40" class="title">On-prem beats premium cloud AI above about 10,000–26,000 messages a day</text>')
o.append(f'<text x="0" y="76" class="sub">Yearly AI cost in USD by daily messages (hybrid setup; the cloud setup adds about USD 6k–22k a year of infrastructure).</text>')
o.append(f'<text x="0" y="104" class="sub">On-prem band = hardware over 5 years + running costs, before MTC fees. October 2026 list prices.</text>')
for v in range(0, YMAX + 1, 100_000):
    o.append(f'<line x1="{L}" x2="{R}" y1="{y(v)}" y2="{y(v)}" stroke="#e4e3df" stroke-width="1.5"/>')
    o.append(f'<text x="{L-12}" y="{y(v)+8}" class="ax" text-anchor="end">{"0" if v == 0 else f"{v//1000}k"}</text>')
o.append(f'<text x="{L-12}" y="{T-28}" class="ax" text-anchor="end">USD / year</text>')
for n in XS:
    o.append(f'<text x="{x(n)}" y="{B+34}" class="ax" text-anchor="middle">{n if n < 1000 else f"{n//1000}k"}</text>')
o.append(f'<text x="{(L+R)/2}" y="{B+80}" class="ax" text-anchor="middle">Messages per day (log scale)</text>')
# break-even shading (premium tiers vs on-prem band)
bx1, bx2 = x(9700), x(25900)
o.append(f'<rect x="{bx1}" y="{T}" width="{bx2-bx1}" height="{B-T}" fill="#2a78d6" opacity="0.09"/>')
o.append(f'<text x="{(bx1+bx2)/2}" y="{T-12}" class="lab" text-anchor="middle">Break-even vs premium: ~10k–26k messages/day</text>')
# on-prem band
o.append(f'<rect x="{L}" y="{y(70000)}" width="{R-L}" height="{y(35000)-y(70000)}" fill="#8f8e89" opacity="0.22"/>')
o.append(f'<text x="{R+18}" y="{y(70000)-30}" class="lab">On-prem production, 2 GPU servers</text>')
o.append(f'<text x="{R+18}" y="{y(70000)-4}" class="lab2">USD 35k–70k / year</text>')
# premium band (between low and high premium)
top = " ".join(f"{x(n)},{y(yr(PM['premium_hi'], n))}" for n in XS)
bot = " ".join(f"{x(n)},{y(yr(PM['premium_lo'], n))}" for n in reversed(XS))
o.append(f'<polygon points="{top} {bot}" fill="#2a78d6" opacity="0.18"/>')
def line(pm, color):
    pts = " ".join(f"{x(n)},{y(yr(pm, n))}" for n in XS)
    o.append(f'<polyline points="{pts}" fill="none" stroke="{color}" stroke-width="3"/>')
    for n in XS:
        o.append(f'<circle cx="{x(n)}" cy="{y(yr(pm, n))}" r="6" fill="{color}" stroke="#fcfcfb" stroke-width="2"/>')
line(PM["premium_lo"], "#2a78d6"); line(PM["premium_hi"], "#2a78d6")
line(PM["value_hi"], "#eb6834"); line(PM["value_lo"], "#1baf7a")
# direct labels at the right end
yp = (y(yr(PM["premium_lo"], 100000)) + y(yr(PM["premium_hi"], 100000))) / 2
o.append(f'<text x="{R+18}" y="{yp+2}" class="lab" font-weight="600">Premium tier (Sonnet, GPT-5.6 class)</text>')
o.append(f'<text x="{R+18}" y="{yp+28}" class="lab2">USD {yr(PM["premium_lo"],100000)/1000:.0f}k–{yr(PM["premium_hi"],100000)/1000:.0f}k at 100k/day</text>')
o.append(f'<text x="{R+18}" y="{y(yr(PM["value_hi"],100000))+8}" class="lab">Value tier, high (Haiku, mini class)</text>')
o.append(f'<text x="{R+18}" y="{y(yr(PM["value_lo"],100000))+2}" class="lab">Value tier, low (open models)</text>')
o.append(f'<line x1="{L}" x2="{R}" y1="{B}" y2="{B}" stroke="#8f8e89" stroke-width="1.5"/>')
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<style>text{{font-family:"Segoe UI",Arial,sans-serif;fill:#0b0b0b}}.title{{font-size:28px;font-weight:600}}
.sub{{font-size:19px;fill:#52514e}}.ax{{font-size:20px;fill:#52514e}}.lab{{font-size:20px}}.lab2{{font-size:19px;fill:#52514e}}</style>
{chr(10).join(o)}</svg>'''
open("chart.html", "w", encoding="utf-8").write(f'<!doctype html><meta charset="utf-8"><style>html,body{{margin:0;background:#fcfcfb}}</style>{svg}')
