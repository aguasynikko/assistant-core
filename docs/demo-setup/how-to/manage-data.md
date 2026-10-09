# Manage the data

## Apply the database migrations

The migrations are in `db/migrations/`. The runner applies each file one time, in filename order.

- Local database:

  ```bash
  docker compose run --rm migrate
  ```

- Neon database (uses `NEON_DATABASE_URL` from `.env`):

  ```bash
  docker compose run --rm migrate-neon
  ```

To add a migration, add a file with the next number, for example `003_<name>.sql`.

## Ingest the documents

```bash
docker compose run --rm ingestion --tenant demo-bank
```

The ingestion skips documents that did not change. Options:

- `--dry-run`: Parses and chunks the documents. Does not write to the database.
- `--target neon`: Writes to the Neon database.
