#!/usr/bin/env bash
# frontend/portfolio: this site's deploy, run on the VPS as root by the deploy gate's
# dispatcher (/usr/local/sbin/lendyph-deploy), always from the tip of the branch the
# site tracks, never from the commit that asked for it. Moved verbatim from
# .github/workflows/deploy-portfolio.yml (2026-11-30, separate deploy identities): the workflow now
# only asks the gate to run it, and this file is still the reviewed copy.
# The dispatcher sets EXPECTED_SHA and EXPECTED_REF (the workflow run's
# commit and ref), HOME=/root and a fixed PATH, as the SSH session did before.
set -e

# Stamped before anything else — before the flock in particular, so a long
# queue wait behind another frontend build cannot make a real build look
# stale. The build-freshness assertion at the end compares against this to
# tell "the build ran during THIS deploy" from "this is last deploy's
# output, still sitting on disk".
DEPLOY_STARTED=$(date +%s)

# Serialize with the other frontend deploys. All five frontends build on
# the same 8 GB box; three concurrent `next build`s took it to 197 MB
# free with swap at 4093/4095 on 2026-08-25. Held for the whole script
# and released when it exits. These steps are inlined rather than
# calling this directory's deploy.sh, so the lock is taken here rather
# than wrapping one.
#
# QUEUE DEPTH went up on 2026-09-16, when this deployment moved from
# `main` to `development`. A push to `development` now starts THREE
# frontend builds that all want this one lock — deploy-staging.yml
# (lendy.ph staging), deploy-binhs-coop.yml (binhs staging) and this
# one — where it used to start two. They queue rather than race, which
# is correct and is the whole point of the lock.
#
# The ceiling to watch is not this -w: it is the ssh-action's
# `command_timeout: 20m` on the step below. This waits up to 2400s
# (40 min) for the lock, so the ssh session is killed at 20 minutes
# while flock is still patiently waiting — the lock wait cannot
# actually be spent. Two slow builds ahead in the queue are enough to
# reach that on a box that swaps this hard. The failure is not silent
# (the step reds, the retry below sleeps 240s and tries again, and by
# then the queue has usually drained), but if this deployment starts
# timing out on busy days, raise command_timeout toward the 40 min this
# already permits rather than shortening the wait.
exec 9>/var/lock/lendyph-frontend-build.lock
flock -w 2400 9

APP=lendyph-frontend-staging
# The -staging suffix on this directory and on the pm2 app is
# historical, and still is: this is the owner's PORTFOLIO deployment,
# not the product's staging environment (that is
# staging-app.lendyph.com, /var/www/lendyph-com-frontend-staging).
# Neither name is changed because pm2 and nginx both key off them.
#
# What the name no longer does is mislead about the branch. This used
# to be a genuine trap — directory said -staging, box tracked `main`.
# As of 2026-09-16 the branch was moved to match the name, so -staging
# here honestly means "follows `development`".
#
# Unchanged is where the authority lives: the
# `git checkout -f -B development origin/development` below is what
# actually decides the branch. DEPLOY_BRANCH is only this script's
# claim about it, it must stay in step with that line, and the
# post-deploy assertion at the bottom is what checks the pair against
# each other. If you change one, change both.
DEPLOY_DIR=/var/www/lendyph-frontend-staging
DEPLOY_BRANCH=development

cd "$DEPLOY_DIR"

# Assert the pm2 app exists BEFORE anything destructive. `rm -rf .next`
# below deletes the chunks the running server is still serving, so if
# the restart afterwards can't find the app, the site 500s on every
# chunk until someone restarts it by hand. That is exactly what a
# stale app name here caused once already — and because the old
# script had no `set -e`, the job still reported green. Unlike the
# lendyph-com-* deploy.sh scripts there is no `|| pm2 start` fallback
# here, so this stays a hard gate.
echo "=== Checking pm2 app '$APP' exists ==="
pm2 describe "$APP" > /dev/null

echo "=== Fetching latest ==="
# Fetches one ref by name, but this box's remote.origin.fetch is the
# default +refs/heads/*:refs/remotes/origin/*, so it also opportunistic-
# ally updates refs/remotes/origin/development — which the dispatch path
# of the assertion below needs in order to resolve a branch tip. That
# ref is already present here (verified on the box 2026-09-16), and this
# fetch runs in the same ssh session, before the check.
git fetch origin development
# `-f` throws away local edits (the box's own deploy.sh does
# `git checkout -- .` for the same reason) and `-B` creates-or-repoints
# a local `development` at origin/development, so this is idempotent
# whichever branch the directory was last left on — including `main`,
# where it sat until this change. `-B` is also what moves .git/HEAD onto
# refs/heads/development: a bare `git reset --hard origin/development`
# would move the commit while leaving HEAD on a branch still NAMED
# `main`, which is how a box ends up reporting the wrong branch while
# serving the right code.
echo "=== Resetting to match origin/development ==="
git checkout -f -B development origin/development
echo "=== Current commit ==="
git log --oneline -1
# `npm ci`, not `npm install`: install resolves a tree that can drift
# from the lockfile, and this box had a dirty package-lock.json to show
# for it. Today's drift was metadata-only, which is precisely why it
# should not be allowed to accumulate — the next one would hide in it.
echo "=== Installing dependencies ==="
npm ci --no-audit --no-fund
echo "=== Clearing Next.js cache ==="
rm -rf .next
# This box swaps hard (~3.2G/4.0G) and the default heap OOMs the Next
# build, so a ceiling is needed — but 3072 was standing permission to
# take 3 GB on a host with ~4 GB available. The observed live build peaks
# at 1.07 GB, so 2048 keeps ~2x headroom while halving the blast radius
# of a build that evicts other tenants' pages. Matches the four deploy.sh
# scripts.
echo "=== Building ==="
NODE_OPTIONS="--max-old-space-size=2048" npm run build

# NEXT_PUBLIC_API_URL is inlined at build time and decides which backend
# — and therefore which tenant database — this bundle talks to. A build
# run against the wrong .env produces a perfectly valid bundle that
# silently reads someone else's data; that has happened here before.
# Refuses to restart if the baked destination does not match this
# directory's own .env.
/usr/local/bin/lendyph-assert-artifact.sh /var/www/lendyph-frontend-staging
echo "=== Restarting PM2 ==="
pm2 restart "$APP" --update-env
pm2 save

# Fail loudly if the app did not come back up.
echo "=== Verifying '$APP' is online ==="
pm2 describe "$APP" | grep -q "status.*online"

# --- Did this deploy actually land? -----------------------------------------
# Nothing here used to assert the OUTCOME of a deploy. A green job proved that
# ssh connected and the deploy script exited 0 — not that the checkout moved.
# Every production verification this week was done by hand (reading /api/health,
# or `git rev-parse HEAD` over ssh) precisely because the job could not answer
# it: `Deploy Portfolio` failed with `dial tcp :22 i/o timeout` and its re-run
# failed the same way, four attempts across two runs; five other jobs failed on
# four occasions in one day and every one was fixed by a re-run with nothing
# changed; and a `Deploy binhs-coop` run was once dropped outright by a shared
# concurrency group, leaving the client's production frontend simply never
# updated. A box left on old code still returns HTTP 200 and still looks
# healthy from every angle except the deployed commit.
#
# Deliberately NOT an equality test against this run's commit. The deploy does
# `git fetch origin <branch>` + `git checkout -f -B <branch> origin/<branch>`, so it ships
# the branch tip AT THE MOMENT IT RUNS, not the commit that triggered this run;
# and the concurrency group queues deploys rather than cancelling them, so a
# queued older run can legitimately ship newer code. Ancestry is the honest
# assertion: HEAD must CONTAIN this run's commit, and is allowed to be ahead.
#
# This lives in the workflow rather than in deploy.sh because the on-VPS scripts
# are unversioned — they exist only on the box and can change without review.
# This is the copy that goes through review.
echo "=== Verifying $DEPLOY_DIR advanced to contain $EXPECTED_SHA ==="
cd "$DEPLOY_DIR"

if [ -z "${EXPECTED_SHA:-}" ]; then
  echo "DEPLOY VERIFICATION FAILED: EXPECTED_SHA never reached the box."
  echo "It travels via the ssh-action's envs: input — check it is listed there."
  exit 1
fi

DEPLOYED_SHA=$(git rev-parse HEAD)

if [ "${EXPECTED_REF:-}" != "$DEPLOY_BRANCH" ]; then
  # This run's ref is NOT the branch this directory tracks, so this run's commit
  # is not expected to appear in this history at all and ancestry would be a
  # guaranteed false failure.
  #
  # Moving this deployment from `main` to `development` did NOT retire this
  # branch — it swapped which side triggers it. workflow_dispatch defaults to
  # the repository's default branch, which is `main`, while this directory now
  # tracks `development`, so every hand-dispatched portfolio refresh lands
  # here. (Before the move it was the reverse: a dispatch matched and it was a
  # push from `development` that would not have.) Either way the mismatch is
  # unfixable by ancestry: `main` is PERMANENTLY ahead of `development` because
  # every promotion merges development -> main through a GitHub merge commit
  # that is never merged back, so origin/main's tip is by construction never an
  # ancestor of development. Measured 2026-09-16: 10 such commits in this repo,
  # 0 flowing the other way. Asserting ancestry would red a deploy that did
  # exactly the right thing.
  #
  # The fallback below needs refs/remotes/origin/$DEPLOY_BRANCH to exist.
  # `git fetch origin <branch>` fetches only the one ref, so a directory that
  # has only ever fetched `main` will not have the other one at all — that is
  # precisely why /var/www/binhs-coop-backend and /var/www/lendyph-backend had
  # no refs/remotes/origin/development. This directory is not one of those: it
  # already carries refs/remotes/origin/development (and a local `development`
  # branch), and after this change its own fetch maintains it. Verified on the
  # box 2026-09-16.
  #
  # Assert what is still true and still worth asserting: the reset landed on the
  # tip the deploy just fetched, in this same ssh session.
  echo "NOTE: this run is on '${EXPECTED_REF:-<unset>}' but $DEPLOY_DIR tracks '$DEPLOY_BRANCH',"
  echo "      so ancestry is not assertable here; asserting HEAD == origin/$DEPLOY_BRANCH instead."
  BRANCH_TIP=$(git rev-parse --verify --quiet "refs/remotes/origin/$DEPLOY_BRANCH" || true)
  if [ -z "$BRANCH_TIP" ] || [ "$DEPLOYED_SHA" != "$BRANCH_TIP" ]; then
    echo "DEPLOY VERIFICATION FAILED: HEAD is $DEPLOYED_SHA but origin/$DEPLOY_BRANCH is ${BRANCH_TIP:-<no such ref on this box>}."
    echo "The deploy reported success but the checkout is not on the tip it just fetched."
    exit 1
  fi
  echo "OK: $DEPLOY_DIR HEAD $DEPLOYED_SHA == origin/$DEPLOY_BRANCH"
else
  # Checked separately from the ancestry test so a stale box gets a message that
  # says so, rather than git's "Not a valid commit name".
  if ! git cat-file -e "${EXPECTED_SHA}^{commit}" 2>/dev/null; then
    echo "DEPLOY VERIFICATION FAILED: $DEPLOY_DIR has no object for this run's commit $EXPECTED_SHA."
    echo "The fetch never brought it down, so this checkout cannot be serving it."
    exit 1
  fi
  if ! git merge-base --is-ancestor "$EXPECTED_SHA" "$DEPLOYED_SHA"; then
    echo "DEPLOY VERIFICATION FAILED: $DEPLOY_DIR is serving $DEPLOYED_SHA,"
    echo "which does not contain this run's commit $EXPECTED_SHA."
    echo "The deploy reported success but the checkout did not advance."
    exit 1
  fi
  echo "OK: $DEPLOY_DIR HEAD $DEPLOYED_SHA contains $EXPECTED_SHA"
fi

# --- Did the running process restart onto the NEW build? --------------------
# The check above proves the CHECKOUT moved. It does not prove the server did.
# The deploy runs `npm run build` (which rewrites .next/BUILD_ID) and then
# `pm2 restart`; if that restart does not take, the OLD process keeps serving
# the OLD bundle while git HEAD looks perfect — and the `status.*online`
# assertion above still passes, because the process that is online is the stale
# one. That is the gap this closes.
#
# Every timestamp compared below is read from THIS box's clock, in EPOCH
# SECONDS, on purpose. The box runs Etc/UTC while git renders commit times in
# the committer's +08:00 (Manila), so comparing `stat` output against a rendered
# `git log --format=%cI` — or against %cI with the offset dropped — makes a
# two-minute-old build look eight hours stale. Epoch (`%ct`, `stat -c %Y`,
# pm2's pm_uptime) carries no offset, so there is nothing to convert and nothing
# to get wrong. The human-readable lines print UTC on BOTH sides, labelled, so
# they cannot be misread that way either.
echo "=== Verifying '$APP' is serving the build this deploy produced ==="

BUILD_ID_FILE="$DEPLOY_DIR/.next/BUILD_ID"
if [ ! -f "$BUILD_ID_FILE" ]; then
  echo "DEPLOY VERIFICATION FAILED: $BUILD_ID_FILE does not exist — the Next build produced no output."
  exit 1
fi

BUILT_AT=$(stat -c %Y "$BUILD_ID_FILE")
COMMIT_AT=$(git -C "$DEPLOY_DIR" log -1 --format=%ct HEAD)
echo "deploy started : $(date -u -d "@$DEPLOY_STARTED" +%Y-%m-%dT%H:%M:%SZ) UTC"
echo "HEAD committed : $(date -u -d "@$COMMIT_AT" +%Y-%m-%dT%H:%M:%SZ) UTC  (git renders this same instant as +08:00)"
echo "build written  : $(date -u -d "@$BUILT_AT" +%Y-%m-%dT%H:%M:%SZ) UTC  (.next/BUILD_ID = $(cat "$BUILD_ID_FILE"))"

# Gated on the deploy's own start time rather than on HEAD's commit time. Both
# are read from this one clock, so a contributor's machine running minutes fast
# cannot stamp a commit "after" a build that really did run and red a good
# deploy — and this is the stronger claim anyway: it says the build ran during
# THIS deploy, not merely that it postdates the commit.
if [ "$BUILT_AT" -lt "$DEPLOY_STARTED" ]; then
  echo "DEPLOY VERIFICATION FAILED: .next/BUILD_ID was last written before this deploy began."
  echo "The checkout advanced but the build did not re-run; the bundle on disk is the previous one."
  exit 1
fi

# pm2 reports pm_uptime as milliseconds since epoch: when the current process
# was spawned. `next start` reads .next/BUILD_ID at boot, so a process that
# started before the build was written is, by definition, serving the old one.
RESTARTED_MS=$(pm2 jlist 2>/dev/null | jq -r --arg app "$APP" '.[] | select(.name == $app) | .pm2_env.pm_uptime' 2>/dev/null || true)
if [ -z "${RESTARTED_MS:-}" ] || [ "$RESTARTED_MS" = "null" ]; then
  echo "DEPLOY VERIFICATION FAILED: pm2 reports no start time for '$APP'."
  exit 1
fi
RESTARTED_AT=$((RESTARTED_MS / 1000))
echo "pm2 restarted  : $(date -u -d "@$RESTARTED_AT" +%Y-%m-%dT%H:%M:%SZ) UTC  ('$APP')"

if [ "$RESTARTED_AT" -lt "$BUILT_AT" ]; then
  echo "DEPLOY VERIFICATION FAILED: '$APP' has been running since before the build it is supposed to serve was written."
  echo "The build succeeded but the process never restarted onto it — it is still serving the previous bundle."
  exit 1
fi

echo "OK: '$APP' started $((RESTARTED_AT - BUILT_AT))s after the build it serves"

echo "=== Portfolio demo deployed at $(date) ==="
