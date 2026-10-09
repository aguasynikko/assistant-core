# Demo setup

The assistant as built for the demo: a fictional bank ("Demo Bank") with synthetic customer data,
running in Docker on a laptop with free services (Groq for the AI models, Langfuse Cloud for traces).
It is not a way to run the assistant at a bank; those are in [deployment/](../deployment/README.md).

## Engineering

| Document | What it covers |
|---|---|
| [architecture.md](architecture.md) | The demo as built: components, request flow, Path A and Path B, AI model access, tracing, data model, ingestion, tenant configuration, frontend |
| [explanation/how-it-works.md](explanation/how-it-works.md) | The two paths and the security rules, in short |
| [reference/services-and-api.md](reference/services-and-api.md) | Services, ports, website pages, chat events |
| [setup-new-machine.md](setup-new-machine.md) | Setting up the project on another laptop |
| [test-questions.md](test-questions.md) | Manual browser test questions |

How-to guides: [change the tenant content](how-to/change-tenant-content.md) ·
[manage the data](how-to/manage-data.md) · [run the tests and evals](how-to/run-tests-and-evals.md) ·
[solve start problems](how-to/troubleshoot-start.md).

Behaviour and goals that apply to every setup: [spec.md](../spec.md), [goals.md](../goals.md).

## Diagrams

[diagrams/](diagrams/): overall architecture, ingestion, Path A, Path B (source:
[make_path_b.py](diagrams/make_path_b.py)) and the generalized on-prem reference used in the
architecture briefing. The current bank-setup diagrams live with each setup in
[deployment/](../deployment/README.md).

## Reports for the boss

In [reports/](reports/):

| Report | Format |
|---|---|
| Project report ([project-report.md](reports/project-report.md)) | Markdown + Word |
| The project report, explained simply ([report-explained.md](reports/report-explained.md)) | Markdown + Word |
| Architecture, explained simply ([architecture-explained.md](reports/architecture-explained.md)) | Markdown + Word |
| Architecture and progress briefing, Phases 0–5b | Word |
| Progress report, Phases 0–5 | Word |
