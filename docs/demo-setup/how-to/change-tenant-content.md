# Change the tenant content

All text that the website shows comes from `tenants/<tenant_id>/config.yaml`. All facts (rates, fees, requirements) come from the documents in `tenants/<tenant_id>/docs/`. Do not put bank text in the frontend code.

## After you change `config.yaml`

1. Make the site guide again:

   ```bash
   cd backend && python -m app.site_guide --tenant demo-bank && cd ..
   ```

2. Ingest the documents again. See [Manage the data](manage-data.md).

3. Build and start the backend and the frontend again:

   ```bash
   docker compose up -d --build backend frontend
   ```

> **NOTE:** A backend test fails if `docs/site-guide.md` is not current. The test also fails if the website shows a configuration field that is not in the guide.

## After you change a document or an eval question

Check the eval set:

```bash
python evals/check_eval_set.py
```

## Build the PDF documents again

The PDF documents come from the HTML files in `tenants/<tenant_id>/pdf-src/`. After you change an HTML file, run this script. It operates only on Windows:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build_pdfs.ps1
```
