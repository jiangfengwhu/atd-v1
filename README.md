# atd-v1

Repository base branch initialized by AutoDev Studio (`jiangfengwhu/atd-v1`).

## Admin Bootstrap Configuration

Fresh deployments do not seed a default admin password. Before logging in at `/admin`, configure the `ADMIN_BOOTSTRAP_PASSWORD` secret with a strong password (at least 12 characters):

- **Cloudflare Workers (production)**:
  ```bash
  npx wrangler secret put ADMIN_BOOTSTRAP_PASSWORD
  ```
- **Local development**: add `ADMIN_BOOTSTRAP_PASSWORD=<your-strong-password>` to `.dev.vars`.

If `ADMIN_BOOTSTRAP_PASSWORD` is not configured on a fresh database, `POST /api/admin/login` fails closed with HTTP `503`.

For legacy databases that still have `is_default_password = 1`, all privileged admin APIs return HTTP `403` until the administrator signs in and rotates the password via `POST /api/admin/password` (minimum 12 characters; restoring `'admin'` is forbidden).

