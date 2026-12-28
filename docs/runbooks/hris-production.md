# HRIS production runbook

## Service summary

| Item             | Value                                                              |
| ---------------- | ------------------------------------------------------------------ |
| Public URL       | `https://hr.tcl-it.tech`                                           |
| App container    | CT `111` `hris-prod` (`192.168.88.42`)                             |
| App port         | `3000` (internal)                                                  |
| Reverse proxy    | Caddy on CT `110` `caddy` (`192.168.88.40`)                        |
| Database         | PostgreSQL 17, `hris_prod`, role `hris`, local `127.0.0.1:5432`    |
| App directory    | `/opt/hris`                                                        |
| Environment file | `/opt/hris/.env.production` (`root:hris`, mode `640`)              |
| Uploads          | `/var/lib/hris/uploads`                                            |
| Service          | `hris.service`                                                     |
| Background jobs  | `hris-jobs.timer` → `hris-jobs.service`, every minute              |
| Backups          | `hris-prod-backup.timer` → `hris-prod-backup.service`, daily 02:30 |
| Backup directory | `/var/backups/hris`                                                |

The app is a standalone Next.js build. The production process runs
`/usr/local/bin/node /opt/hris/.next/standalone/server.js` as user `hris`.

## Provisioning state

- Installed from the Debian 13 template with Node.js 24.24.0 and PostgreSQL 17.
- Database migrations are applied with Prisma migrate deploy.
- Seeded with `SEED_PROFILE=minimal`, then the extra `TCN` and `TCL` tenants were
  removed. Production has one company, `STC`, with the 12 minimal STC demo
  accounts with `@stc.com` emails (`platform@stc.com`, `tenant.admin@stc.com`,
  `hrd@stc.com`, etc.). The seed source uses `@example.com`; production emails
  were migrated to `@stc.com` in the database. All demo accounts use password
  `password`; change them before real use.
- The `pg_trgm` extension is installed in `hris_prod` by the `postgres`
  superuser. Application migrations run as role `hris`.

## Environment and secrets

Do not print `/opt/hris/.env.production` in tickets or chat. It contains:

- `DATABASE_URL` and generated role password
- `BETTER_AUTH_SECRET`
- `INTERNAL_JOB_TOKEN`
- `NEXT_PUBLIC_APP_NAME="Employee Platform - STC"`
- `NEXT_PUBLIC_APP_URL=https://hr.tcl-it.tech`
- `BETTER_AUTH_URL=https://hr.tcl-it.tech`
- `UPLOAD_DIR=/var/lib/hris/uploads`
- `RATE_LIMIT_TRUSTED_PROXY_HEADER=x-real-ip`
- `SEED_PROFILE=minimal`

Read it on the Proxmox host as root:

```sh
ssh branch-pve "pct exec 111 -- sed -n '1,120p' /opt/hris/.env.production"
```

SMTP is disabled by the default notification config. To enable email, configure
SMTP variables in `.env.production` and enable `NOTIFICATION.email_enabled` in
`/admin/configuration`.

## DNS and TLS

`hr.tcl-it.tech` is a DNS-only A record to `36.88.40.74`. Caddy on CT 110 owns
public ports 80 and 443 and obtains/renews the Let's Encrypt certificate
automatically.

Caddy site file on CT 110:

```text
/etc/caddy/sites.d/hr.tcl-it.tech.caddy
```

It reverse-proxies `http://192.168.88.42:3000` and passes `X-Real-IP`:

```caddyfile
hr.tcl-it.tech {
	encode zstd gzip
	reverse_proxy http://192.168.88.42:3000 {
		header_up X-Real-IP {remote_host}
	}
	log {
		output file /var/log/caddy/access.log {
			roll_size 100MiB
			roll_keep 5
		}
		format json {
			time_format rfc3339
		}
	}
}
```

Check and reload Caddy:

```sh
ssh branch-pve "pct exec 110 -- caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile"
ssh branch-pve "pct exec 110 -- systemctl reload caddy"
ssh branch-pve "pct exec 110 -- journalctl -u caddy -n 50 --no-pager"
```

## Health checks

From outside:

```sh
curl -fsSI https://hr.tcl-it.tech/login
curl -fsS https://hr.tcl-it.tech/api/health
```

From the app container:

```sh
ssh branch-pve "pct exec 111 -- bash -lc 'systemctl is-active hris; curl -fsS http://127.0.0.1:3000/api/health'"
ssh branch-pve "pct exec 111 -- bash -lc 'systemctl status hris --no-pager'"
ssh branch-pve "pct exec 111 -- bash -lc 'journalctl -u hris -n 100 --no-pager'"
```

Database checks:

```sh
ssh branch-pve "pct exec 111 -- bash -lc 'runuser -u postgres -- psql -d hris_prod -tAc \"select code from tenants order by code;\"'"
ssh branch-pve "pct exec 111 -- bash -lc 'runuser -u postgres -- psql -d hris_prod -tAc \"select code, name from companies order by code;\"'"
ssh branch-pve "pct exec 111 -- bash -lc 'runuser -u postgres -- psql -d hris_prod -tAc \"select email, status from users order by email;\"'"
```

Expected: one tenant `STC`, one company `STC`, and 12 active minimal demo
accounts.

## Deploying an update

Run from the repository checkout on the workstation. This copies source files
only and preserves `/opt/hris/.env.production` and uploaded files.

```sh
set -e
git archive HEAD -- src prisma public scripts tests package.json package-lock.json \
  next.config.ts prisma7.config.ts tsconfig.json vitest.config.ts components.json \
  eslint.config.mjs .prettierrc .prettierignore .gitignore LICENSE Makefile \
  README.md .nvmrc | gzip -c > /tmp/hris-prod-src.tgz
scp -q /tmp/hris-prod-src.tgz branch-pve:/tmp/hris-prod-src.tgz
ssh branch-pve "pct push 111 /tmp/hris-prod-src.tgz /tmp/hris-prod-src.tgz && rm -f /tmp/hris-prod-src.tgz"
ssh branch-pve "pct exec 111 -- bash -lc '
  set -e
  systemctl stop hris
  tar -xzf /tmp/hris-prod-src.tgz -C /opt/hris
  rm -f /tmp/hris-prod-src.tgz
  chown -R hris:hris /opt/hris
  chown root:hris /opt/hris/.env.production
  chmod 640 /opt/hris/.env.production
  su -s /bin/bash hris -c \"cd /opt/hris && export PATH=/usr/local/bin:/usr/bin:/bin && NODE_ENV=development npm ci --include=dev && set -a && . ./.env.production && set +a && npx prisma generate && npx prisma migrate deploy && npm run build\"
  rm -rf /opt/hris/.next/standalone/.next/static /opt/hris/.next/standalone/public
  cp -a /opt/hris/.next/static /opt/hris/.next/standalone/.next/static
  cp -a /opt/hris/public /opt/hris/.next/standalone/public
  chown -R hris:hris /opt/hris/.next
  systemctl start hris
  systemctl is-active hris
'"
rm -f /tmp/hris-prod-src.tgz
```

Do not run `npm ci` with `NODE_ENV=production` sourced; it omits build-time
dev dependencies such as TypeScript, Tailwind and Prisma CLI. If dependencies
did not change, `npm ci` can be skipped for a faster deploy. If the schema
changed, run `npx prisma migrate deploy` before building or restarting. After
the restart, verify the health endpoint and recent logs.

Do not run the seed on production as part of a normal deploy. It can recreate
extra tenants and reset demo records.

## Background jobs

`hris-jobs.timer` calls `/api/internal/jobs/run` on the local app port each
minute with `INTERNAL_JOB_TOKEN` and an `Idempotency-Key` timestamp. It drives
exports, notifications, workflow retries, leave accrual and other scheduled
tasks. In the systemd unit, keep `date +%%s` (escaped percent) so systemd passes
`%s` to the shell instead of expanding it as a specifier; verify with
`systemctl show hris-jobs.service -p ExecStart`.

```sh
ssh branch-pve "pct exec 111 -- systemctl list-timers --all | grep hris"
ssh branch-pve "pct exec 111 -- systemctl start hris-jobs.service"
ssh branch-pve "pct exec 111 -- journalctl -u hris-jobs.service -n 50 --no-pager"
```

## Backups and restore

Daily backups run at 02:30 system time:

```sh
ssh branch-pve "pct exec 111 -- systemctl list-timers --all | grep hris-prod-backup"
ssh branch-pve "pct exec 111 -- ls -lh /var/backups/hris"
```

Each run writes:

- `db-<UTC timestamp>.sql.gz` — `pg_dump` of `hris_prod`
- `uploads-<UTC timestamp>.tar.gz` — upload directory

Files older than 14 days are removed. Copy backups off the container or to
long-term storage for disaster recovery.

Restore database (destructive; stop the app first):

```sh
ssh branch-pve "pct exec 111 -- bash -lc '
  set -e
  systemctl stop hris
  runuser -u postgres -- dropdb --if-exists hris_prod
  runuser -u postgres -- createdb -O hris hris_prod
  runuser -u postgres -- psql -d hris_prod -c \"CREATE EXTENSION IF NOT EXISTS pg_trgm;\"
  gunzip -c /var/backups/hris/db-<timestamp>.sql.gz | runuser -u postgres -- psql -d hris_prod
  systemctl start hris
'"
```

Restore uploads if needed:

```sh
ssh branch-pve "pct exec 111 -- bash -lc '
  systemctl stop hris
  tar -xzf /var/backups/hris/uploads-<timestamp>.tar.gz -C /var/lib/hris
  chown -R hris:hris /var/lib/hris/uploads
  systemctl start hris
'"
```

## Troubleshooting

- **502 from Caddy**: check `systemctl status hris`, app logs, port 3000, and
  `curl http://127.0.0.1:3000/api/health` in CT 111.
- **TLS error on the public domain**: confirm `hr.tcl-it.tech` resolves directly
  to `36.88.40.74` (DNS only, not proxied), Caddy is running, and port 80 is
  reachable for ACME HTTP challenge.
- **Database connection errors**: verify `DATABASE_URL` in `.env.production`,
  `systemctl status postgresql`, and `pg_isready` in CT 111.
- **Build failures**: ensure Node is `/usr/local/bin/node`, run as `hris`, and
  source `/opt/hris/.env.production` before Prisma/Next commands.
- **Exports stuck queued**: check `hris-jobs.timer` and `hris-jobs.service` logs;
  the job runner must reach the local app with the internal token.
- **Unexpected tenants/companies**: production should contain only `STC`. Check
  `tenants` and `companies` tables; never delete rows manually without
  preserving referential integrity.

## Maintenance checklist

- Change all demo account passwords immediately after handover.
- Configure SMTP before enabling email notifications.
- Keep regular off-container backups and test restores.
- Review `/admin/audit`, failed exports and job logs periodically.
- Keep CT 111 patched with `apt-get update && apt-get upgrade`.
- Rotate `BETTER_AUTH_SECRET` and `INTERNAL_JOB_TOKEN` during planned windows;
  update `.env.production`, then restart `hris` and `hris-jobs.timer` consumers.
