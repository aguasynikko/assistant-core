# Path B diagram (arch_path_b.png) in the style of the other docs/demo-setup/diagrams/arch_*.png.
# Writes path_b.html in the current folder; render it to PNG with headless Edge:
#   msedge --headless=new --hide-scrollbars --force-device-scale-factor=1 --window-size=1440,2250
#          --screenshot=arch_path_b.png file:///<folder>/path_b.html
W, H = 1440, 2250
BW, BH = 480, 136
out = []
def box(x, y, title, lines, w=BW, h=BH):
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="#fff" stroke="#1a1a1a" stroke-width="3"/>')
    cx = x + w / 2
    n = 1 + len(lines)
    top = y + h / 2 - (n - 1) * 15 - 4
    out.append(f'<text x="{cx}" y="{top + 8}" class="t">{title}</text>')
    for i, l in enumerate(lines):
        out.append(f'<text x="{cx}" y="{top + 42 + i * 29}" class="b">{l}</text>')
def line(pts, dashed=False, arrow=True):
    d = " ".join(f"{x},{y}" for x, y in pts)
    dash = ' stroke-dasharray="14,10"' if dashed else ""
    mk = ' marker-end="url(#a)"' if arrow else ""
    out.append(f'<polyline points="{d}" fill="none" stroke="#1a1a1a" stroke-width="3"{dash}{mk}/>')
def label(x, y, text, anchor="middle"):
    out.append(f'<text x="{x}" y="{y}" class="l" text-anchor="{anchor}">{text}</text>')

L, R = 260, 900          # left / right column x
LC, RC = L + BW / 2, R + BW / 2
box(L, 110, "Personal question", ["e.g. my balance, or money out this month"])
box(L, 290, "Intent router", ["what is asked (balance, transactions,", "loan, a calculation) and the period"])
box(R, 290, "Someone else's data?", ["Refuse politely; no tool", "is called, even if logged in"])
box(L, 470, "Not logged in", ["Offer secure login;", "the question is saved"])
box(L, 650, "Bank login page", ["OIDC + PKCE, outside the chat;", "a broken login restarts once"])
box(R, 650, "Already logged in", ["Online banking page, or back", "from login: goes straight to", "the token check"])
box(L, 830, "Scoped token", ["Short-lived (15 min), one customer;", "kept server-side; question resent"])
box(L, 1050, "Token check (backend)", ["Signature, issuer, audience, expiry;", "customer from the token only"])
box(R, 1050, "Can't check or can't reach", ["\u201cSorry, can't reach the account", "system\u201d + agent offer; no data,", "no second login"], h=150)
box(L, 1230, "Read-only tool call", ["Account service checks the token", "again; no customer-ID input;", "401 → log in again"], h=150)
box(L, 1450, "Simple question", ["Balance, last transactions,", "loan status"])
box(R, 1450, "Calculation question", ["Code does the maths: money in/out,", "largest, this vs last month,", "next payment, total"], h=150)
box(L, 1650, "Fixed template", ["English or Filipino;", "exact figures filled by code"])
box(R, 1650, "AI writes with blanks", ["e.g. {money_out}, \u201cmore money out", "than in\u201d; never sees a figure"])
box(R, 1850, "Code checks and fills", ["No numbers of its own, no unknown", "blanks; else the fixed template"])
box(L, 2050, "Reply with as-of time", ["Masked numbers (last 4 digits); figures never stored in logs"], w=R + BW - L)

line([(LC, 246), (LC, 286)])
line([(740, 358), (896, 358)]); label(818, 344, "other person")
line([(LC, 426), (LC, 466)])
line([(740, 400), (820, 400), (820, 718), (896, 718)], dashed=True); label(820, 590, "logged in")
line([(LC, 606), (LC, 646)])
line([(LC, 786), (LC, 826)])
line([(LC, 966), (LC, 1046)])
line([(RC, 786), (RC, 1022), (820, 1022), (820, 1080), (744, 1080)], dashed=True)
line([(740, 1140), (896, 1140)]); label(818, 1128, "keys down")
line([(740, 1305), (850, 1305), (850, 1180), (896, 1180)]); label(860, 1340, "503 / no answer", anchor="start")
line([(LC, 1380), (LC, 1446)]); label(LC - 14, 1425, "simple", anchor="end")
line([(LC, 1412), (RC, 1412), (RC, 1446)]); label(RC + 14, 1438, "calculation", anchor="start")
line([(LC, 1586), (LC, 1646)])
line([(RC, 1600), (RC, 1646)])
line([(RC, 1786), (RC, 1846)])
line([(LC, 1786), (LC, 2046)])
line([(RC, 1986), (RC, 2046)])
# customer / server divider
out.append('<line x1="40" y1="1006" x2="1400" y2="1006" stroke="#555" stroke-width="2" stroke-dasharray="12,8"/>')
label(56, 994, "customer side", anchor="start"); label(56, 1032, "server side: validated token only", anchor="start")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs>
<pattern id="g" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="#e2e2e2" stroke-width="2"/>
<path d="M20 0V100M40 0V100M60 0V100M80 0V100M0 20H100M0 40H100M0 60H100M0 80H100" stroke="#f0f0f0" stroke-width="1"/></pattern>
<marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#1a1a1a"/></marker>
<style>text{{font-family:Arial,Helvetica,sans-serif;fill:#1a1a1a}}.t{{font-size:28px;font-weight:bold;text-anchor:middle}}
.b{{font-size:24px;text-anchor:middle}}.l{{font-size:22px;paint-order:stroke;stroke:#fff;stroke-width:8px}}
.h{{font-size:32px;font-weight:bold;text-anchor:middle}}</style></defs>
<rect width="{W}" height="{H}" fill="#fff"/><rect width="{W}" height="{H}" fill="url(#g)"/>
<text x="{W/2}" y="52" class="h">PATH B: Personal questions (authenticated, as built Oct 8, 2026)</text>
{chr(10).join(out)}
</svg>'''
open("path_b.html", "w", encoding="utf-8").write(f'<!doctype html><html><head><meta charset="utf-8"><style>html,body{{margin:0;background:#fff}}</style></head><body>{svg}</body></html>')
