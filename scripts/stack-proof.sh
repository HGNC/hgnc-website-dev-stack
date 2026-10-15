#!/bin/bash
#
# stack-proof.sh — F0 running-stack proof (.ai/specs/f0-running-stack-proof.md)
#
# Brings the stack up idempotently (docker-compose up -d; never tears it down),
# waits for it to settle, then asserts the three charter F0 conditions:
#   1. mysql healthy and serving the pub_hgnc table
#   2. hgnc-webserver-dev running and serving :8079 with 2xx + rendered homepage
#   3. the host-side Perl prove suite green AND the in-container DB-leg prove
#      tier green (the container provides the DB env the sql_mode + GROUP BY
#      pins need — they SKIP on the host; F4 Task 6); the gate also FAILs if
#      those DB-leg pins SKIP in-container (prove exits 0 on skips; F4 Task 7)
#
# Exits 0 only when all three hold. This is the charter's pointer-bump gate
# ("run the prove gate + homepage smoke after every bump").
#
# Env knobs:
#   STACK_PROOF_TIMEOUT        seconds to wait for :8079 to answer (default 600;
#                              every webserver start re-runs npm install and
#                              gulp build-dev before Apache starts); canonical
#                              positive integer at most 3600 (inclusive) — an
#                              over-cap value exits 2 before any bring-up
#                              (spec HP Task 3)
#   STACK_PROOF_VERIFY_ONLY=1  skip the bring-up; assert current state only
#                              (RED mode / asserting an already-running stack)

set -euo pipefail

COMPOSE='docker-compose'
MYSQL_CONTAINER='mysql'
WEB_CONTAINER='hgnc-webserver-dev'
URL='http://localhost:8079/'
MARKER='Home | HUGO Gene Nomenclature Committee'
TIMEOUT="${STACK_PROOF_TIMEOUT:-600}"
# Must be a positive integer in canonical decimal form — rejects non-integers
# and non-positive values ("0", "00", …) before any bring-up. Canonical form
# (no leading zeros) also keeps the $(( )) arithmetic below octal-safe.
case "$TIMEOUT" in
    ''|*[!0-9]*|0*) printf 'ERROR: STACK_PROOF_TIMEOUT must be a positive integer (got: %s)\n' "$TIMEOUT" >&2; exit 2 ;;
    *) : ;;
esac
# Magnitude cap (spec HP Task 3, .ai/specs/hp-r5c-harness-polish.md): 3600 s
# is 6× the 600 s default that already covers a full cold start (npm install
# + gulp build-dev) — more than that is a dead stack, not a slow host — and
# an unbounded knob feeds $(( SECONDS + TIMEOUT )) below, where giant values
# reach 64-bit shell-arithmetic overflow territory (~9.2e18; values past
# intmax wrap inside (( )) — 9223372036854775808 compares as negative on this
# bash — which is why the digit-count test runs first: canonical form means
# 5+ digits already exceeds 3600 with no arithmetic at all, and a ≤4-digit
# value can never overflow; canonical no-leading-zero form also keeps the
# (( )) compare octal-safe). Inclusive cap: == 3600 accepted, > rejected,
# before any bring-up — same pre-activity family as the case-block above.
if [[ ${#TIMEOUT} -gt 4 ]] || (( TIMEOUT > 3600 )); then
    printf 'ERROR: STACK_PROOF_TIMEOUT must not exceed 3600 (got: %s)\n' "$TIMEOUT" >&2
    exit 2
fi
PROVE_DIR='server/hgnc/app'

# Run from the repo root regardless of the caller's cwd.
cd "$(dirname "$0")/.."

failures=''
fail() {
    failures="${failures}${1}
"
    printf 'FAIL: %s\n' "$1"
}

pass() {
    printf 'PASS: %s\n' "$1"
}

check_mysql() {
    local health table
    health="$(docker inspect -f '{{.State.Health.Status}}' "$MYSQL_CONTAINER" 2>/dev/null || true)"
    if [ "$health" != 'healthy' ]; then
        fail "mysql container health is '${health:-<not found>}' (expected healthy) — docker-compose ps"
        return 1
    fi
    pass 'mysql is healthy'
    # Credentials are expanded inside the mysql container only, never on the host.
    table="$(docker exec "$MYSQL_CONTAINER" sh -c 'mysql -u"$MYSQL_ROOT_USER" -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE" -NB -e "SHOW TABLES LIKE \"pub_hgnc\""' 2>/dev/null || true)"
    if [ "$table" != 'pub_hgnc' ]; then
        fail "pub_hgnc table not found via in-container query (got '${table:-<nothing>}') — docker logs $MYSQL_CONTAINER"
        return 1
    fi
    pass 'mysql serves the pub_hgnc table'
}

check_webserver() {
    local state body deadline
    state="$(docker inspect -f '{{.State.Status}}' "$WEB_CONTAINER" 2>/dev/null || true)"
    if [ "$state" != 'running' ]; then
        fail "$WEB_CONTAINER is '${state:-<not found>}' (expected running) — docker-compose ps; recent container logs (tail):"
        docker logs --tail 20 "$WEB_CONTAINER" 2>/dev/null || true
        return 1
    fi
    pass "$WEB_CONTAINER is running"
    deadline=$((SECONDS + TIMEOUT))
    while :; do
        if body="$(curl -fsS --max-time 10 "$URL" 2>/dev/null)"; then
            if grep -qF "$MARKER" <<<"$body"; then
                pass "$URL returns 2xx with the content marker"
                return 0
            fi
            fail "$URL answered (2xx, or an un-followed redirect) but the content marker '$MARKER' is missing (rendered-content regression?) — docker logs $WEB_CONTAINER (tail):"
            docker logs --tail 20 "$WEB_CONTAINER" 2>/dev/null || true
            return 1
        fi
        if [ "$SECONDS" -ge "$deadline" ]; then
            break
        fi
        state="$(docker inspect -f '{{.State.Status}}' "$WEB_CONTAINER" 2>/dev/null || true)"
        if [ "$state" != 'running' ]; then
            fail "$WEB_CONTAINER stopped being running while waiting for :8079 (state '${state:-<not found>}') — docker logs $WEB_CONTAINER (tail):"
            docker logs --tail 20 "$WEB_CONTAINER" 2>/dev/null || true
            return 1
        fi
        sleep 5
    done
    fail "no 2xx from $URL within ~${TIMEOUT}s — docker logs $WEB_CONTAINER (tail):"
    docker logs --tail 20 "$WEB_CONTAINER" 2>/dev/null || true
    return 1
}

check_prove() {
    if ( cd "$PROVE_DIR" && prove -l t/*.t ); then
        pass 'prove -l t/*.t is green'
    else
        fail 'prove -l t/*.t exited non-zero (output above)'
        return 1
    fi
}

check_prove_incontainer() {
    if docker exec "$WEB_CONTAINER" sh -c 'cd /var/www/hgnc/app && prove -l t/*.t'; then
        pass 'in-container prove -l t/*.t is green (DB-leg tier)'
    else
        fail "in-container prove -l t/*.t exited non-zero (output above) — DB-leg tier not green in $WEB_CONTAINER (sql_mode + GROUP BY pins run only in-container); docker logs $WEB_CONTAINER"
        return 1
    fi
}

# DB-leg skip guard (F4 Task 7): prove exits 0 even when every DB-leg test
# SKIPs, so the full-suite exec above alone cannot catch it. Run the two
# DB-leg files verbose and FAIL on any TAP skip directive in their output —
# in a real container run (DB env present) they must execute, not skip.
check_db_leg_pins_no_skip() {
    local out
    if ! out="$(docker exec "$WEB_CONTAINER" sh -c 'cd /var/www/hgnc/app && prove -lv t/sql_mode.t t/symbol_report_group_by.t' 2>&1)"; then
        printf '%s\n' "$out"
        fail "in-container prove -lv t/sql_mode.t t/symbol_report_group_by.t exited non-zero (output above) — DB-leg pins not green in $WEB_CONTAINER; docker logs $WEB_CONTAINER"
        return 1
    fi
    printf '%s\n' "$out"
    if grep -qi '# skip' <<<"$out"; then
        fail "DB-leg pins SKIPped in-container (a '# skip' marker is present in the prove -lv output above) — prove exits 0 on skips, so the full-suite exec cannot catch this; the DB env (DB_HOST, DB_PORT, DB_USER, DB_PASS, HGNC_DATA_SUFFIX) is not fully present in $WEB_CONTAINER; docker exec $WEB_CONTAINER env; docker logs $WEB_CONTAINER"
        return 1
    fi
    pass "DB-leg pins execute in-container (no '# skip' markers in prove -lv output)"
}

summarize_and_exit() {
    printf '== docker-compose ps -a ==\n'
    "$COMPOSE" ps -a || printf '== docker-compose ps -a unavailable (docker daemon down?) ==\n'
    printf '(note: db_data is a one-shot seeder — "Exited (0)" is its normal steady state, not a failure)\n'
    if [ -n "$failures" ]; then
        printf '== PROOF FAILED — one-line diagnoses: ==\n'
        printf '%s' "$failures" | sed 's/^/  - /'
        exit 1
    fi
    printf '== PROOF PASSED: mysql healthy + pub_hgnc; webserver 2xx + marker; prove green (host + in-container, DB-leg pins executed) ==\n'
    exit 0
}

main() {
    printf '== F0 running-stack proof ==\n'
    if [ "${STACK_PROOF_VERIFY_ONLY:-0}" = '1' ]; then
        printf '== verify-only: asserting current stack state (no bring-up) ==\n'
    else
        printf '== ensuring the stack is up: %s up -d (idempotent; no build, no force-recreate, no teardown) ==\n' "$COMPOSE"
        printf '== note: every webserver start re-runs npm install + gulp build-dev; :8079 may take up to %ss ==\n' "$TIMEOUT"
        if ! "$COMPOSE" up -d; then
            fail 'docker-compose up -d returned non-zero — see compose output above'
            summarize_and_exit
        fi
    fi
    # Condition contexts: set -e must not abort at the first failing check —
    # every assertion runs, then the summary reports all failures.
    check_mysql || true
    check_webserver || true
    check_prove || true
    check_prove_incontainer || true
    check_db_leg_pins_no_skip || true
    summarize_and_exit
}

main "$@"
