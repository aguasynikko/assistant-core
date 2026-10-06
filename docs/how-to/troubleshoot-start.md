# Solve start problems

Use this guide when `docker compose up -d` fails.

| Message | Cause | Solution |
|---|---|---|
| `the --mount option requires BuildKit` | The buildx plugin is not installed | Install buildx. Arch: `sudo pacman -S docker-buildx`. Docker Desktop includes it. Check with `docker buildx version`. |
| `Bind for 0.0.0.0:5432 failed: port is already allocated` | Another program uses the port | Set `POSTGRES_PORT=5433` in `.env`. Scripts on your computer then use `localhost:5433` in `DATABASE_URL`. |
| `failed to bind host port 0.0.0.0:8080/tcp` | Another program (for example nginx) uses the Keycloak port | Stop that program. Do not change the Keycloak port. The token issuer `http://localhost:8080/...` is set in more than one place. |
| `invalid environment variable: =NAME` | A line in `.env` has no `=` or value | Correct the line. Compare `.env` with `.env.example`. |

The ports 3000, 8000, 8001 and 8002 are fixed in `docker-compose.yml`.

## Find the program that uses a port

Linux:

```bash
ss -ltnp | grep :<port>
```

PowerShell (the last number is the process ID):

```powershell
netstat -ano | findstr :<port>
Get-Process -Id <process ID>
```

## The backend is not healthy

The backend reports "unhealthy" until the embedding model is loaded. This takes up to 90 seconds on the first start. Wait, then run `docker compose ps`.
