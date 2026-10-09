#!/bin/sh
# First-boot MySQL init (docker-entrypoint-initdb.d) — spec D.4, inspection-tier.
#
# Runs ONLY on an empty datadir, i.e. a genuine volume rebuild: the official
# mysql image entrypoint skips /docker-entrypoint-initdb.d entirely when
# /var/lib/mysql is already populated, so this never executes on the current
# long-lived mysql-data volume.
#
# Purpose: convert root@'%' to mysql_native_password at first boot so rebuilt
# volumes never hit the caching_sha2 fast-auth trap (a mysql restart left the
# webserver's DBI leg — TCP as root@'%' with ssl_mode=DISABLED — failing until
# a TLS re-auth warmed the per-row fast-auth cache).
#
# The password is taken from in-container environment ($MYSQL_ROOT_PASSWORD)
# only — never host-interpolated, never written to disk, never echoed.
# Fresh-init execution is honestly labelled: not drivable without a volume
# wipe (forbidden, C9); first real proof happens at the next genuine rebuild.
set -e

mysql -u"$MYSQL_ROOT_USER" -p"$MYSQL_ROOT_PASSWORD" -e "ALTER USER 'root'@'%' IDENTIFIED WITH mysql_native_password BY '$MYSQL_ROOT_PASSWORD'"
echo "init: root@'%' now authenticates with mysql_native_password"
