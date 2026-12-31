#!/usr/bin/env bash
#
# create-restructure-import-epic.sh
# Files the restructure-import epic and its sub-issues on the v2.4 milestone, links each child to
# the epic, and puts them all on the Requel 2.4 board with their initial Story Points. It creates
# the milestone and the board first when they don't exist yet.
#
# The issue bodies come from doc/work/backlog/restructure-import-epic.md, the canonical draft:
# blocks are separated by a line holding only "---", each starts with "# <issue title>", block 0
# is the epic and the rest are its children in order. A child's "Size N." line is its initial
# Story Points. Keeping the prose in the doc means this script stays small and the draft has one
# home.
#
# Idempotency: if an issue with the epic's title already exists, this refuses to run, so a re-run
# can't duplicate the epic. FORCE=1 overrides. The milestone, the board and the labels are only
# created when missing.
#
# Requirements:
#   - gh CLI v2.94.0+ (native --parent for sub-issues). Check: gh --version
#   - Authenticated: gh auth status. The board steps go through scripts/setup-project.sh and
#     scripts/set-points.sh, which use the classic project-scoped PAT (scripts/retro-lib.sh).
#
# Usage:
#   bash scripts/create-restructure-import-epic.sh               # file everything
#   DRY_RUN=1 bash scripts/create-restructure-import-epic.sh     # print the commands, create nothing
#   MILESTONE="v2.5" RELEASE="2.5" bash scripts/create-restructure-import-epic.sh
#   FORCE=1 bash scripts/create-restructure-import-epic.sh       # allow a second copy of the epic
#
set -euo pipefail
REPO="rreganjr/Requel"
MILESTONE="${MILESTONE:-v2.4}"
RELEASE="${RELEASE:-2.4}"
DRY_RUN="${DRY_RUN:-0}"
FORCE="${FORCE:-0}"
LABEL="ai-assistants"
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SPEC="$REPO_DIR/doc/work/backlog/restructure-import-epic.md"

[[ -r "$SPEC" ]] || { echo "ERROR: draft not found: $SPEC" >&2; exit 1; }

# --- slice the draft into per-issue files (tmp/ is gitignored) ------------------------------
BODY_DIR="$REPO_DIR/tmp/restructure-import-epic"
rm -rf "$BODY_DIR"
mkdir -p "$BODY_DIR"
awk -v d="$BODY_DIR" 'BEGIN{n=0} /^---$/{n++; next} {print > (d "/part-" n ".md")}' "$SPEC"

# The title is the block's first "# " line; the body is everything after it, with the draft's
# leading HTML comment (block 0 only) dropped.
title_of() { grep -m1 '^# ' "$1" | sed 's/^# //'; }
body_of() {
  awk 'BEGIN{c=0; t=0}
       /^<!--/ {c=1} c==1 { if ($0 ~ /-->/) c=0; next }
       t==0 && /^# / {t=1; next}
       t==1 {print}' "$1" | sed '/./,$!d'
}
size_of() { grep -oE '^Size [0-9]+\.' "$1" | head -1 | grep -oE '[0-9]+'; }

# Walk the blocks by number: `ls -v` sorts numerically on GNU but not on macOS.
count=$(ls "$BODY_DIR"/part-*.md | wc -l | tr -d ' ')
parts=""
for ((i = 0; i < count; i++)); do parts+="$BODY_DIR/part-$i.md"$'\n'; done
[[ "$count" -ge 2 ]] || { echo "ERROR: expected an epic and children, found $count block(s)" >&2; exit 1; }

EPIC_FILE="$BODY_DIR/part-0.md"
EPIC_TITLE="$(title_of "$EPIC_FILE")"
[[ -n "$EPIC_TITLE" ]] || { echo "ERROR: block 0 has no '# ' title" >&2; exit 1; }

# --- guard against a duplicate epic ---------------------------------------------------------
if [[ "$FORCE" != "1" ]]; then
  existing="$(gh issue list --repo "$REPO" --state all --search "in:title \"$EPIC_TITLE\"" \
    --json number,title --jq ".[] | select(.title == \"$EPIC_TITLE\") | .number" 2>/dev/null | head -1 || true)"
  if [[ -n "${existing:-}" ]]; then
    echo "The epic already exists as #$existing; refusing to create a duplicate."
    echo "Re-run with FORCE=1 to override, or DRY_RUN=1 to preview."
    exit 0
  fi
fi

# --- labels (idempotent) --------------------------------------------------------------------
if [[ "$DRY_RUN" == "1" ]]; then
  echo "gh label create Epic / $LABEL (if missing)"
else
  gh label create "Epic" --repo "$REPO" --color 6f42c1 --description "Epic: parent tracking issue" 2>/dev/null || true
  gh label create "$LABEL" --repo "$REPO" --color 1d76db --description "AI assistant analysis, prompts and providers" 2>/dev/null || true
fi

# --- the milestone and the board, before any issue, so a failure here files nothing ---------
have_milestone="$(gh api "repos/$REPO/milestones?state=all&per_page=100" \
  --jq ".[] | select(.title == \"$MILESTONE\") | .number" 2>/dev/null | head -1 || true)"
if [[ -n "${have_milestone:-}" ]]; then
  echo "Milestone '$MILESTONE' exists."
elif [[ "$DRY_RUN" == "1" ]]; then
  echo "gh api repos/$REPO/milestones -f title=$MILESTONE   # create the milestone"
else
  gh api "repos/$REPO/milestones" -f title="$MILESTONE" >/dev/null
  echo "Created milestone '$MILESTONE'."
fi
# setup-project.sh reuses the board when it is there.
if [[ "$DRY_RUN" == "1" ]]; then
  echo "./scripts/setup-project.sh $RELEASE   # create or reuse the board 'Requel $RELEASE'"
else
  "$REPO_DIR/scripts/setup-project.sh" "$RELEASE"
fi

# --- epic -----------------------------------------------------------------------------------
body_of "$EPIC_FILE" > "$BODY_DIR/body-0.md"
if [[ "$DRY_RUN" == "1" ]]; then
  printf 'gh issue create --repo %s --title %q --body-file %s --label Epic --label enhancement --label %s --milestone %q\n' \
    "$REPO" "$EPIC_TITLE" "$BODY_DIR/body-0.md" "$LABEL" "$MILESTONE"
  EPIC="NNN"
else
  EPIC=$(gh issue create --repo "$REPO" --title "$EPIC_TITLE" --body-file "$BODY_DIR/body-0.md" \
    --label Epic --label enhancement --label "$LABEL" --milestone "$MILESTONE" | grep -oE '[0-9]+$')
fi
echo "Epic = #$EPIC  $EPIC_TITLE"

# --- children, in order, as sub-issues ------------------------------------------------------
declare -a CHILDREN=() SIZES=()
total=0
for part in $parts; do
  [[ "$part" == "$EPIC_FILE" ]] && continue
  n="$(basename "$part" .md | sed 's/part-//')"
  title="$(title_of "$part")"
  size="$(size_of "$part")"
  [[ -n "$title" && -n "$size" ]] || { echo "ERROR: $part needs a '# ' title and a 'Size N.' line" >&2; exit 1; }
  body_of "$part" > "$BODY_DIR/body-$n.md"
  total=$((total + size))
  if [[ "$DRY_RUN" == "1" ]]; then
    printf 'gh issue create --repo %s --title %q --body-file %s --label enhancement --label %s --milestone %q --parent %s   # %s pts\n' \
      "$REPO" "$title" "$BODY_DIR/body-$n.md" "$LABEL" "$MILESTONE" "$EPIC" "$size"
    num="C$n"
  else
    num=$(gh issue create --repo "$REPO" --title "$title" --body-file "$BODY_DIR/body-$n.md" \
      --label enhancement --label "$LABEL" --milestone "$MILESTONE" --parent "$EPIC" | grep -oE '[0-9]+$')
    echo "  child #$num  ($size)  $title"
  fi
  CHILDREN+=("$num")
  SIZES+=("$size")
done

# --- the board: set-points.sh adds each issue to the Requel <release> board ---------------
# Epics carry no points of their own (set-points.sh strips a retro from an Epic); 0 puts it on
# the board.
if [[ "$DRY_RUN" == "1" ]]; then
  echo "REQUEL_RELEASE=$RELEASE ./scripts/set-points.sh $EPIC 0"
else
  REQUEL_RELEASE="$RELEASE" "$REPO_DIR/scripts/set-points.sh" "$EPIC" 0
fi
for i in "${!CHILDREN[@]}"; do
  if [[ "$DRY_RUN" == "1" ]]; then
    echo "REQUEL_RELEASE=$RELEASE ./scripts/set-points.sh ${CHILDREN[$i]} ${SIZES[$i]}"
  else
    REQUEL_RELEASE="$RELEASE" "$REPO_DIR/scripts/set-points.sh" "${CHILDREN[$i]}" "${SIZES[$i]}"
  fi
done

echo "Done. Epic #$EPIC and ${#CHILDREN[@]} children ($total points) on milestone '$MILESTONE'."
