#!/usr/bin/env bash
# Decides how much of CI a pull request or push needs, from what it touched. Writes `code`, `full`,
# `lint_files` and `reason` to $GITHUB_OUTPUT (or stdout when run by hand).
#
#   code        lint, typecheck, unit tests (always every one), build, dependency audit run at all
#   full        the whole lint (otherwise: the changed files)
#   lint_files  changed apps/web files ESLint checks, relative to apps/web, space separated
#
# E2E never runs here: it runs nightly (.github/workflows/e2e-nightly.yml).
#
# Rules, in order:
#   push to main / unknown event                   → everything, full
#   the diff can't be computed (zero or missing base, base not in history, git error) → everything, full
#   only docs/Markdown changed                     → nothing
#   package.json, the lockfile, tsconfig, the test, lint or build config, or CI files changed
#                                                  → code, full
#   a file under apps/web was deleted or renamed   → code, full
#   anything else                                  → code, changed-files lint
#
# Inputs (environment): EVENT_NAME, and for pull_request BASE_SHA + HEAD_SHA.
set -u

out="${GITHUB_OUTPUT:-/dev/stdout}"
emit() { # code full reason [lint_files]
  {
    echo "code=$1"
    echo "full=$2"
    echo "lint_files=${4:-}"
    echo "reason=$3"
  } >> "$out"
  echo "code=$1 full=$2 — $3" >&2
  exit 0
}

zero='0000000000000000000000000000000000000000'
event="${EVENT_NAME:-}"
head="${HEAD_SHA:-}"

case "$event" in
  pull_request)
    base="${BASE_SHA:-}"
    if [ -z "$base" ] || [ "$base" = "$zero" ] || [ -z "$head" ]; then emit true true "pull request without a base: everything"; fi
    if ! git cat-file -e "$base^{commit}" 2>/dev/null || ! git cat-file -e "$head^{commit}" 2>/dev/null; then emit true true "base or head not in history: everything"; fi
    # What the PR changes relative to where it branched off, not what main gained since.
    if ! files="$(git diff --no-renames --name-only "$base...$head" 2>/dev/null)"; then emit true true "diff failed: everything"; fi
    ;;
  push) emit true true "push to main: everything" ;;
  *) emit true true "event '${event:-none}': everything" ;;
esac

if [ -z "$files" ]; then emit true true "no file changes: everything"; fi
if ! printf '%s\n' "$files" | grep -qvE '^(docs/|apps/[^/]+/docs/)|\.md$|^LICENSE$'; then
  emit false false "docs/Markdown only"
fi

# Anything that changes how every file is linted, type-checked, tested or built.
config='^(\.github/|package\.json$|package-lock\.json$|apps/[^/]+/package\.json$|tsconfig[^/]*\.json$|apps/[^/]+/tsconfig[^/]*\.json$|apps/[^/]+/(eslint|vitest|next|postcss|playwright)\.config\.[cm]?[jt]s$|apps/web/vercel\.json$)'
if printf '%s\n' "$files" | grep -qE "$config"; then emit true true "package, lockfile, tsconfig, test/lint/build config or CI files changed: everything"; fi

# Files under apps/web that still exist at the head (a deleted file has nothing to lint).
lint=""
while IFS= read -r f; do
  case "$f" in
    apps/web/*) ;;
    *) continue ;;
  esac
  # A deleted file breaks whatever imported it, and nothing imports it any more: run everything.
  # ls-tree reads trees only, which the checkout has (blob:none): no blob is fetched to answer.
  [ -n "$(git ls-tree --name-only "$head" -- "$f" 2>/dev/null)" ] || emit true true "a file under apps/web was deleted or renamed: everything"
  rel="${f#apps/web/}"
  case "$rel" in
    *.ts|*.tsx|*.js|*.jsx|*.mjs|*.cjs) lint="$lint $rel" ;;
  esac
done <<< "$files"

emit true false "code changed: changed-files lint" "${lint# }"
