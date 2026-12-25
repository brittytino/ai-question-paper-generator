# Share one copy with a department

By default only the computer running the app can open it. To let others in, set a password and put it behind https.

1. Create a file named `.env` next to `docker-compose.yml`:

   ```
   APP_PASSWORD=a long password you share with colleagues
   QP_LOCAL_ONLY=0
   QP_PUBLIC_URL=https://qp.your-college.edu
   ```

2. `docker compose up -d`
3. Point an https reverse proxy at port 4310. With [Caddy](https://caddyserver.com):

   ```
   qp.your-college.edu {
     reverse_proxy 127.0.0.1:4310
   }
   ```

   The proxy must pass the original `Host` header, as Caddy does. In nginx add `proxy_set_header Host $host;` and `proxy_read_timeout 600s;`.

## Know before you share

- **There is one password and one shared space.** Everyone who signs in sees every paper, including unused exams, and uses the same AI key. If that is not acceptable, each teacher should run their own copy.
- The app will not start on a network address without a password.
- Without https, the password travels unprotected.

## Settings

| Variable | Meaning | Default |
| --- | --- | --- |
| `PORT` | Port | `4310` |
| `QP_HOST` | Address to listen on | `127.0.0.1` |
| `APP_PASSWORD` | Password, 8 characters or more | none |
| `QP_DATA_DIR` | Data folder | `qp-generator-data` in your home folder |
| `QP_PUBLIC_URL` | Address used in links given to AI apps | `http://localhost:4310` |
| `QP_NO_BROWSER` | Set to `1` so the start script does not open a browser | off |

## Backup

```bash
docker compose cp app:/data ./qp-backup
```

## Ollama with Docker

In Settings, use the address `http://host.docker.internal:11434/v1`. Ollama must accept connections from Docker: set `OLLAMA_HOST=0.0.0.0` and keep port 11434 closed in your firewall.
