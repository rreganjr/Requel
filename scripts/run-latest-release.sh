#!/usr/bin/env bash
#
# run-latest-release.sh — run the latest published Requel release on this machine, with your own
# claude CLI as the AI, and the Angular dev server beside it. DEVELOPMENT ONLY: it uses the dev
# profile, which opens unauthenticated reset endpoints and resets the login to admin / admin on
# the database it points at.
#
#   http://localhost:4200/   ng serve, from requel-angular/ in this checkout
#   http://localhost:8080/   the release, with the front end it shipped with
#
# The version is the release GitHub marks "Latest" at https://github.com/rreganjr/Requel/releases.
# Release candidates are pre-releases, so they are never picked. The jar (about 700 MB) is
# downloaded once per version to tmp/, which is git-ignored.
#
# Needs: Java 17+, Node, curl, lsof, MySQL, `npm ci` done in requel-angular/, and a logged-in
# claude CLI.
#
# Usage:
#   ./scripts/run-latest-release.sh        # Ctrl-C stops both
#
# Environment variables (optional), to use another database:
#   SPRING_DATASOURCE_URL        (default: the requel database on 127.0.0.1:3306)
#   SPRING_DATASOURCE_USERNAME   (default: root)
#   SPRING_DATASOURCE_PASSWORD   (default: password)
#
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RELEASES="https://github.com/rreganjr/Requel/releases"
NG="$REPO_ROOT/requel-angular/node_modules/.bin/ng"
JAVA="${JAVA_HOME:+$JAVA_HOME/bin/}java"

die() { echo "ERROR: $*" >&2; exit 1; }

# --- Check everything before downloading or starting anything ------------------------------------
# Look at the output, not the exit code: lsof also fails when only one of the two ports is in use.
IN_USE="$(lsof -nP -iTCP:8080 -iTCP:4200 -sTCP:LISTEN || true)"
if [ -n "$IN_USE" ]; then
  echo "$IN_USE" >&2
  die "port 8080 or 4200 is in use (above). Nothing was started."
fi

# The app needs the absolute path of the binary. A shell alias for claude is not visible here.
CLAUDE_BIN=""
for c in "$(type -P claude || true)" "$HOME/.local/bin/claude" "$HOME/.claude/local/claude"; do
  if [ -n "$c" ] && [ -x "$c" ]; then CLAUDE_BIN="$c"; break; fi
done
[ -n "$CLAUDE_BIN" ] || die "no claude CLI found. Nothing was started."
[ -x "$NG" ] || die "the Angular packages are missing. Run: (cd '$REPO_ROOT/requel-angular' && npm ci)"

# releases/latest redirects to releases/tag/v<version>.
LATEST_URL="$(curl -fsSLI -o /dev/null -w '%{url_effective}' "$RELEASES/latest")" \
  || die "could not reach $RELEASES/latest"
TAG="${LATEST_URL##*/}"
[[ "$TAG" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "no release version in $LATEST_URL"
VERSION="${TAG#v}"
echo "==> Latest published release: $VERSION"

# --- Get the jar ---------------------------------------------------------------------------------
JAR="$REPO_ROOT/tmp/requel-app-$VERSION.jar"
if [ ! -f "$JAR" ]; then
  echo "==> Downloading requel-app-$VERSION.jar to tmp/"
  mkdir -p "$REPO_ROOT/tmp"
  curl -fL --retry 3 -o "$JAR.part" "$RELEASES/download/$TAG/requel-app-$VERSION.jar" \
    || die "the download failed"
  mv "$JAR.part" "$JAR"
fi

# ng serve runs this checkout's front end, which may be newer or older than the release.
FRONT_END="same code as $TAG"
if git -C "$REPO_ROOT" rev-parse -q --verify "$TAG^{commit}" >/dev/null 2>&1; then
  git -C "$REPO_ROOT" --no-optional-locks diff --quiet "$TAG" -- requel-angular/src \
    || FRONT_END="WARNING: not the same code as $TAG. For the release's own front end use port 8080"
else
  FRONT_END="not compared with $TAG: this clone doesn't have the tag (git fetch origin --tags)"
fi

# --- Start both, and stop both when either one ends or on Ctrl-C ---------------------------------
JAVA_PID=""
NG_PID=""
cleanup() {
  trap - EXIT INT TERM
  [ -z "$NG_PID" ] || kill "$NG_PID" 2>/dev/null || true
  [ -z "$JAVA_PID" ] || kill "$JAVA_PID" 2>/dev/null || true
  wait 2>/dev/null || true
}
trap cleanup EXIT
trap 'echo; echo "==> Stopping"; exit 130' INT
trap 'exit 143' TERM

export SPRING_DATASOURCE_URL="${SPRING_DATASOURCE_URL:-jdbc:mysql://127.0.0.1:3306/requel?createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC}"
export SPRING_DATASOURCE_USERNAME="${SPRING_DATASOURCE_USERNAME:-root}"
export SPRING_DATASOURCE_PASSWORD="${SPRING_DATASOURCE_PASSWORD:-password}"

echo "==> Starting Requel $VERSION with AI through $CLAUDE_BIN"
# 600s: importing a long document takes more than the profile's 180s.
"$JAVA" -jar "$JAR" \
  --spring.profiles.active=dev,ai-cli --server.port=8080 \
  --requel.ai.cli.command="$CLAUDE_BIN" --requel.ai.cli.timeout=600s &
JAVA_PID=$!

until curl -s -o /dev/null http://localhost:8080/; do
  kill -0 "$JAVA_PID" 2>/dev/null || die "Requel stopped while starting. The reason is in the log above."
  sleep 2
done

echo "==> Requel $VERSION is up. Starting the Angular dev server"
cd "$REPO_ROOT/requel-angular"
"$NG" serve &
NG_PID=$!

until curl -s -o /dev/null http://localhost:4200/; do
  kill -0 "$NG_PID" 2>/dev/null || die "ng serve stopped while starting. The reason is in the log above."
  sleep 1
done

echo
echo "==> Ready. Ctrl-C stops both."
echo "    http://localhost:4200/  ng serve ($FRONT_END)"
echo "    http://localhost:8080/  release $VERSION"
echo

while kill -0 "$JAVA_PID" 2>/dev/null && kill -0 "$NG_PID" 2>/dev/null; do sleep 1; done
die "one of the two stopped. The reason is in the log above."
