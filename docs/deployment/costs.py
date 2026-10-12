"""Cost model behind the tables in docs/deployment/*.md (planning ranges, not quotes).

Run:  python docs/deployment/costs.py
Change the assumptions below when prices, traffic or the bank's model choice are known, then
copy the printed tables into the docs. Standard library only.
"""

PHP_PER_USD = 62.6          # BSP reference rate, Sep 8, 2026 (latest found on Oct 9, 2026)
DAYS = 30
SCENARIOS = {"Pilot": 500, "Early production": 5_000, "Large rollout": 50_000}   # messages a day

# Tokens per message, measured on the demo (Sep 28 - Oct 7, 2026). Another model's tokenizer
# changes these by roughly +-20%.
TOKENS = {                  # (input, output)
    "general": (3100, 320),     # router ~800/50 + answer ~2,300/270
    "simple": (800, 50),        # personal question answered by a template: router only
    "calc": (1350, 140),        # personal calculation: router + personal-reply writer ~550/90
}
MIX = {"general": 0.70, "simple": 0.20, "calc": 0.10}

# Judge (GLOSSARY: a second model, another family, grading general-question answers against
# their sources). Estimate per grade: question + answer + 5 passages + rubric in, 4 verdicts with
# reasons out (the demo's evals/run_evals.py --judge; not metered separately). Priced at the
# same tier as the answering model.
JUDGE_TOKENS = (3000, 250)
SAMPLING_RATE = 0.05        # quality sampling: share of general-question answers graded in production
EVAL_SET_ITEMS = 60         # offline run: general + unanswerable items in the eval set

# LLM price tiers, USD per million tokens (input, output), list prices Oct 2026.
TIERS = {
    "Value, low": (0.15, 0.60),     # open models served by the cloud provider
    "Value, high": (1.00, 5.00),    # small proprietary models (Claude Haiku, GPT-5.x mini class)
    "Premium, low": (2.00, 10.00),  # Claude Sonnet 5.5 class
    "Premium, high": (2.50, 15.00), # GPT-5.6 Terra class
}

# Cloud setup infrastructure, USD a month: AWS Singapore on-demand, or US list price x1.25 where
# no Singapore price was found. Azure is of the same order; quote with its calculator.
SG, H = 1.25, 730


def fargate(vcpu, gb):
    return (vcpu * 0.04048 + gb * 0.004445) * SG * H


INFRA = {
    "Pilot": {
        "containers, 1 replica each (website, backend, ml-service, adapter)": fargate(3.75, 7.5),
        "managed PostgreSQL, 2 vCPU / 8 GB, one zone, 50 GB": 0.20 * H + 7,
        "load balancer": (0.0225 * H + 6) * SG,
        "web application firewall": 20,
        "NAT gateway (outbound)": 0.059 * H + 5,
        "site-to-site VPN to the bank": 0.05 * H * SG,
        "monitoring, secrets, backups": 40,
    },
    "Early production": {
        "containers, 2 replicas each": fargate(7.5, 15),
        "managed PostgreSQL, 2 vCPU / 8 GB, two zones, 100 GB": 0.40 * H + 28,
        "load balancer": (0.0225 * H + 15) * SG,
        "web application firewall": 30,
        "NAT gateways (2 zones)": 2 * 0.059 * H + 15,
        "site-to-site VPN to the bank": 0.05 * H * SG,
        "monitoring, secrets, backups": 80,
    },
    "Large rollout": {
        "containers, 3 replicas, larger backend": fargate(15, 30),
        "managed PostgreSQL, 4 vCPU / 16 GB, two zones, 200 GB": 0.80 * H + 55,
        "load balancer": (0.0225 * H + 60) * SG,
        "web application firewall": 60,
        "NAT gateways (2 zones)": 2 * 0.059 * H + 60,
        "site-to-site VPN to the bank": 0.05 * H * SG,
        "monitoring, secrets, backups": 150,
    },
}

# On-prem production cost per year: hardware spread over 5 years + 10-20% a year running
# (power, cooling, hardware support). From the costing guide (Oct 6, 2026).
ONPREM_YEARLY = (35_000, 70_000)


def per_message(tier):
    i, o = TIERS[tier]
    return sum(MIX[k] * (TOKENS[k][0] * i + TOKENS[k][1] * o) / 1e6 for k in MIX)


def per_grade(tier):
    i, o = TIERS[tier]
    return (JUDGE_TOKENS[0] * i + JUDGE_TOKENS[1] * o) / 1e6


def sampling_per_message(tier):
    """Quality-sampling cost spread over every message (only general answers are sampled)."""
    return MIX["general"] * SAMPLING_RATE * per_grade(tier)


def money(x):
    return f"{x:,.0f}"


def main():
    avg = sum(MIX[k] * sum(TOKENS[k]) for k in MIX)
    print(f"Average tokens per message: {avg:,.0f}\n")
    print("LLM usage, USD a month (PHP):")
    print("| Messages a day | " + " | ".join(TIERS) + " |")
    print("|---|" + "---:|" * len(TIERS))
    for name, n in SCENARIOS.items():
        cells = [f"{money(per_message(t) * n * DAYS)} ({money(per_message(t) * n * DAYS * PHP_PER_USD)})" for t in TIERS]
        print(f"| {name} ({n:,}) | " + " | ".join(cells) + " |")
    print("\nUSD per message: " + ", ".join(f"{t} {per_message(t):.5f}" for t in TIERS))
    print("\nOn-prem break-even, messages a day (on-prem USD 35k-70k a year vs each tier):")
    for t in TIERS:
        lo, hi = (y / (per_message(t) * 365) for y in ONPREM_YEARLY)
        print(f"  {t}: {money(lo)} - {money(hi)}")
    print(f"\nJudge: quality sampling at {SAMPLING_RATE:.0%} of general answers, USD a month (PHP):")
    print("| Messages a day | " + " | ".join(TIERS) + " |")
    print("|---|" + "---:|" * len(TIERS))
    for name, n in SCENARIOS.items():
        cells = [f"{money(sampling_per_message(t) * n * DAYS)} ({money(sampling_per_message(t) * n * DAYS * PHP_PER_USD)})"
                 for t in TIERS]
        print(f"| {name} ({n:,}) | " + " | ".join(cells) + " |")
    print("  Share of the LLM bill: " + ", ".join(f"{t} {sampling_per_message(t) / per_message(t):.1%}" for t in TIERS))
    tokens = EVAL_SET_ITEMS * sum(JUDGE_TOKENS)
    print(f"  Offline run ({EVAL_SET_ITEMS} items, ~{tokens / 1e6:.2f}M tokens), USD: "
          + ", ".join(f"{t} {EVAL_SET_ITEMS * per_grade(t):.2f}" for t in TIERS))
    print("\nCloud setup infrastructure, USD a month (PHP):")
    for s, items in INFRA.items():
        total = sum(items.values())
        print(f"  {s}: {money(total)} ({money(total * PHP_PER_USD)})")
        for k, v in items.items():
            print(f"     {v:6.0f}  {k}")


if __name__ == "__main__":
    main()
