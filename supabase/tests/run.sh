#!/bin/bash
set -euo pipefail
# Re-exec with an empty environment, including all PG* and shell startup vars.
if [[ ${1:-} != --clean-env ]]; then
  node_path="$(command -v node)"
  exec /usr/bin/env -i LC_ALL=C LANG=C NODE_BIN="$node_path" PATH=/usr/lib/postgresql/17/bin:/opt/homebrew/opt/postgresql@17/bin:/usr/local/opt/postgresql@17/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin \
    /bin/bash --noprofile --norc "$0" --clean-env
fi
for name in $(compgen -A variable PG || true); do unset "$name"; done
umask 077
here="$(cd "$(dirname "$0")" && pwd -P)"
for tool in initdb pg_ctl psql createdb; do
  command -v "$tool" >/dev/null || { echo "Thiếu PostgreSQL 17: $tool" >&2; exit 1; }
  "$tool" --version | grep -Eq ' 17\.' || { echo "Cần PostgreSQL 17: $tool" >&2; exit 1; }
done
[[ "$(id -u)" != 0 ]] || { echo "initdb không chạy bằng root." >&2; exit 1; }
tmp="$(mktemp -d /tmp/tracker-pg17.XXXXXXXX)"
data="$tmp/data"
socket="$tmp/socket"
port=55439
cleanup() {
  result=$?
  trap - EXIT INT TERM
  if [[ "$tmp" == /tmp/tracker-pg17.* && -d "$tmp" && ! -L "$tmp" ]]; then
    if [[ -f "$data/PG_VERSION" ]] && pg_ctl -D "$data" status >/dev/null 2>&1; then
      if ! pg_ctl -D "$data" -m fast -w stop >/dev/null; then
        echo "Không dừng được cluster tạm, giữ lại tại $tmp" >&2
        exit 1
      fi
    fi
    rm -rf -- "$tmp"
  else
    echo "Đường dẫn tạm không hợp lệ, bỏ qua dọn dẹp." >&2
    exit 1
  fi
  exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir "$socket"
initdb -D "$data" -U lab_owner --auth-local=trust --auth-host=reject --no-locale -E UTF8 >"$tmp/init.log" 2>&1 || { cat "$tmp/init.log" >&2; exit 1; }
pg_ctl -D "$data" -l "$tmp/server.log" -o "-c listen_addresses='' -c unix_socket_directories='$socket' -c port=$port" -w start >/dev/null || { cat "$tmp/server.log" >&2; exit 1; }
createdb -h "$socket" -p "$port" -U lab_owner --maintenance-db=postgres tracker_lab
psql_args=(-X -h "$socket" -p "$port" -U lab_owner -d tracker_lab -v ON_ERROR_STOP=1)
listen="$(psql "${psql_args[@]}" -Atc "SHOW listen_addresses")"
[[ -z "$listen" ]] || { echo "Cluster không ở chế độ chỉ Unix socket." >&2; exit 1; }
"$NODE_BIN" "$here/../../scripts/migration.mjs" --check
"$NODE_BIN" --experimental-strip-types "$here/documents.mjs" >"$tmp/documents.sql"
for file in "$here/bootstrap.sql" "$here"/../migrations/*.sql "$tmp/documents.sql" "$here/languages.sql" "$here/access.sql" "$here/progress.sql" "$here/work.sql" "$here/workflow.sql" "$here/hub.sql" "$here/billing.sql" "$here/planner.sql" "$here/connections.sql" "$here/task-history.sql" "$here/storage.sql" "$here/priority.sql" "$here/preferences.sql" "$here/decisions.sql" "$here/evidence.sql" "$here/reports.sql" "$here/translations.sql" "$here/included.sql" "$here/finder.sql"; do
  if ! psql "${psql_args[@]}" -q -f "$file" >>"$tmp/tests.log" 2>&1; then
    tail -n 16 "$tmp/tests.log" |cut -c1-440 >&2
    exit 1
  fi
  if [[ "$file" == */20261218000100_progress_tracker.sql ]]; then
    createdb -h "$socket" -p "$port" -U lab_owner --maintenance-db=postgres -T tracker_lab upgrade_lab
    if ! psql -X -h "$socket" -p "$port" -U lab_owner -d upgrade_lab -v ON_ERROR_STOP=1 -q \
      -c "set client_min_messages=warning" -f "$tmp/documents.sql" -c "reset client_min_messages" \
      -f "$here/upgrade.sql" >>"$tmp/tests.log" 2>&1; then
      tail -n 12 "$tmp/tests.log" |cut -c1-350 >&2
      exit 1
    fi
  fi
done
# Two sessions contend on the same revision. The first holds the row while
# the second has already checked membership. Use a pipe, never a shared server.
ids="$(psql "${psql_args[@]}" -At -F'|' -c "select id,revision from tracker_internal.projects where plan #>> '{project,name}'='Updated'")"
IFS='|' read -r project revision <<<"$ids"
[[ -n "$project" && "$revision" == '3' ]] || exit 1
mkfifo "$tmp/transaction"
psql "${psql_args[@]}" -Atq <"$tmp/transaction" >"$tmp/first.log" 2>&1 &
first=$!
exec 7>"$tmp/transaction"
echo "set role authenticated; select tests.as_actor(1); begin; select tests.mark('$project',3,'build-booking','done')->>'revision';" >&7
printf '%s\n' '\echo transaction_open' >&7
SECONDS=0
until grep -q 'transaction_open' "$tmp/first.log"; do
  if [[ $SECONDS -gt 8 ]] || ! kill -0 "$first" 2>/dev/null; then cat "$tmp/first.log"; exit 1; fi
done
psql "${psql_args[@]}" -Atq -c "set application_name='second_writer'; set role authenticated; select tests.as_actor(4); select tests.mark('$project',3,'build-booking','in_progress');" >"$tmp/second.log" 2>&1 &
second=$!
until [[ "$(psql "${psql_args[@]}" -Atc "select count(*) from pg_stat_activity where application_name='second_writer' and wait_event_type='Lock'")" -ge 1 ]]; do
  if [[ $SECONDS -gt 10 ]] || ! kill -0 "$second" 2>/dev/null; then cat "$tmp/second.log"; exit 1; fi
done
echo "commit;" >&7
exec 7>&-
wait "$first"
if wait "$second" || ! grep -q 'stale' "$tmp/second.log"; then cat "$tmp/second.log"; exit 1; fi
[[ "$(psql "${psql_args[@]}" -Atc "select revision||':'||(plan#>>'{tasks,2,status}') from tracker_internal.projects where id='$project'")" == '4:done' ]] || exit 1
echo "NOTICE:  PASS: two overlapping transactions serialize, reject a stale writer and keep the winner" >>"$tmp/tests.log"
count="$(grep -c 'NOTICE:  PASS:' "$tmp/tests.log" || true)"
[[ "$count" -gt 0 ]] || exit 1
grep 'NOTICE:  PASS:' "$tmp/tests.log"|sed -E 's/^.*NOTICE:  //'
echo "PASS: $count assertions. PostgreSQL 17, Unix socket only."
