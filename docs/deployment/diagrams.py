"""Architecture diagrams for the three deployment setups (same style as docs/demo-setup/diagrams/arch_*.png).

Run:  python docs/deployment/diagrams.py
Writes <setup>/architecture.svg (shown in the setup's README) and <setup>/architecture.html. For a PNG
(Word, slides), render the HTML with headless Edge or Chrome, for example:
  msedge --headless=new --hide-scrollbars --force-device-scale-factor=1 --window-size=2000,1720 \
         --screenshot=architecture.png file:///<folder>/architecture.html
Standard library only. Edit the layouts below; every box, zone and arrow is listed explicitly.
"""

from pathlib import Path
from xml.sax.saxutils import escape

W, H = 2000, 1720
HERE = Path(__file__).parent


class Svg:
    def __init__(self, title):
        self.zones, self.lines, self.boxes, self.parts = [], [], [], []   # drawn in this order
        self.text(W / 2, 55, title, "h")

    def text(self, x, y, s, cls="b", anchor="middle"):
        self.parts.append(f'<text x="{x}" y="{y}" class="{cls}" text-anchor="{anchor}">{escape(s)}</text>')

    def zone(self, x, y, w, h, title):
        self.zones.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="16" fill="#f6f6f6" fill-opacity="0.85" '
                          f'stroke="#666" stroke-width="2.5" stroke-dasharray="14,9"/>')
        self.text(x + 24, y + 38, title, "z", "start")

    def box(self, x, y, w, h, title, lines=()):
        self.boxes.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="#fff" stroke="#1a1a1a" stroke-width="3"/>')
        n = 1 + len(lines)
        top = y + h / 2 - (n - 1) * 15
        self.text(x + w / 2, top + 4, title, "t")
        for i, line in enumerate(lines):
            self.text(x + w / 2, top + 36 + i * 29, line)

    def ellipse(self, cx, cy, rx, ry, title, line):
        self.boxes.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="#fff" stroke="#1a1a1a" stroke-width="3"/>')
        self.text(cx, cy - 6, title, "t")
        self.text(cx, cy + 26, line)

    def arrow(self, pts, label=None, at=None, dashed=False, anchor="middle"):
        d = " ".join(f"{x},{y}" for x, y in pts)
        dash = ' stroke-dasharray="14,10"' if dashed else ""
        self.lines.append(f'<polyline points="{d}" fill="none" stroke="#1a1a1a" stroke-width="3"{dash} marker-end="url(#a)"/>')
        if label:
            self.text(at[0], at[1], label, "l", anchor)

    def notes(self, lines, y0=1535):
        for i, line in enumerate(lines):
            self.text(W / 2, y0 + i * 45, line, "n")

    def render(self):
        return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs>
<pattern id="g" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="#e2e2e2" stroke-width="2"/>
<path d="M20 0V100M40 0V100M60 0V100M80 0V100M0 20H100M0 40H100M0 60H100M0 80H100" stroke="#f0f0f0" stroke-width="1"/></pattern>
<marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#1a1a1a"/></marker>
<style>text{{font-family:Arial,Helvetica,sans-serif;fill:#1a1a1a}}.h{{font-size:34px;font-weight:bold}}.t{{font-size:28px;font-weight:bold}}
.b{{font-size:24px}}.z{{font-size:27px;font-weight:bold;fill:#333}}.l{{font-size:23px;paint-order:stroke;stroke:#fff;stroke-width:9px}}
.n{{font-size:24px}}.s{{font-size:23px}}</style></defs>
<rect width="{W}" height="{H}" fill="#fff"/><rect width="{W}" height="{H}" fill="url(#g)"/>
{chr(10).join(self.zones + self.lines + self.boxes + self.parts)}
</svg>'''


def bank_core(s, x=1380, w=580):
    """Bank core systems column shared by on-prem and hybrid."""
    s.zone(x, 550, w, 930, "Bank core systems")
    s.box(x + 50, 620, 480, 150, "Bank identity provider", ["OIDC (or SAML via bridge),", "MFA, issues the token"])
    s.box(x + 50, 940, 480, 140, "API gateway / ESB", ["Existing bank interfaces"])
    s.box(x + 50, 1280, 480, 150, "Core banking / loans / DWH", ["Systems of record"])
    s.arrow([(1670, 1080), (1670, 1278)])
    s.text(1445, 840, "read-only calls with", "s", "start")
    s.text(1445, 868, "the customer's token", "s", "start")


def assistant_core(s):
    """Backend, adapter, embeddings and the data zone, shared by on-prem and hybrid."""
    s.zone(40, 550, 1300, 610, "Application zone")
    s.box(500, 610, 400, 185, "Assistant backend", ["Orchestrator, guardrails,", "intent router,", "Path A / Path B"])
    s.box(950, 610, 360, 185, "Account-data adapter", ["Read-only; customer", "only from the token"])
    s.box(500, 910, 400, 200, "Embeddings + reranker", ["ml-service: bge-m3 +", "bge-reranker-v2-m3;", "CPU or GPU"])
    s.zone(40, 1210, 1300, 270, "Data zone")
    s.box(70, 1280, 390, 150, "Document sources", ["CMS, file share,", "intranet (read-only)"])
    s.box(500, 1280, 400, 150, "Ingestion job", ["Scheduled; approved", "documents only"])
    s.box(950, 1280, 360, 150, "PostgreSQL + pgvector", ["Knowledge index;", "bank-managed, backed up"])
    s.arrow([(1280, 460), (1280, 575), (780, 575), (780, 608)], "chat API", (1080, 582))
    s.arrow([(900, 700), (948, 700)])
    s.arrow([(700, 795), (700, 908)])
    s.arrow([(840, 795), (840, 855), (1130, 855), (1130, 1278)], "search", (1130, 1045))
    s.arrow([(1310, 650), (1428, 650)], "verify token", (1370, 636))
    s.arrow([(1310, 760), (1345, 760), (1345, 1010), (1428, 1010)])
    s.arrow([(700, 1280), (700, 1112)], "embed", (700, 1180))
    s.arrow([(460, 1355), (498, 1355)])
    s.arrow([(900, 1355), (948, 1355)])
    s.arrow([(1232, 155), (1980, 155), (1980, 695), (1912, 695)], "log in (OIDC + MFA)", (1600, 162), dashed=True)


def on_prem():
    s = Svg("On-prem setup: architecture")
    s.ellipse(1000, 155, 230, 70, "Customers", "Browser or mobile app")
    s.zone(40, 260, 1920, 240, "DMZ (internet-facing)")
    for i, line in enumerate(["Why: the only zone the", "internet can reach. Traffic", "is filtered here before it",
                              "touches the assistant."]):
        s.text(70, 365 + i * 29, line, "s", "start")
    for i, line in enumerate(["A firewall sits on each side.", "If a DMZ server is breached,", "the assistant, data and core",
                              "systems are still behind", "the inner firewall."]):
        s.text(1530, 350 + i * 29, line, "s", "start")
    s.box(500, 320, 440, 140, "Load balancer / WAF", ["TLS, rate limiting,", "bot protection"])
    s.box(1060, 320, 440, 140, "Website / online banking", ["Chat widget embedded;", "existing bank channels"])
    s.arrow([(840, 215), (722, 318)], "HTTPS", (800, 252), anchor="start")
    s.arrow([(940, 390), (1058, 390)])
    assistant_core(s)
    s.box(70, 610, 390, 185, "Monitoring", ["Logs, traces, metrics;", "bank SIEM / logging", "+ optional Langfuse;", "no personal figures"])
    s.box(70, 910, 390, 200, "LLM inference server", ["GPU, open-weight model", "of the bank's choice,", "served by vLLM"])
    s.arrow([(500, 700), (462, 700)])
    s.arrow([(560, 795), (560, 855), (265, 855), (265, 908)], "answers", (390, 862))
    bank_core(s)
    s.notes(["No outbound internet at runtime  ·  images from the bank's internal registry  ·  model weights copied in once and verified",
             "Same containers on VMs (Docker / Podman) or Kubernetes / OpenShift  ·  secrets in the bank's vault  ·  TLS inside if required",
             "The backend and the adapter both verify the token with the bank's identity provider; the customer comes only from the token"])
    return s


def hybrid():
    s = Svg("Hybrid setup: architecture (bank servers + cloud AI)")
    s.ellipse(1000, 155, 230, 70, "Customers", "Browser or mobile app")
    s.zone(40, 260, 420, 240, "Outside the bank")
    s.box(70, 315, 360, 160, "Cloud AI model", ["AWS Bedrock or", "Azure AI Foundry;", "Singapore / APAC"])
    s.zone(480, 260, 1480, 240, "DMZ (internet-facing)")
    for i, line in enumerate(["A firewall sits on each side.", "If a DMZ server is breached,", "the assistant, data and core",
                              "systems are still behind", "the inner firewall."]):
        s.text(1530, 350 + i * 29, line, "s", "start")
    s.box(520, 320, 420, 140, "Load balancer / WAF", ["TLS, rate limiting,", "bot protection"])
    s.box(1060, 320, 440, 140, "Website / online banking", ["Chat widget embedded;", "existing bank channels"])
    s.arrow([(900, 218), (830, 318)], "HTTPS", (878, 262), anchor="start")
    s.arrow([(940, 390), (1058, 390)])
    assistant_core(s)
    s.box(70, 610, 390, 185, "Egress proxy / firewall", ["Outbound HTTPS only;", "allowlist: the AI endpoint;", "nothing comes in"])
    s.box(70, 910, 390, 200, "Monitoring", ["Logs, traces, metrics;", "bank SIEM / logging", "+ optional Langfuse;", "no personal figures"])
    s.arrow([(500, 700), (462, 700)])
    s.arrow([(400, 608), (400, 477)], "AI calls: prompts only, never account figures", (418, 534), anchor="start")
    s.arrow([(560, 795), (560, 855), (265, 855), (265, 908)], "logs, traces, metrics", (400, 862))
    bank_core(s)
    s.notes(["The only new path vs on-prem: backend → cloud AI, outbound only  ·  TLS over the internet, or a private link (PrivateLink / Private Endpoint)",
             "The AI model receives questions (typed account numbers masked), public document passages and placeholders; never figures, tokens or identities",
             "Embeddings, database, account data, logs and login stay in the bank  ·  if the AI is down, balance / transaction / loan replies still work"])
    return s


def cloud():
    s = Svg("Cloud setup: architecture (the bank's own cloud account)")
    s.ellipse(1000, 155, 230, 70, "Customers", "Browser or mobile app")
    s.zone(40, 260, 1320, 1220, "Bank's cloud account (AWS or Azure, Singapore)")
    s.zone(70, 315, 1260, 190, "Public subnet")
    s.box(500, 350, 440, 130, "Load balancer + WAF", ["AWS ALB + WAF, or Azure", "Application Gateway WAF"])
    s.text(980, 405, "The only part reachable", "s", "start")
    s.text(980, 434, "from the internet", "s", "start")
    s.zone(70, 545, 1260, 565, "Private subnets")
    s.box(100, 610, 360, 180, "Website + widget", ["Container; the login", "token is kept", "server-side"])
    s.box(520, 610, 360, 180, "Assistant backend", ["Orchestrator, guardrails,", "intent router,", "Path A / Path B"])
    s.box(940, 610, 360, 180, "Account-data adapter", ["Read-only; customer", "only from the token"])
    s.box(100, 860, 360, 200, "Embeddings + reranker", ["ml-service container", "(CPU): bge-m3 +", "bge-reranker-v2-m3"])
    s.box(520, 860, 360, 200, "Ingestion job", ["Scheduled; approved", "documents only"])
    s.zone(70, 1150, 1260, 300, "Managed services")
    s.box(100, 1205, 285, 225, "AI service", ["Bedrock / Foundry,", "private endpoint;", "bank's choice of LLM"])
    s.box(405, 1205, 285, 225, "PostgreSQL", ["RDS / Azure DB", "+ pgvector; public", "documents only"])
    s.box(710, 1205, 285, 225, "Monitoring", ["Logs, traces, metrics;", "CloudWatch / Azure", "Monitor or bank SIEM", "+ optional Langfuse;", "no personal figures"])
    s.box(1015, 1205, 285, 225, "Secrets + images", ["Secrets Manager or", "Key Vault; image", "registry (ECR / ACR)"])
    s.arrow([(850, 215), (722, 348)], "HTTPS", (806, 262), anchor="start")
    s.arrow([(500, 415), (400, 415), (400, 608)])
    s.arrow([(460, 700), (518, 700)])
    s.arrow([(880, 700), (938, 700)])
    s.arrow([(560, 790), (560, 825), (280, 825), (280, 858)], "embed question", (420, 832))
    s.arrow([(520, 960), (462, 960)])
    s.arrow([(700, 1060), (700, 1120), (545, 1120), (545, 1203)], "write index", (622, 1127))
    s.arrow([(880, 760), (910, 760), (910, 1148)])
    for i, line in enumerate(["AI calls (prompts,", "never figures),", "search, logs, traces,", "metrics, secrets"]):
        s.text(935, 920 + i * 29, line, "s", "start")
    s.zone(1400, 260, 560, 1220, "Bank data centre")
    s.box(1440, 620, 480, 160, "Bank identity provider", ["OIDC, MFA;", "issues the token"])
    s.box(1440, 940, 480, 140, "API gateway / ESB", ["Existing bank interfaces"])
    s.box(1440, 1280, 480, 150, "Core banking / loans / DWH", ["Systems of record"])
    s.arrow([(1680, 1080), (1680, 1278)])
    s.arrow([(1300, 650), (1438, 650)], "verify token", (1370, 636))
    s.arrow([(1300, 760), (1365, 760), (1365, 1010), (1438, 1010)])
    for i, line in enumerate(["private link: VPN,", "Direct Connect or", "ExpressRoute"]):
        s.text(1460, 830 + i * 29, line, "s", "start")
    s.arrow([(1232, 155), (1980, 155), (1980, 700), (1922, 700)], "log in on the bank's page", (1620, 162), dashed=True)
    s.notes(["Only the load balancer is public; the private subnets take no inbound traffic  ·  the AI service is reached through a private endpoint",
             "Account figures pass through the backend in memory only; nothing personal is stored in the database or written to logs",
             "The private link carries only the adapter's read-only calls and token-key lookups  ·  the same container images as on-prem"])
    return s


def main():
    for name, make in [("on-prem", on_prem), ("hybrid", hybrid), ("cloud", cloud)]:
        out = HERE / name
        out.mkdir(exist_ok=True)
        svg = make().render()
        (out / "architecture.svg").write_text(svg, encoding="utf-8")
        (out / "architecture.html").write_text(
            f'<!doctype html><meta charset="utf-8"><style>html,body{{margin:0;background:#fff}}</style>{svg}', encoding="utf-8")
        print("wrote", out / "architecture.svg")


if __name__ == "__main__":
    main()
