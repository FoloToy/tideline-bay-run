#!/bin/sh
# sh tools/lab/regress.sh [race] [badminton] [magic] [fishing] [shared]     every group when none is named
# Needs CHROME_BIN, and Playwright where Node can find it (NODE_PATH). Each run writes to a new folder of logs.
cd "$(dirname "$0")/../.." || exit 9
logs=$(mktemp -d "${TMPDIR:-/tmp}/motion-regress-XXXXXX")
port=${PORT:-8940}
export ARCADE_URL="http://127.0.0.1:$port/" MAGIC_URL="http://127.0.0.1:$port/magic/"
failed=0

run() {
  file=$1; shift
  flag=; grep -q 'node:test' "$file" && flag=--test
  name=$(basename "$file"); name=${name%.*}; start=$(date +%s)
  perl -e 'alarm 420; exec @ARGV' node $flag "$file" "$@" > "$logs/$name.log" 2>&1
  code=$?; [ $code = 0 ] || failed=$((failed + 1))
  echo "$name exit $code $(($(date +%s) - start))s"
}
each() { for t in $1; do run "tests/$t.cjs" $2; done; }

echo "logs: $logs"
python3 build_offline.py > "$logs/build.log" 2>&1 || { echo "build_offline.py failed"; exit 1; }
python3 tools/serve-arcade.py --port "$port" > "$logs/server.log" 2>&1 &
server=$!
trap 'kill $server 2>/dev/null' EXIT
sleep 1

for group in ${*:-race badminton magic fishing shared}; do
  echo "== $group"
  case $group in
    race)
      each "race-physics local-multiplayer-physics handling-test tuning-test rival-visibility race-audio"
      each "race-browser race-party-browser race-split-browser starting-grid-browser garage-pad-browser seat-practice-browser driving-school-browser tutorial-browser pad-reconnect-browser pad-widgets-browser" playtest/Bay-Run.html ;;
    badminton)
      each court-window
      for t in court-tests/*.cjs; do run "$t" playtest/Tideline-Club.html; done ;;
    magic)
      each "magic-combat magic-audio magic-rate magic-wand wand-grip wand-motion magic-browser magic-dual-browser magic-onboarding-browser magic-online-browser"
      run site/dist/magic/test-gestures.mjs ;;
    fishing)
      each "fishing-assets fishing-feedback fishing-fight fishing-pad fishing-start reel-response rod-response fishing-phone" ;;
    shared)
      each "motion-input motion-zero calibration-voice motion-themes motion-lessons motion-seats-browser race-center-browser zone-browser motion-air-browser"
      each controller-ui playtest/Bay-Run.html ;;
    *) echo "no such group: $group"; exit 2 ;;
  esac
done
echo "failed: $failed"
[ $failed = 0 ]
