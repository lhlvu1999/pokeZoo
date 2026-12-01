#!/usr/bin/env bash
# Is this tree safe to upload? (docs/park-deploy-runbook.md). It builds nothing that is committed and talks to no server.
#   bash tools/deploy_checklist.sh          checks the repository as it is
#   REBUILD=1 bash tools/deploy_checklist.sh  also rebuilds in a copy and says whether the committed release files are the ones the sources produce
#   TESTS=1 bash tools/deploy_checklist.sh    also runs the whole test suite first
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "${TESTS:-0}" = "1" ]; then
  echo "== tests"
  node --test tests/*.test.cjs 2>&1 | grep -E "^# (tests|pass|fail)"
fi

echo "== artifact set"
node tools/deploy_check.js
