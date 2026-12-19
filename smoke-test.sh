#!/usr/bin/env bash
# ใช้หลัง deploy: ./smoke-test.sh https://tripbuddy-jjm17.vercel.app
BASE="${1:-https://tripbuddy-jjm17.vercel.app}"
fail=0
for p in / /app.js /tb-core.js /tb-account.js /tb-trip.js /tb-stays.js /icons.js /styles.css /manifest.webmanifest /sw.js /icon-192.png /icon-512.png; do
  code=$(curl -s -o /dev/null -w '%{http_code}' "$BASE$p")
  echo "$p -> $code"; [ "$code" = "200" ] || fail=1
done
curl -s "$BASE/tb-core.js" | grep -q signInLocal || { echo "tb-core.js ไม่ใช่เวอร์ชันล่าสุด"; fail=1; }
curl -s "$BASE/tb-core.js" | grep -q sendOtp && { echo "พบโค้ด OTP เก่า"; fail=1; }
curl -s "$BASE/tb-core.js" | grep -q split-mode || { echo "tb-core.js ไม่มีฟีเจอร์หารไม่เท่ากัน"; fail=1; }
[ $fail = 0 ] && echo "SMOKE TEST PASSED" || { echo "SMOKE TEST FAILED"; exit 1; }
