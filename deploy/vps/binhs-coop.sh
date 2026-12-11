#!/usr/bin/env bash
# frontend/binhs-coop: this site's deploy, run on the VPS as root by the deploy gate's
# dispatcher (/usr/local/sbin/lendyph-deploy), always from the tip of the branch the
# site tracks, never from the commit that asked for it. Moved verbatim from
# .github/workflows/deploy-binhs-coop.yml (2026-11-30, separate deploy identities): the workflow now
# only asks the gate to run it, and this file is still the reviewed copy.
# The dispatcher sets TARGET (staging or production), EXPECTED_SHA and EXPECTED_REF (the workflow run's
# commit and ref), HOME=/root and a fixed PATH, as the SSH session did before.
set -euo pipefail

# Stamped before anything else — before the flock in particular, so a long
# queue wait behind another frontend build cannot make a real build look
# stale. The build-freshness assertion at the end compares against this to
# tell "the build ran during THIS deploy" from "this is last deploy's
# output, still sitting on disk".
DEPLOY_STARTED=$(date +%s)

if [ "${TARGET:?}" = "production" ]; then
  APP=binhs-coop-frontend
  DEPLOY_BRANCH=main
  # Production (Arvin, 2026-11-29, "make all things that can be switched on in production,
  # switch it on"): every module that's ready is on. NEXT_PUBLIC_* is inlined at build time,
  # and `next build` keeps an exported value over .env. Left off on purpose: CIC (the
  # lender's provider code and CIC's answers), the Member Portal (the owner's terms text)
  # and loan origination (applicants' codes need real SMS). The box's .env already holds
  # NEXT_PUBLIC_ENABLE_CASH_PLEDGE_REFERENCE=true (promotion 1), so only TD's is added here.
  export NEXT_PUBLIC_ENABLE_LINDA=true
  export NEXT_PUBLIC_ENABLE_SAVINGS=true
  export NEXT_PUBLIC_ENABLE_CDA=true
  export NEXT_PUBLIC_ENABLE_CREDIT_SCORING=true
  export NEXT_PUBLIC_ENABLE_FEE_FORMULAS=true
  export NEXT_PUBLIC_ENABLE_PENALTY_CONFIGS=true
  export NEXT_PUBLIC_ENABLE_EXECUTIVE_DASHBOARD=true
  export NEXT_PUBLIC_ENABLE_AMLA=true
  export NEXT_PUBLIC_ENABLE_MULTI_BRANCH=true
  export NEXT_PUBLIC_ENABLE_RECEIPT_SHARE_LINKS=true
  # Production (Arvin, 2026-12-10, "do what is recommended"): the Existing Loans Registration wizard
  # (Kevin's 14zfbg0fjzv; approved for all five sites at the PHP 20.00 registration price).
  export NEXT_PUBLIC_ENABLE_EXISTING_LOANS=true
  # Production (Arvin, 2026-12-11, "switch what is needed"): Settings → Vendora Billing Link (CRM sales wave S4).
  export NEXT_PUBLIC_ENABLE_VENDOR_USAGE=true
  export NEXT_PUBLIC_ENABLE_TD_CASH_REFERENCE=true
  # The proxy secret, delivered by the step before this one (production). Exported so
  # deploy.sh's children inherit it: never echoed, never on a command line ($(cat) gets
  # only the path). With it the API sees each visitor's own address (receipt share links).
  PROXY_SECRET_FILE="$HOME/.lendyph-proxy-secret/binhs-coop-frontend-production"
  if [ -s "$PROXY_SECRET_FILE" ]; then
    LENDYPH_PROXY_SECRET="$(cat "$PROXY_SECRET_FILE")"
    export LENDYPH_PROXY_SECRET
    echo "proxy secret: loaded"
  else
    echo "NOTE: no proxy secret on the box; X-Forwarded-For stays untrusted."
  fi
else
  APP=binhs-coop-frontend-staging
  # Staging only: Credit Scoring is on for testing (Arvin, 2026-11-09). NEXT_PUBLIC_*
  # is inlined at build time, and `next build` keeps an exported value over .env.
  export NEXT_PUBLIC_ENABLE_CREDIT_SCORING=true
  # Staging only: Savings & Deposits is on for testing (Arvin, 2026-11-10, Phase 3 plan).
  export NEXT_PUBLIC_ENABLE_SAVINGS=true
  # Staging only: CDA Compliance is on for testing (Arvin, 2026-11-10, Phase 3 plan).
  export NEXT_PUBLIC_ENABLE_CDA=true
  # Staging only: the Member Portal is on for testing (Arvin, 2026-11-10, Phase 3 plan).
  export NEXT_PUBLIC_ENABLE_MEMBER_PORTAL=true
  # Staging only: formula fees written as an expression (Arvin, 2026-11-12, Phase 4 plan).
  export NEXT_PUBLIC_ENABLE_FEE_FORMULAS=true
  # Staging only: Settings → Penalties (Arvin, 2026-11-12, Phase 4 plan).
  export NEXT_PUBLIC_ENABLE_PENALTY_CONFIGS=true
  # Staging only: Linda, the AI assistant (Arvin, 2026-11-16). Its AI model stays off on
  # the backend until the owner signs off on privacy, so it answers with its matcher.
  export NEXT_PUBLIC_ENABLE_LINDA=true
  # Staging only: the executive dashboard (Arvin, 2026-11-19, Phase 6 plan "Yes GO!").
  export NEXT_PUBLIC_ENABLE_EXECUTIVE_DASHBOARD=true
  # Staging only: AMLA and multi-branch (Arvin, 2026-11-19, Phase 6 plan "Yes GO!").
  export NEXT_PUBLIC_ENABLE_AMLA=true
  export NEXT_PUBLIC_ENABLE_MULTI_BRANCH=true
  # Staging only: loan origination (Arvin, 2026-11-24, finish run round 2, decision 10).
  export NEXT_PUBLIC_ENABLE_LOAN_ORIGINATION=true
  # Staging only: CIC reporting (Arvin, 2026-11-28, CIC build plan decision 12).
  export NEXT_PUBLIC_ENABLE_CIC=true
  # Staging only: receipt share links (Arvin, 2026-11-24, finish run round 2, decision 6).
  export NEXT_PUBLIC_ENABLE_RECEIPT_SHARE_LINKS=true
  # Staging only: the Existing Loans Registration wizard (Kevin's 14zfbg0fjzv; Arvin, 2026-12-09).
  export NEXT_PUBLIC_ENABLE_EXISTING_LOANS=true
  # Staging only: Settings → Vendora Billing Link (CRM sales wave S4; Arvin, 2026-12-10, "Proceed").
  export NEXT_PUBLIC_ENABLE_VENDOR_USAGE=true
  # Staging only: cash reference numbers, CSH on share capital and TD on time
  # deposits (Arvin, 2026-11-24, finish run round 2, decision 5).
  export NEXT_PUBLIC_ENABLE_CASH_PLEDGE_REFERENCE=true
  export NEXT_PUBLIC_ENABLE_TD_CASH_REFERENCE=true
  DEPLOY_BRANCH=development
  # The proxy secret, delivered by the step before this one (staging only).
  # Exported so deploy.sh's children inherit it: never echoed, never on a
  # command line ($(cat) gets only the path).
  PROXY_SECRET_FILE="$HOME/.lendyph-proxy-secret/binhs-coop-frontend-staging"
  if [ -s "$PROXY_SECRET_FILE" ]; then
    LENDYPH_PROXY_SECRET="$(cat "$PROXY_SECRET_FILE")"
    export LENDYPH_PROXY_SECRET
    echo "proxy secret: loaded"
  else
    echo "NOTE: no proxy secret on the box; X-Forwarded-For stays untrusted."
  fi
fi
DEPLOY_DIR="/var/www/$APP"

# Hard gate. This was a warning-only tripwire on the stated grounds
# that "deploy.sh recreates a missing pm2 entry" — but that is only
# true of the lendyph-com-* scripts. binhs-coop's deploy.sh has no
# `|| pm2 start` fallback, so a missing entry cannot be recovered
# and warning-and-continuing just burns a full build before failing
# at `pm2 restart` with a confusing error. Fail here instead, on the
# client's path, before anything is spent.
echo "=== Checking pm2 app '$APP' exists ==="
pm2 describe "$APP" > /dev/null

flock -w 2400 /var/lock/lendyph-frontend-build.lock bash "/var/www/$APP/deploy.sh"

# A half-restarted Next server serves 500s perfectly happily.
# Without this a deploy that leaves the client's site broken reports
# green — which is exactly what this workflow did until recently.
# deploy.sh now checks this too; kept here because that script is
# unversioned and this is the copy that goes through review.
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
# `git fetch origin <branch>` + `git reset --hard origin/<branch>`, so it ships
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
  # guaranteed false failure. Not hypothetically: workflow_dispatch defaults to
  # the repository's default branch, which is `main` in both repos, and `main`
  # is PERMANENTLY ahead of `development` here — every promotion merges
  # development -> main through a GitHub merge commit that is never merged back,
  # so origin/main's tip is by construction never an ancestor of development.
  # Measured 2026-09-16: 6 such commits in the backend, 10 in the frontend, with
  # 0 flowing the other way. A hand-dispatched staging deploy — which is how
  # binhs-coop is actually released — would therefore fail EVERY time on a
  # deploy that did exactly the right thing. `git fetch origin <branch>` also
  # fetches only that one ref, so the other branch's object may not exist on the
  # box at all (/var/www/binhs-coop-backend and /var/www/lendyph-backend have no
  # refs/remotes/origin/development), which would fail with a confusing
  # "Not a valid commit name" instead.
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

echo "=== binhs-coop ${TARGET:?} deployed at $(date) ==="
