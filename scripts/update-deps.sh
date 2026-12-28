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
npx @expo/agent-cli install --check --npm || true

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
echo "▸ [3/5] Updating dependencies within package.json semver ranges…"
npm update --save
if [ "$LATEST" -eq 1 ]; then
  echo "▸ Checking for newer releases outside Expo's version pins…"
  # Never install a mismatched native tree even temporarily. Read the pins
  # after the SDK patch update, then let Expo reconcile them in step 4.
  managed=$(node -p "Object.keys(require('./node_modules/expo/bundledNativeModules.json')).join(',')")
  # Additional holds outside bundledNativeModules.json:
  #   typescript     typescript@7.0 ships no compiler API (its main export is
  #                  lib/version.cjs), and typescript-eslint peers
  #                  `typescript <6.1.0`; its tsgo backend is experimental and
  #                  needs 7.1. With 7.0 installed, eslint dies in ts-api-utils
  #                  ("Cannot read properties of undefined (reading 'Intrinsic')").
  #                  `tsc --noEmit` itself passes on 7.0. scripts/check-deprecated-apis.mjs
  #                  and font-contract.test.ts use the API too
  #                  (@typescript/typescript6 has it, once lint can move).
  # package.json also overrides css-select, css-what and domutils: react-native-svg
  # still asks for css-select 5, which needs a vulnerable domutils. Drop the three
  # when react-native-svg asks for css-select 7.
  # Keep React types and the Jest toolchain on the lines used by the SDK.
  npx --yes npm-check-updates --upgrade \
    --reject "$managed,expo,typescript,@types/react,jest,@types/jest,@jest/globals"
  npx @expo/agent-cli install --npm
fi

echo
echo "▸ [4/5] Re-pinning Expo-managed packages to SDK-compatible versions…"
npx @expo/agent-cli install --fix --npm
npx @expo/agent-cli skills:sync

echo
echo "▸ [5/5] Validating the installed dependency tree…"
npx @expo/agent-cli doctor

echo
echo "▸ Done. Review package.json and package-lock.json before committing."
