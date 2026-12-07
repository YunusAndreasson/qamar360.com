#!/usr/bin/env bash
# Keep dependencies current without accidentally migrating to another Expo SDK.
#
# Usage:
#   npm run deps:check          # report only (default)
#   npm run deps:update         # update within declared semver ranges
#   npm run deps:update:latest  # cross major versions, then re-pin Expo packages
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(dirname "$SCRIPT_DIR")"
APPLY=0
LATEST=0

for arg in "$@"; do
  case "$arg" in
    --apply) APPLY=1 ;;
    --latest) LATEST=1 ;;
    --) ;;
    -h|--help) sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "error: unknown argument '$arg' (try --help)" >&2; exit 1 ;;
  esac
done

cd "$APP_DIR"

echo "▸ [1/5] Checking Expo SDK compatibility…"
npx expo install --check --npm || true

echo
echo "▸ [2/5] Checking for outdated dependencies…"
npm outdated || true

if [ "$APPLY" -eq 0 ]; then
  echo
  echo "▸ Dry run complete — nothing was changed."
  echo "  Run npm run deps:update (or deps:update:latest to cross majors)."
  exit 0
fi

echo
if [ "$LATEST" -eq 1 ]; then
  echo "▸ [3/5] Updating direct dependencies to their latest releases…"
  # The Expo SDK itself is a deliberate migration; Expo-managed packages are
  # updated separately in the next step against the currently installed SDK.
  #
  # Held back on purpose — crossing these majors breaks the build, so they are
  # rejected here and revisited by hand:
  #   typescript     typescript@7.0 ships no compiler API (its main export is
  #                  lib/version.cjs), and typescript-eslint peers
  #                  `typescript <6.1.0`; its tsgo backend is experimental and
  #                  needs 7.1. With 7.0 installed, eslint dies in ts-api-utils
  #                  ("Cannot read properties of undefined (reading 'Intrinsic')").
  #                  `tsc --noEmit` itself passes on 7.0. scripts/check-deprecated-apis.mjs
  #                  and font-contract.test.ts use the API too
  #                  (@typescript/typescript6 has it, once lint can move).
  #   react          RN's renderer and react-test-renderer are compiled against
  #                  the exact React version the SDK pins.
  # eslint 10 runs through @eslint/compat (eslint.config.js); fontkit 3 is
  # ESM-only and compiled by babel-jest (jest.config.js).
  # jest and @types/jest are not held here: the SDK pins them (30 on SDK 58),
  # so step 4 puts them back on the SDK's line whatever this step picks.
  npx --yes npm-check-updates --upgrade \
    --reject expo,typescript,react
  npm install
else
  echo "▸ [3/5] Updating dependencies within package.json semver ranges…"
  npm update --save
fi

echo
echo "▸ [4/5] Re-pinning Expo-managed packages to SDK-compatible versions…"
# Any package listed under `expo.install.exclude` in package.json (none today) is
# deliberately ahead of the installed SDK's pin and is skipped here.
# `EXPO_DEBUG=1 npx expo install --check` prints exactly what was skipped.
npx expo install --fix --npm

echo
echo "▸ [5/5] Validating the installed dependency tree…"
npx expo-doctor || true

echo
echo "▸ Done. Review package.json and package-lock.json before committing."
