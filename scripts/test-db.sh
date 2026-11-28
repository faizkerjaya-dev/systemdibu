#!/usr/bin/env bash
# Menjalankan semua migrasi dan ujian pangkalan data pada PostgreSQL tempatan sementara.
# Keperluan: PostgreSQL 15+ (initdb, pg_ctl, psql) dalam PATH atau /usr/lib/postgresql/*/bin.
# Guna:  ./scripts/test-db.sh            (cipta kluster sementara, jalan, padam)
#        KEEP_DB=1 ./scripts/test-db.sh  (biarkan kluster berjalan untuk diperiksa)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
export PATH="$PGBIN:$PATH"
PORT="${PGPORT:-54329}"
DATA="$(mktemp -d /tmp/erp-pg-XXXXXX)"
RUN_AS=""
if [ "$(id -u)" = "0" ]; then
  RUN_AS="runuser -u postgres --"
  chown postgres "$DATA"
fi

cleanup() {
  if [ "${KEEP_DB:-0}" != "1" ]; then
    $RUN_AS pg_ctl -D "$DATA" -m immediate stop >/dev/null 2>&1 || true
    rm -rf "$DATA"
  else
    echo "Kluster dibiarkan berjalan: psql -h localhost -p $PORT -U postgres erp"
  fi
}
trap cleanup EXIT

$RUN_AS initdb -D "$DATA" -U postgres -A trust >/dev/null
$RUN_AS pg_ctl -D "$DATA" -o "-p $PORT -c listen_addresses=localhost -c unix_socket_directories=/tmp" -l "$DATA/log" start >/dev/null
for _ in $(seq 1 30); do pg_isready -h localhost -p "$PORT" >/dev/null 2>&1 && break; sleep 0.2; done

PSQL=(psql -h localhost -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q -X)
"${PSQL[@]}" -d postgres -c "create database erp" >/dev/null

echo "▶ Shim Supabase"
"${PSQL[@]}" -d erp -f "$ROOT/supabase/tests/00_supabase_shim.sql" >/dev/null
echo "▶ Migrasi"
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "   $(basename "$f")"
  "${PSQL[@]}" -d erp -f "$f" >/dev/null
done
echo "▶ Data ujian"
"${PSQL[@]}" -d erp -f "$ROOT/supabase/tests/01_fixtures.sql" >/dev/null

echo "▶ Ujian"
FAILED=0; PASS=0; FAIL=0
for f in "$ROOT"/supabase/tests/1*.sql; do
  echo "  # $(basename "$f")"
  if out=$("${PSQL[@]}" -A -t -d erp -f "$f" 2>&1); then :; else
    echo "not ok - $(basename "$f") berhenti dengan ralat:"; echo "$out" | grep -E 'ERROR' | head -5; FAILED=1
  fi
  echo "$out" | grep -E '^(ok|not ok)' | sed 's/^/  /' || true
  PASS=$((PASS + $(echo "$out" | grep -c '^ok' || true)))
  FAIL=$((FAIL + $(echo "$out" | grep -c '^not ok' || true)))
done
echo "  Jumlah: $PASS lulus, $FAIL gagal"
[ "$FAIL" = "0" ] || FAILED=1

if [ -f "$ROOT/supabase/tests/run_concurrency.sh" ]; then
  echo "▶ Ujian serentak"
  PORT="$PORT" bash "$ROOT/supabase/tests/run_concurrency.sh" || FAILED=1
fi

if [ "$FAILED" = "0" ]; then echo "✔ Semua ujian pangkalan data lulus"; else echo "✘ Ada ujian gagal"; exit 1; fi
