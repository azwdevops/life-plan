# TODO

## Drop the manual prod/dev flag in other projects (in progress)

Life-plan never needs a manual "is this production?" flag to decide whether
API calls hit `localhost:8000` or the live domain — other projects
(`azwgroup`, `biz-poa`, `biz-supa`, `biz-yangu`, `payofina`, `pos-yangu`,
`azwlyrics`) do, and forgetting to flip it before pushing has caused dev
requests to hit production. **Done for `azwgroup` (turned out not
applicable — already automatic via Vite), `biz-supa`, `biz-poa`** (both had
a real manual flag, fixed via `process.env.NODE_ENV === "production"` —
Next's own dev/build mode switch, equivalent to the `NEXT_PUBLIC_*` +
`.env.local` approach below but simpler since these apps only ever build
once, locally, before committing the static export), **`payofina`, and
`biz-yangu`** (both real manual flags, Vite, fixed via
`import.meta.env.PROD`, same as azwgroup — biz-yangu's was actually caught
sitting at `false` in committed code, which would have broken its next
production build). Still to check: `pos-yangu`, `azwlyrics`. Investigated
why life-plan doesn't need one: see conversation — every API call reads a
single env var
(`process.env.NEXT_PUBLIC_API_URL`, falls back to `http://localhost:8000`),
and Next.js itself automatically loads a different `.env*` file depending on
whether `next dev` (development mode) or `next build`/`next start`
(production mode) is running. Each machine (laptop vs. server) keeps its own
gitignored `.env.local`/`.env.production(.local)` file with the right value,
set once, never touched by `git pull`. No runtime boolean check anywhere.

**Important nuance for applying this to the other projects**: not all of
them are Next.js — some use plain React with Vite. The mechanism differs by
tool, so the fix must be adapted per project rather than copy-pasted:

- **Next.js projects**: same pattern as life-plan — a single
  `NEXT_PUBLIC_<...>` env var read via `process.env.*`, with per-machine
  `.env.local` / `.env.production(.local)` files (gitignored) supplying the
  right value, relying on Next's automatic dev/build mode file selection.
- **Vite (React) projects**: equivalent mechanism is `import.meta.env.*`
  with a `VITE_` prefix for anything exposed to client code (e.g.
  `VITE_API_URL`), and Vite's own mode-based env file loading — `.env`,
  `.env.local`, `.env.development`/`.env.development.local` for `vite dev`,
  `.env.production`/`.env.production.local` for `vite build` — picked
  automatically based on the command, same idea as Next's `NODE_ENV`
  switch. Same per-machine gitignored file setup applies.

When this is picked up: identify which stack each project uses (Next.js vs
Vite) first, then apply the matching pattern above and test that a dev run
hits localhost while a production build picks up the real domain, before
removing whatever manual flag that project currently has.

## Replicate Jenkins deploy hardening to other apps (in progress)

Life-plan's Jenkins→Contabo deploy pipeline was hardened to shrink the blast
radius of a leaked SSH key (previously: full interactive shell as `ubuntu`,
who had unscoped passwordless sudo — a leaked key meant full root). This is
done for life-plan, `azwgroup`, `biz-supa`, `biz-poa`, `payofina`, and
`biz-yangu` (code side; each still needs its server-side `dispatch.sh`
line + deploy script applied by hand and a real Jenkins run to confirm).
The same pattern still needs to be applied to: `pos-yangu`, `azwlyrics` —
waiting on the user to resume for each.

### What was done for life-plan

1. **New dedicated SSH key** (`jenkins_dispatch_to_contabo`, comment
   `deploy-dispatcher_laptop-to-contabo`), generated on the laptop (which
   hosts Jenkins directly — no separate Jenkins machine) at
   `/var/lib/jenkins/.ssh/jenkins_dispatch_to_contabo` (+ `.pub`). This key is
   the long-term **shared dispatcher key** other apps will eventually join,
   one at a time — not a key-per-app model.

2. **Dispatcher pattern on the server** so one shared key can safely serve
   multiple apps without opening a shell:
   - `/home/ubuntu/.ssh/authorized_keys` — new key's line uses a forced
     command + closed-off flags:
     ```
     command="/opt/deploy_scripts/dispatch.sh",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty ssh-ed25519 AAAA... deploy-dispatcher_laptop-to-contabo
     ```
     Whatever the client sends after `user@host` is ignored by sshd and
     exposed only via `$SSH_ORIGINAL_COMMAND` inside the forced command.
     The pre-existing shared key (used by all other apps today) is untouched.
   - `/opt/deploy_scripts/dispatch.sh` (server-side, root-owned, `chmod 755`
     so `ubuntu` can't tamper with it even if compromised) reads
     `$SSH_ORIGINAL_COMMAND` and runs one of a whitelisted set of per-app
     deploy scripts. A backup copy (disaster-recovery only, not
     auto-synced) lives at
     `/home/azwzach/github-mine/DevOps/deploy_scripts/dispatch.sh`, kept
     current there every time a new app's `case` line is added — current
     content (life-plan + azwgroup onboarded):
     ```bash
     #!/usr/bin/env bash
     set -e
     case "$SSH_ORIGINAL_COMMAND" in
       life-plan) exec /opt/deploy_scripts/life-plan-deploy.sh ;;
       azwgroup) exec /opt/deploy_scripts/azwgroup-deploy.sh ;;
       *) echo "Unknown deploy target: '$SSH_ORIGINAL_COMMAND'" >&2; exit 1 ;;
     esac
     ```
     **To onboard a new app: add one more `case` line here** (above the
     `*)` catch-all — order matters in bash `case`) pointing at that app's
     own deploy script, and update the backup copy in `deploy_scripts/` to
     match.

3. **Per-app deploy script** (server-side, root-owned) —
   `/opt/deploy_scripts/life-plan-deploy.sh` for life-plan. A backup copy of
   this file (for disaster recovery only, not auto-synced) lives at
   `/home/azwzach/github-mine/DevOps/deploy_scripts/life-plan-deploy.sh` in
   its own standalone git repo the user manages by hand. Each new app needs
   its own equivalent script, following the same shape:
   ```bash
   #!/usr/bin/env bash
   set -e

   cd /home/ubuntu/<app_dir>

   echo "🔑 Loading app environment variables"
   set -a
   source .env
   set +a

   echo "📌 Recording current commit for rollback"
   PREV_COMMIT=$(git rev-parse HEAD)
   echo "Previous commit: ${PREV_COMMIT}"
   echo "${PREV_COMMIT}" > /home/ubuntu/.last_deploy_commit_<app>

   echo "⬇️ Pulling latest changes..."
   git pull github master

   echo "📦 Backend setup"
   source .venv/bin/activate
   pip3 install -r requirements.txt

   echo "💾 Backing up database before migration"
   pg_dump --format=custom "${<APP>_DATABASE_URL}" \
     > /home/ubuntu/db_backups/<app>_$(date +%Y%m%d_%H%M%S).dump
   ls -1t /home/ubuntu/db_backups/<app>_*.dump | tail -n +11 | xargs -r rm --

   cd server
   alembic upgrade head
   cd ..
   deactivate

   echo "📦 Frontend setup"
   cd client
   npm ci --include=dev
   npm run build
   cd ..

   echo "🚀 Restarting PM2"
   pm2 startOrReload client/ecosystem.config.js --env production

   echo "🚀 Restarting services"
   sudo -n /usr/bin/supervisorctl restart nginx-main
   sudo -n /usr/bin/supervisorctl restart uvi-<app>

   echo "✅ Deployment completed successfully."
   ```
   Key gotcha hit for life-plan: `pg_dump` needs the DB URL env var actually
   exported to the shell — if the app loads `.env` via Python only (e.g.
   pydantic-settings/python-decouple), bash won't see it unless the script
   does `set -a; source .env; set +a` itself. Check this per app.

4. **Narrowed sudoers rule** (`visudo` on the server) — replaced a broad
   shared wildcard:
   ```
   ubuntu ALL=(ALL) NOPASSWD: /usr/bin/supervisorctl *
   ```
   with an enumerated restart-only list covering every currently-running
   service across all apps on the box:
   ```
   ubuntu ALL=(ALL) NOPASSWD: /usr/bin/supervisorctl restart celery-beat-payofina, /usr/bin/supervisorctl restart celery-payofina, /usr/bin/supervisorctl restart celery-worker-biz-supa, /usr/bin/supervisorctl restart contabo-azwgroup-tunnel, /usr/bin/supervisorctl restart guni-azwlyrics, /usr/bin/supervisorctl restart nginx-main, /usr/bin/supervisorctl restart uvi-azwgroup, /usr/bin/supervisorctl restart uvi-biz-poa, /usr/bin/supervisorctl restart uvi-biz-supa, /usr/bin/supervisorctl restart uvi-biz-yangu, /usr/bin/supervisorctl restart uvi-life-plan, /usr/bin/supervisorctl restart uvi-payofina, /usr/bin/supervisorctl restart uvi-pos-yangu
   ```
   This already covers all existing services, so no sudoers change should be
   needed just from onboarding an app's *key* — only if a brand-new
   supervisor service is added later (see Ops Guardian Deploy Checklist page
   in the app, `/ops-guardian/deploy-checklist`, which already has a line
   reminding to update sudoers + `dispatch.sh` for new services).

5. **Jenkinsfile** simplified to a bare SSH call using the new key, pinned
   host-key checking, and the app name as the forced-command argument:
   ```groovy
   pipeline {
       agent any
       stages {
           stage('Deploy to server') {
               steps {
                   script {
                       def remoteUser = "ubuntu"
                       def remoteHost = "31.220.86.209"
                       sh """
                           ssh -i /var/lib/jenkins/.ssh/jenkins_dispatch_to_contabo \\
                               -o StrictHostKeyChecking=yes \\
                               -o UserKnownHostsFile=/var/lib/jenkins/.ssh/known_hosts \\
                               ${remoteUser}@${remoteHost} "life-plan"
                       """
                   }
               }
           }
       }
   }
   ```
   For each new app's own `Jenkinsfile`, the same block applies — just swap
   the quoted argument at the end (`"life-plan"` → e.g. `"azwgroup"`) to
   match the `case` label added to `dispatch.sh` in step 2.

6. **`known_hosts` seeding** (one-time per server, not per key/app — already
   done for this Contabo box) via, on the laptop:
   ```bash
   sudo -u jenkins sh -c 'ssh-keyscan -H 31.220.86.209 >> /var/lib/jenkins/.ssh/known_hosts'
   ```
   Gotcha: redirect must be inside the `sudo`'d shell (`sh -c '... >>file'`),
   not after it, or it fails with permission denied.

7. Verified end-to-end on a real Jenkins run: forced command fired with no
   shell/pty, DB backup completed, migration ran, build succeeded, services
   restarted via the narrowed sudoers rule.

### Onboarding checklist for a new app (once a workspace path is given)

- [ ] Add a `case` line to `/opt/deploy_scripts/dispatch.sh` for the app.
- [ ] Write/port `/opt/deploy_scripts/<app>-deploy.sh` (root-owned, same
      shape as step 3 above), including the `.env`-sourcing check.
- [ ] Confirm the narrowed sudoers rule already covers that app's
      supervisor service name(s) — add any missing ones via `visudo`.
- [ ] Update that app's own `Jenkinsfile` to the bare-ssh pattern using the
      shared `jenkins_dispatch_to_contabo` key and that app's forced-command
      argument.
- [ ] Trigger a manual Jenkins run and confirm end-to-end success (backup
      file appears, rollback-commit file written, services restart).
- [ ] That app's *old* key entry in `authorized_keys` can be removed once
      confirmed working, if the app had a separate unrestricted key before —
      otherwise leave other apps' existing keys untouched until each is
      migrated.

### azwgroup — done, verified

Workspace: `/home/azwzach/github-mine/fastapi-nextjs/azwgroup`. Backend only
(FastAPI, `python-decouple`, Postgres via `asyncpg`); DB URL env var is
`AZWGROUP_DATABASE_URL`, loaded from `server/.env`. Current Jenkinsfile only
ever deployed the backend (git pull → venv → `alembic upgrade head` →
restart `nginx-main`/`uvi-azwgroup`) — no frontend build/PM2 step existed in
Jenkins before this, and none was added. Correction: client is **Vite**, not
Next.js as `deploy.sh`'s comments claim — confirmed via
`client/vite.config.ts` and `client/src/lib/globals.ts` using
`import.meta.env.PROD`/`import.meta.env.DEV`. Frontend is a static export
copied to nginx manually per `deploy.sh`, left untouched. `uvi-azwgroup` was
already covered by the narrowed sudoers rule from life-plan's hardening — no
sudoers change needed.

**Prod/dev flag item, checked for azwgroup specifically: already fine, no
action needed.** `globals.ts`'s `production = import.meta.env.PROD` is
Vite's own automatic build-mode flag (true for `vite build`, false for
`vite dev`) — not a manual boolean anyone has to flip. Searched the rest of
`server/` and the client root for any other manual flag (`PRODUCTION =`,
`DEBUG =`, a `.env.production` override) and found none. So azwgroup should
be marked done/not-applicable for the "drop the manual prod/dev flag" TODO
above — the manual-flag problem, if it's real, must live in one of the
*other* apps (biz-poa, biz-supa, biz-yangu, payofina, pos-yangu, azwlyrics),
not azwgroup. Re-check there when picked up.

- [x] `Jenkinsfile` updated to the bare-ssh pattern (`jenkins_dispatch_to_contabo`
      key, argument `"azwgroup"`).
- [x] Server-side: `azwgroup) exec /opt/deploy_scripts/azwgroup-deploy.sh ;;`
      added to `/opt/deploy_scripts/dispatch.sh` by the user (first Jenkins
      run failed with `Unknown deploy target: 'azwgroup'` because this line
      was initially missing; added, then retested successfully). Backup
      copy at `DevOps/deploy_scripts/dispatch.sh` matches.
- [x] Server-side: `/opt/deploy_scripts/azwgroup-deploy.sh` created
      (root-owned `chmod 755`), backed up at
      `DevOps/deploy_scripts/azwgroup-deploy.sh`.
- [x] **User confirmed a real Jenkins run succeeded end-to-end.** azwgroup
      is fully onboarded.
- [x] Prod/dev flag item for azwgroup: confirmed not applicable (see above)
      — no manual flag exists, nothing to change.
- [ ] Old shared key (`jenkins_to_contabo_server`) stays in `authorized_keys`
      for now — other apps still use it until each is migrated in turn.

### biz-supa — code side done, waiting on user's server-side steps + test

Workspace: `/home/azwzach/github-mine/django-nextjs/biz-supa`. **Different
stack from life-plan/azwgroup — Django (not FastAPI).** Backend settings
already auto-select dev/prod via `config.settings.__init__` reading
`BIZ_SUPA_ENVIRONMENT` (decouple) — no manual backend flag, nothing to
change there. DB is split into `BIZ_SUPA_DB_NAME`/`DB_USER`/
`DB_USER_PASSWORD`/`DB_HOST` env vars (no single DATABASE_URL), loaded from
`server/.env` via decouple's automatic upward search — no `set -a; source
.env` needed in the deploy script since Django reads it itself once `cd
server` happens. Existing DB backup is Django-side, not `pg_dump`: `python
manage.py shell -c "...upload_deployment_database_backup_file_as_sql()"`
uploads to Google Drive — kept as-is in the new deploy script rather than
replaced with the pg_dump pattern used for life-plan/azwgroup. Services:
`nginx-main` (shared), `uvi-biz-supa`, `celery-worker-biz-supa` — both
already covered by the existing narrowed sudoers rule, no sudoers change
needed. Frontend is Next.js statically exported (`next build` → `out/` →
copied into `server/build/`, which is committed straight to git) and served
by Django as static files — not PM2/node-server, so no frontend build step
belongs in the deploy script; the user builds and commits it locally.

**Prod/dev flag item, checked for biz-supa specifically: confirmed real,
now fixed.** `client/src/config/app.ts` had `export const IS_PRODUCTION =
true;` — a manually-flipped boolean picking the API origin
(`bizsupa.azwgroup.com` vs `localhost:8000`), with a comment literally
saying "Flip to true for production". Changed to
`process.env.NODE_ENV === "production"`, which Next.js sets automatically
(`next build` → production, `next dev` → development) — same fix pattern as
azwgroup's Vite `import.meta.env.PROD`, just Next's equivalent. Updated a
stale comment in `client/src/lib/pwa.ts` that described the old flag as
"manually-flipped" (its hostname-check fallback logic is still needed and
unchanged — a committed production build served over localhost would still
read `NODE_ENV=production`, so the PWA-name-suffix workaround stays).

- [x] `Jenkinsfile` updated to the bare-ssh pattern (`jenkins_dispatch_to_contabo`
      key, argument `"biz-supa"`).
- [x] `biz-supa) exec /opt/deploy_scripts/biz-supa-deploy.sh ;;` added to
      `DevOps/deploy_scripts/dispatch.sh` (backup copy) — **user still needs
      to add this same line to the real server-side
      `/opt/deploy_scripts/dispatch.sh`**, same as azwgroup's first-run
      failure.
- [x] `DevOps/deploy_scripts/biz-supa-deploy.sh` written (backup copy,
      644, matching the others) — **user still needs to create
      `/opt/deploy_scripts/biz-supa-deploy.sh` on the server from this
      content** (root-owned, `chmod 755`).
- [x] Prod/dev flag fixed in code (`config/app.ts` + `pwa.ts` comment).
- [ ] User applies the two server-side pieces by hand, triggers a manual
      Jenkins run, confirms success — same as azwgroup.

### biz-poa — code side done, waiting on user's server-side steps + test

Workspace: `/home/azwzach/github-mine/django-nextjs/biz-poa`. Same Django
stack/shape as biz-supa: backend auto-selects dev/prod via
`BIZ_POA_ENVIRONMENT` (decouple), DB split into `BIZ_POA_DB_NAME`/`DB_USER`/
`DB_USER_PASSWORD`/`DB_HOST` from `server/.env`, Google-Drive DB backup via
the same `upload_deployment_database_backup_file_as_sql()` management
command, static-exported Next.js frontend committed into `server/build/`.
Only difference: **no celery worker** — just `nginx-main` + `uvi-biz-poa`,
both already covered by the existing sudoers rule.

**Prod/dev flag: also confirmed real, now fixed.** Same
`IS_PRODUCTION = true` pattern in `client/src/config/app.ts`, fixed the same
way (`process.env.NODE_ENV === "production"`). No `pwa.ts` in this app, so
no second file to touch.

- [x] `Jenkinsfile` updated to the bare-ssh pattern, argument `"biz-poa"`.
- [x] `biz-poa) exec /opt/deploy_scripts/biz-poa-deploy.sh ;;` added to
      `DevOps/deploy_scripts/dispatch.sh` (backup copy) — **user still needs
      to add this line to the real server-side
      `/opt/deploy_scripts/dispatch.sh`**.
- [x] `DevOps/deploy_scripts/biz-poa-deploy.sh` written (backup copy, 644)
      — **user still needs to create
      `/opt/deploy_scripts/biz-poa-deploy.sh` on the server from this
      content** (root-owned, `chmod 755`).
- [x] Prod/dev flag fixed in code (`config/app.ts`).
- [ ] User applies the two server-side pieces by hand, triggers a manual
      Jenkins run, confirms success.

### payofina — code side done, waiting on user's server-side steps + test

Workspace: `/home/azwzach/github-mine/django-nextjs/payofina`. Django
backend (settings module `payofina.settings`, not an `apps/` package —
backup command is `core.utils_db_backup`, not `apps.core...`), **Vite**
frontend (not Next.js — confirmed via `client/vite.config.js`). Backend
already auto-selects dev/prod via `PAYOFINA_PRODUCTION` env var (decouple,
int flag, default `1`) picking `.production`/`.dev` settings modules — no
backend change needed. DB vars: `DB_NAME_PAYOFINA2`/`DB_USER`/
`DB_USER_PASSWORD`/`DB_HOST` from `server/.env`. Repo on server lives at
`/home/ubuntu/payofina` (even though the GitHub repo itself is
`payofina2`). Services: `nginx-main`, `uvi-payofina`,
`celery-beat-payofina`, `celery-payofina` — all four already covered by the
existing narrowed sudoers rule, no sudoers change needed. There's also a
`Jenkinsfile_LOCAL_SERVER` file in the repo root — left untouched, out of
scope (this hardening only covers the Contabo/production `Jenkinsfile`).

**Prod/dev flag: confirmed real (Vite this time), now fixed.**
`client/src/utils/globals.js` had `production: true` — a manually-flipped
boolean read by `API.js` and `useSSECache.js` to pick the API origin.
Fixed to `production: import.meta.env.PROD`, Vite's own automatic
build-mode flag — same fix as azwgroup's `globals.ts`, since this is also a
Vite app.

- [x] `Jenkinsfile` updated to the bare-ssh pattern, argument `"payofina"`.
- [x] `payofina) exec /opt/deploy_scripts/payofina-deploy.sh ;;` added to
      `DevOps/deploy_scripts/dispatch.sh` (backup copy) — **user still needs
      to add this line to the real server-side
      `/opt/deploy_scripts/dispatch.sh`**.
- [x] `DevOps/deploy_scripts/payofina-deploy.sh` written (backup copy, 644)
      — **user still needs to create
      `/opt/deploy_scripts/payofina-deploy.sh` on the server from this
      content** (root-owned, `chmod 755`).
- [x] Prod/dev flag fixed in code (`client/src/utils/globals.js`).
- [ ] User applies the two server-side pieces by hand, triggers a manual
      Jenkins run, confirms success.

### biz-yangu — code side done, waiting on user's server-side steps + test

Workspace: `/home/azwzach/github-mine/django-react/biz-yangu`. Same
Django/Vite shape as the other apps (`BIZ_YANGU_ENVIRONMENT` env var picks
`.prod`/`.dev` automatically, DB split into `BIZ_YANGU_DB_NAME`/`DB_USER`/
`DB_USER_PASSWORD`/`DB_HOST` from `server/.env`, Google-Drive DB backup via
`apps.core.utils_db_backup`, static-exported Vite frontend committed into
`server/build/`). Services: `nginx-main` + `uvi-biz-yangu` only (no
celery) — both already covered by the existing sudoers rule.

**Prod/dev flag: confirmed real, and already caught in the wrong state.**
`client/src/config/app.ts` had `export const IS_PRODUCTION = false;` —
not just manually-flipped but **currently set to the dev value in
committed code**, which would have silently broken the production build
(relative API URLs with no Vite dev proxy to catch them) on the next
deploy. Fixed to `import.meta.env.PROD`, same as azwgroup/payofina. This
app also has the same `pwa.ts` scaffolding as biz-supa — updated its stale
"manually-flipped flag" comment the same way, logic unchanged.

- [x] `Jenkinsfile` updated to the bare-ssh pattern, argument `"biz-yangu"`.
- [x] `biz-yangu) exec /opt/deploy_scripts/biz-yangu-deploy.sh ;;` added to
      `DevOps/deploy_scripts/dispatch.sh` (backup copy) — **user still needs
      to add this line to the real server-side
      `/opt/deploy_scripts/dispatch.sh`**.
- [x] `DevOps/deploy_scripts/biz-yangu-deploy.sh` written (backup copy,
      644) — **user still needs to create
      `/opt/deploy_scripts/biz-yangu-deploy.sh` on the server from this
      content** (root-owned, `chmod 755`).
- [x] Prod/dev flag fixed in code (`config/app.ts` + `pwa.ts` comment) —
      **this one actually mattered**, not just a hygiene fix.
- [ ] User applies the two server-side pieces by hand, triggers a manual
      Jenkins run, confirms success.

## Ops Guardian Deploy Checklist page (done)

Added `/ops-guardian/deploy-checklist` — static frontend-only checklist (no
DB model/endpoint, by explicit choice) listing things to remember when
deploying something new (e.g. add new supervisor restart commands to
sudoers + `dispatch.sh`). Seeded with the sudoers/dispatch reminder above.
Keep adding items here as new deploy gotchas come up.

## Claude Code "never commit" hard rule (done, for context)

After an accidental commit was made and undone, a hard technical block was
added (not just a written instruction) so Claude Code can never run
`git commit` for any project: `permissions.deny` in
`~/.claude/settings.json` now includes `Bash(git commit)` and
`Bash(git commit *)`. Verified live (denied as expected). The user always
commits their own work; Claude Code only provides commit message text on
request.

## Open item: `deploy_scripts` backup repo push (unresolved)

The standalone `/home/azwzach/github-mine/DevOps/deploy_scripts/` repo (disaster-recovery
backup copies of server deploy scripts across projects) failed to push to a
new GitHub repo with "the receiving end does not support this repository's
hash algorithm" — caused by picking SHA-256 in GitHub's repo-creation UI
instead of the default SHA-1. Recommended fix (not yet confirmed done):
delete and recreate the GitHub repo choosing SHA-1, then re-add the remote
and push the existing (already SHA-1) local repo.
