#!/usr/bin/env bash
# Ujian serentak: 40 sambungan meminta nombor dokumen pada masa yang sama.
# Lulus jika semua 40 nombor unik dan berturutan (tiada pendua, tiada jurang).
set -euo pipefail
PORT="${PORT:-54329}"
N=40
OUT="$(mktemp)"
for i in $(seq 1 $N); do
  psql -h localhost -p "$PORT" -U postgres -d erp -X -A -t -q -c \
    "begin; set local role authenticated; select tst.login('gm'); select public.next_document_number('SALES_ORDER'); commit;" \
    2>/dev/null | grep '^SO-' >> "$OUT" &
done
wait
TOTAL=$(wc -l < "$OUT")
UNIQUE=$(sort -u "$OUT" | wc -l)
FIRST=$(sort "$OUT" | head -1 | sed 's/.*-0*//')
LAST=$(sort "$OUT" | tail -1 | sed 's/.*-0*//')
rm -f "$OUT"
if [ "$TOTAL" = "$N" ] && [ "$UNIQUE" = "$N" ] && [ $((LAST - FIRST + 1)) = "$N" ]; then
  echo "ok - $N permintaan serentak menerima $N nombor order unik tanpa jurang"
else
  echo "not ok - penomboran serentak: jumlah=$TOTAL unik=$UNIQUE julat=$FIRST..$LAST"
  exit 1
fi
