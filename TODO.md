# TODO

## Drop the manual prod/dev flag in other projects (not started)

Life-plan never needs a manual "is this production?" flag to decide whether
API calls hit `localhost:8000` or the live domain — other projects
(`azwgroup`, `biz-poa`, `biz-supa`, `biz-yangu`, `payofina`, `pos-yangu`,
`azwlyrics`) do, and forgetting to flip it before pushing has caused dev
requests to hit production. Investigated why life-plan doesn't need one: see
conversation — every API call reads a single env var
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

## Replicate Jenkins deploy hardening to other apps (not started)

Life-plan's Jenkins→Contabo deploy pipeline was hardened to shrink the blast
radius of a leaked SSH key (previously: full interactive shell as `ubuntu`,
who had unscoped passwordless sudo — a leaked key meant full root). This is
done for life-plan. The same pattern still needs to be applied, one app at a
time, to: `azwgroup`, `biz-poa`, `biz-supa`, `biz-yangu`, `payofina`,
`pos-yangu`, `azwlyrics`. Not started — waiting on the user to give workspace
paths for each app later.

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
     deploy scripts:
     ```bash
     #!/usr/bin/env bash
     set -e
     case "$SSH_ORIGINAL_COMMAND" in
       life-plan) exec /opt/deploy_scripts/life-plan-deploy.sh ;;
       *) echo "Unknown deploy target: '$SSH_ORIGINAL_COMMAND'" >&2; exit 1 ;;
     esac
     ```
     **To onboard a new app: add one more `case` line here** pointing at
     that app's own deploy script, e.g. `azwgroup) exec
     /opt/deploy_scripts/azwgroup-deploy.sh ;;`.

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
