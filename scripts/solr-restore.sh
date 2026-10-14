#!/bin/bash
#
# solr-restore.sh — D.3 one-command solr core restore (.ai/specs/dev-stack-durability.md)
#
# Restores the flattened index backup into the solr-dev named volume
# (hgnc-website-dev-stack_solr-data) as a loadable core, then proves it live:
# core layout asserts + browse 200 + select numFound>0 on :8983 and the app
# search (q=TP53) 200 on :8079.
#
# Modes:
#   ./scripts/solr-restore.sh             restore (preflight -> stop solr-dev ->
#                                         offline copy -> start -> wait -> verify)
#   ./scripts/solr-restore.sh --verify    probes only; exit 0 only when every
#                                         probe passes
#   ./scripts/solr-restore.sh --force     restore even when the core dir already
#                                         exists in the volume (refused
#                                         otherwise); the existing core is
#                                         REPLACED, never overlaid (staged
#                                         rebuild swapped in last — stale files
#                                         cannot survive)
#
# Env overrides:
#   SOLR_BACKUP_DIR      backup directory (default ${HOME}/backups/hgnc_2026_09_08)
#   SOLR_CORE            core name (default hgnc_2026_09_08); must match
#                        [A-Za-z0-9_-] — anything else exits 2 before any
#                        docker action (the name reaches a docker exec path
#                        and the in-volume restore path)
#   SOLR_VOLUME          named volume (default hgnc-website-dev-stack_solr-data)
#   SOLR_CONTAINER       solr container (default hgnc-website-dev-stack-solr-dev-1)
#   SOLR_HELPER_IMAGE    helper image for the offline copy (default debian:latest)
#   SOLR_WAIT_TIMEOUT    seconds to wait for :8983 after start (default 120)
#
# Restore layout (flattened backup -> live core byte-shape):
#   core.properties      written by this script (name=$SOLR_CORE, dataDir=data)
#   conf/                copied from the baked sibling core /var/solr/data/hgnc/conf
#                        (image data), then managed-schema + solrconfig.xml are
#                        overwritten from the backup (replication.properties goes
#                        to conf/ too; Solr rewrites/ignores it absent an active
#                        replication handler)
#   data/index/          from backup index/ EXCLUDING the stale write.lock (a lock
#                        file must never enter an offline restore)
#
# The restore is offline by design (solr-dev is stopped for the copy). No solr
# credential exists; this script never reads .env and never echoes a secret.

set -euo pipefail

COMPOSE='docker-compose'
SOLR_BACKUP_DIR="${SOLR_BACKUP_DIR:-${HOME}/backups/hgnc_2026_09_08}"
SOLR_CORE="${SOLR_CORE:-hgnc_2026_09_08}"
SOLR_VOLUME="${SOLR_VOLUME:-hgnc-website-dev-stack_solr-data}"
SOLR_CONTAINER="${SOLR_CONTAINER:-hgnc-website-dev-stack-solr-dev-1}"
HELPER_IMAGE="${SOLR_HELPER_IMAGE:-debian:latest}"
SOLR_UID='8983'
BAKED_CONF_SRC='/var/solr/data/hgnc/conf'
WAIT_TIMEOUT="${SOLR_WAIT_TIMEOUT:-120}"
# Must be a positive integer in canonical decimal form (stack-proof precedent).
case "$WAIT_TIMEOUT" in
    ''|*[!0-9]*|0*) printf 'ERROR: SOLR_WAIT_TIMEOUT must be a positive integer (got: %s)\n' "$WAIT_TIMEOUT" >&2; exit 2 ;;
    *) : ;;
esac
# The core name reaches two sinks (a docker exec path in the probes and the
# root path built inside the restore helper) — validate it before ANY docker
# action, including --verify probes. Same case-style guard as the timeout.
case "$SOLR_CORE" in
    ''|*[!A-Za-z0-9_-]*) printf 'ERROR: SOLR_CORE must match [A-Za-z0-9_-] (got: %s)\n' "$SOLR_CORE" >&2; exit 2 ;;
    *) : ;;
esac

MODE='restore'
FORCE=0

# Run compose from the repo root regardless of the caller's cwd.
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

summarize_and_exit() {
    if [ -n "$failures" ]; then
        printf '== VERIFY FAILED — one-line diagnoses: ==\n'
        printf '%s' "$failures" | sed 's/^/  - /'
        exit 1
    fi
    printf '== VERIFY PASSED: core layout + :8983 browse/select + :8079 app search all green ==\n'
    exit 0
}

# --- preflight (restore mode): the backup must hold the required files ------

preflight_check_segments() {
    local count
    count="$(ls "$SOLR_BACKUP_DIR"/index/segments_* 2>/dev/null | wc -l | tr -d ' ' || true)"
    count="${count:-0}"
    if [ "$count" -lt 1 ]; then
        fail "backup holds no index/segments_* file under $SOLR_BACKUP_DIR/index/ (dir has $(ls -A "$SOLR_BACKUP_DIR/index" 2>/dev/null | wc -l | tr -d ' ') entries)"
        return 1
    fi
    pass "backup holds $count index/segments_* file(s)"
}

preflight_check_managed_schema() {
    if [ ! -f "$SOLR_BACKUP_DIR/managed-schema" ]; then
        fail "managed-schema missing from $SOLR_BACKUP_DIR (contents: $(ls -A "$SOLR_BACKUP_DIR" 2>/dev/null | tr '\n' ' '))"
        return 1
    fi
    pass "backup holds managed-schema"
}

preflight_check_solrconfig() {
    if [ ! -f "$SOLR_BACKUP_DIR/solrconfig.xml" ]; then
        fail "solrconfig.xml missing from $SOLR_BACKUP_DIR (contents: $(ls -A "$SOLR_BACKUP_DIR" 2>/dev/null | tr '\n' ' '))"
        return 1
    fi
    pass "backup holds solrconfig.xml"
}

preflight_note_stale_lock() {
    # Informational, not an error: a write.lock in the backup is EXPECTED in an
    # offline copy of a live index; the restore copy excludes it by design
    # (asserted again post-copy and in --verify).
    if [ -f "$SOLR_BACKUP_DIR/index/write.lock" ]; then
        printf 'NOTE: backup index/ holds a stale write.lock — it is excluded from the restore copy by design\n'
    fi
}

preflight_all() {
    printf '== preflight: backup at %s ==\n' "$SOLR_BACKUP_DIR"
    preflight_check_segments || true
    preflight_check_managed_schema || true
    preflight_check_solrconfig || true
    preflight_note_stale_lock
    if [ -n "$failures" ]; then
        printf '== PREFLIGHT FAILED — refusing to touch the stack ==\n'
        printf '%s' "$failures" | sed 's/^/  - /'
        exit 1
    fi
    pass 'preflight green (required backup files present)'
}

# --- verify probes (both modes) ---------------------------------------------

check_core_properties() {
    local props
    if ! props="$(docker exec "$SOLR_CONTAINER" cat "/var/solr/data/$SOLR_CORE/core.properties" 2>/dev/null)"; then
        fail "core.properties absent at /var/solr/data/$SOLR_CORE/ (core not restored?)"
        return 1
    fi
    if ! grep -q "^name=$SOLR_CORE\$" <<<"$props" || ! grep -q '^dataDir=data$' <<<"$props"; then
        fail "core.properties malformed at /var/solr/data/$SOLR_CORE/core.properties (got: $(printf '%s' "$props" | tr '\n' ';'))"
        return 1
    fi
    pass "core.properties present with live byte-shape (name=$SOLR_CORE, dataDir=data)"
}

check_core_conf() {
    local missing='' f
    for f in conf/managed-schema conf/solrconfig.xml; do
        if docker exec "$SOLR_CONTAINER" test -f "/var/solr/data/$SOLR_CORE/$f"; then
            :
        else
            missing="$missing $f"
        fi
    done
    if [ -n "$missing" ]; then
        fail "conf files missing under /var/solr/data/$SOLR_CORE/:$missing"
        return 1
    fi
    pass 'conf/managed-schema + conf/solrconfig.xml present'
}

check_core_index() {
    local segments
    segments="$(docker exec "$SOLR_CONTAINER" sh -c "ls /var/solr/data/$SOLR_CORE/data/index/segments_* 2>/dev/null | wc -l | tr -d ' '" 2>/dev/null || true)"
    segments="${segments:-0}"
    if [ "$segments" -lt 1 ]; then
        fail "no segments_* file under /var/solr/data/$SOLR_CORE/data/index/ (index not restored?)"
        return 1
    fi
    # NOTE: write.lock absence is asserted at COPY time (in the helper, before
    # solr ever starts) — a loaded, writable core legitimately holds its own
    # write.lock (created by Lucene at core load), so its presence on a running
    # core is expected and is not probed here.
    pass "data/index/ holds $segments segments_* file(s)"
}

check_browse() {
    local code
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "http://localhost:8983/solr/$SOLR_CORE/browse" || true)"
    if [ "$code" != '200' ]; then
        fail "browse on :8983 returned '${code:-<no answer>}' (expected 200) — core not loaded? docker logs $SOLR_CONTAINER"
        return 1
    fi
    pass "browse returns 200 (http://localhost:8983/solr/$SOLR_CORE/browse)"
}

check_select() {
    local body num
    if ! body="$(curl -fsS --max-time 10 "http://localhost:8983/solr/$SOLR_CORE/select?q=*:*&rows=0" 2>/dev/null)"; then
        fail 'select?q=*:*&rows=0 failed (non-2xx or no answer) on :8983'
        return 1
    fi
    # D.9 (gate round-4 P2-1): a 2xx body lacking numFound must reach the
    # FAIL branch below, not abort at the assignment — the || true INSIDE the
    # substitution keeps set -e from killing the pipeline (same shape as the
    # D.8 preflight count= guard). Isolated-construct RED/GREEN of record;
    # the in-place drive would need a doctored solr response — stack
    # mutation refused, undriven of record (F0 P2-2 precedent).
    num="$(printf '%s' "$body" | grep -o '"numFound":[0-9][0-9]*' | head -n 1 | cut -d: -f2 || true)"
    if [ -z "$num" ] || [ "$num" -lt 1 ]; then
        fail "select numFound='${num:-<absent>}' (expected > 0)"
        return 1
    fi
    pass "select numFound=$num (> 0; 49,560 of record)"
}

check_app_search() {
    local code
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 'http://localhost:8079/cgi-bin/search/search?q=TP53' || true)"
    if [ "$code" != '200' ]; then
        fail "app search (q=TP53) on :8079 returned '${code:-<no answer>}' (expected 200)"
        return 1
    fi
    pass 'app search (q=TP53) returns 200 on :8079'
}

run_all_checks() {
    check_core_properties || true
    check_core_conf || true
    check_core_index || true
    check_browse || true
    check_select || true
    check_app_search || true
}

# --- restore path (default mode) --------------------------------------------

check_volume_exists() {
    if ! docker volume inspect "$SOLR_VOLUME" >/dev/null 2>&1; then
        fail "named volume $SOLR_VOLUME does not exist — expected the compose solr-data volume (docker volume ls; docker-compose up -d applies it)"
        return 1
    fi
    pass "named volume $SOLR_VOLUME exists"
}

core_dir_exists() {
    # Read-only probe: the volume is mounted :ro — this helper only looks.
    docker run --rm -v "$SOLR_VOLUME":/var/solr:ro "$HELPER_IMAGE" test -d "/var/solr/data/$SOLR_CORE" 2>/dev/null
}

wait_for_solr() {
    local deadline status
    deadline=$((SECONDS + WAIT_TIMEOUT))
    printf '== waiting for core %s on :8983 (up to %ss) ==\n' "$SOLR_CORE" "$WAIT_TIMEOUT"
    while :; do
        status="$(curl -fsS --max-time 5 "http://localhost:8983/solr/admin/cores?action=STATUS&core=$SOLR_CORE" 2>/dev/null || true)"
        if printf '%s' "$status" | grep -q '"startTime"'; then
            pass "core $SOLR_CORE is loaded (startTime present in cores STATUS)"
            return 0
        fi
        if [ "$SECONDS" -ge "$deadline" ]; then
            fail "core $SOLR_CORE not loaded within ${WAIT_TIMEOUT}s — docker logs $SOLR_CONTAINER (tail):"
            docker logs --tail 30 "$SOLR_CONTAINER" 2>/dev/null || true
            return 1
        fi
        sleep 3
    done
}

restore_into_volume() {
    # Offline copy into the named volume via a throwaway debian helper:
    # volume mounted rw, backup mounted read-only. The inner script re-asserts
    # the preflight facts (defense in depth) and refuses overwrite without force.
    # --force REPLACES, never overlays: the core is rebuilt in a staging dir
    # ($core.tmp.$$) and swapped in as the LAST step — no stale file from the
    # old core can survive, and the conf copy (cp -a src/. dst/) is idempotent,
    # so it can never nest conf/conf.
    docker run --rm \
        -v "$SOLR_VOLUME":/var/solr \
        -v "$SOLR_BACKUP_DIR":/backup:ro \
        -e SOLR_CORE="$SOLR_CORE" \
        -e SOLR_FORCE="$FORCE" \
        -e SOLR_UID="$SOLR_UID" \
        -e BAKED_CONF_SRC="$BAKED_CONF_SRC" \
        "$HELPER_IMAGE" \
        bash -c '
            set -euo pipefail
            core="/var/solr/data/$SOLR_CORE"
            stage="$core.tmp.$$"
            cleanup_stage() { rm -rf "$stage"; }
            trap cleanup_stage EXIT
            [ -d "$BAKED_CONF_SRC" ] || { echo "FAIL: baked sibling core conf $BAKED_CONF_SRC absent from the volume"; exit 1; }
            ls /backup/index/segments_* >/dev/null 2>&1 || { echo "FAIL: /backup/index holds no segments_* file"; exit 1; }
            [ -f /backup/managed-schema ] || { echo "FAIL: /backup/managed-schema absent"; exit 1; }
            [ -f /backup/solrconfig.xml ] || { echo "FAIL: /backup/solrconfig.xml absent"; exit 1; }
            if [ -e "$core" ] && [ "${SOLR_FORCE:-0}" != "1" ]; then
                echo "FAIL: $core already exists — refusing to overwrite (pass --force)"
                exit 1
            fi
            rm -rf "$stage"
            mkdir "$stage"
            printf "name=%s\ndataDir=data\n" "$SOLR_CORE" > "$stage/core.properties"
            mkdir "$stage/conf"
            cp -a "$BAKED_CONF_SRC/." "$stage/conf/"
            cp /backup/managed-schema "$stage/conf/managed-schema"
            cp /backup/solrconfig.xml "$stage/conf/solrconfig.xml"
            if [ -f /backup/replication.properties ]; then
                cp /backup/replication.properties "$stage/conf/replication.properties"
            fi
            mkdir "$stage/data"
            tar -C /backup --exclude="index/write.lock" -cf - index | tar -C "$stage/data" -xf -
            [ ! -e "$stage/data/index/write.lock" ] || { echo "FAIL: write.lock entered the restore (exclusion failed)"; exit 1; }
            chown -R "$SOLR_UID:$SOLR_UID" "$stage"
            # The swap is the only point where the previous core is touched:
            # everything above it fails into the EXIT trap, which removes the
            # staging dir and leaves the existing core in place.
            rm -rf "$core"
            mv "$stage" "$core"
            trap - EXIT
            echo "RESTORED: $core ($(ls "$core/data/index" | wc -l | tr -d " ") index files; replaced via $stage swap — never overlaid; conf from baked sibling + backup overrides; chowned $SOLR_UID:$SOLR_UID)"
        '
}

do_restore() {
    printf '== stopping solr-dev (offline restore) ==\n'
    # UNDRIVEN (honest labelling, spec D.7): this stop is unguarded — a failure
    # aborts the script via set -e (no message of its own; compose's error is
    # the last output). Not safely drivable without mutating the long-lived
    # stack (it would require making `stop solr-dev` fail on the live
    # container). Every other failure/exit branch of this script is either
    # driven of record (D.3 RED/GREEN + real restore; D.6 drives; D.7
    # check_volume_exists bogus-volume drive) or labelled undriven (D.6
    # commit body: helper-internal defense-in-depth asserts, mid-copy failure
    # path, wait timeout, guarded success-path up failure).
    "$COMPOSE" stop solr-dev
    printf '== copying core into volume %s (helper container: %s) ==\n' "$SOLR_VOLUME" "$HELPER_IMAGE"
    if ! restore_into_volume; then
        # Never leave the stack down on a failed copy — bring solr back first.
        printf '== restore helper failed — restarting solr-dev before exiting ==\n'
        "$COMPOSE" up -d solr-dev || true
        printf '== NOTE: the volume may have been modified. The helper rebuilds the core in a staging dir and swaps it in as its last step — a failure before the swap leaves the previous core in place, but a failure during the swap itself can leave the core removed; inspect /var/solr/data/%s in %s before re-running ==\n' "$SOLR_CORE" "$SOLR_VOLUME"
        fail 'restore helper container exited non-zero (output above)'
        summarize_and_exit
    fi
    printf '== starting solr-dev ==\n'
    if ! "$COMPOSE" up -d solr-dev; then
        fail "docker-compose up -d solr-dev failed after the restore (docker-compose logs solr-dev) — the volume holds the restored core; retry the start, do not re-run the restore"
        summarize_and_exit
    fi
    wait_for_solr || true
    run_all_checks
    summarize_and_exit
}

main() {
    printf '== D.3 solr core restore/verify (core=%s volume=%s) ==\n' "$SOLR_CORE" "$SOLR_VOLUME"
    if [ "$MODE" = 'verify' ]; then
        printf '== verify-only: probing, no restore actions ==\n'
        run_all_checks
        summarize_and_exit
    fi
    check_volume_exists || summarize_and_exit
    preflight_all
    if core_dir_exists; then
        if [ "$FORCE" != '1' ]; then
            fail "core dir /var/solr/data/$SOLR_CORE already exists in $SOLR_VOLUME — refusing to overwrite (pass --force)"
            summarize_and_exit
        fi
        printf 'NOTE: --force given — the existing core dir will be REPLACED (rebuilt in a staging dir, swapped in last — never overlaid)\n'
    fi
    do_restore
}

for arg in "$@"; do
    case "$arg" in
        --verify) MODE='verify' ;;
        --force) FORCE=1 ;;
        *) printf 'ERROR: unknown argument: %s (expected --verify or --force)\n' "$arg" >&2; exit 2 ;;
    esac
done

main
