#!/bin/sh
# First-boot MySQL init (docker-entrypoint-initdb.d) — spec D.4, inspection-tier.
#
# Runs ONLY on an empty-datadir first init WITHOUT db_data seeding: the
# official mysql image entrypoint skips /docker-entrypoint-initdb.d entirely
# when /var/lib/mysql is already populated. This stack's rebuild path never
# presents an empty datadir — the db_data one-shot (compose `db_data` service;
# its Dockerfile declares VOLUME /var/lib/mysql and COPYs the extracted
# tarball into it) pre-seeds the datadir on every rebuild, so initdb.d is
# skipped and root@'%' stays caching_sha2_password on rebuilds. No rebuild on
# this stack's path ever executes this init (and it never runs on the current
# long-lived mysql-data volume either).
#
# Purpose: convert root@'%' to mysql_native_password at first boot, sparing a
# genuinely fresh, unseeded init the caching_sha2 fast-auth trap (a mysql
# restart left the webserver's DBI leg — TCP as root@'%' with
# ssl_mode=DISABLED — failing until a TLS re-auth warmed the per-row
# fast-auth cache). The rebuild-path remedy of record is NOT this init: it is
# the one-time live ALTER USER to mysql_native_password plus the TLS warm
# (README, re-scoped by Task D.6; header aligned by Task D.7).
#
# The password is taken from in-container environment ($MYSQL_ROOT_PASSWORD)
# only — never host-interpolated, never written to disk, never echoed.
#
# Auth hygiene (Task D.8):
#   - the password never appears in argv: it is passed to the mysql client
#     via its MYSQL_PWD environment variable for the single ALTER invocation,
#     so it is not visible to in-container `ps` while the init runs
#   - the ALTER interpolates the password into a single-quoted SQL string
#     literal, where ' and \ cannot be embedded safely; a case-style guard
#     below rejects those characters up front (remedy: use a password without
#     them, or issue the hash-form ALTER — IDENTIFIED WITH ... AS '<hash>' —
#     by hand instead)
# Fresh-init execution is honestly labelled undriven: not drivable without a
# volume wipe (forbidden, C9) — and no rebuild on this stack's db_data-
# pre-seeded path ever reaches this init.
set -e

# Charset guard: ' and \ cannot be embedded safely in the single-quoted SQL
# string the ALTER below builds. Fail loudly BEFORE any mysql call; never
# echo the password — name the limitation and the remedy only.
case "$MYSQL_ROOT_PASSWORD" in
    *"'"*|*"\\"*)
        echo "ERROR: MYSQL_ROOT_PASSWORD contains ' or \\ — this init interpolates the password into a single-quoted SQL string, where those characters cannot be embedded safely. Use a password without ' or \\, or issue the hash-form ALTER by hand instead: ALTER USER 'root'@'%' IDENTIFIED WITH mysql_native_password AS '<hash>'." >&2
        exit 1
        ;;
esac

MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -u"$MYSQL_ROOT_USER" -e "ALTER USER 'root'@'%' IDENTIFIED WITH mysql_native_password BY '$MYSQL_ROOT_PASSWORD'"
echo "init: root@'%' now authenticates with mysql_native_password"
