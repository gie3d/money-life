#!/bin/sh
# Runs in the `backup` container: a full dump of the database every BACKUP_EVERY_HOURS hours into /backups,
# keeping the newest BACKUP_KEEP of them. Connection settings come from the PG* environment variables.
set -eu

EVERY_HOURS="${BACKUP_EVERY_HOURS:-24}"
KEEP="${BACKUP_KEEP:-3}"
mkdir -p /backups

while true; do
  name="money-life-$(date -u +%Y%m%d-%H%M%S).dump"
  # Written under a temporary name first, so a dump cut short never looks like a good backup.
  if pg_dump --format=custom --file="/backups/$name.part" && mv "/backups/$name.part" "/backups/$name"; then
    echo "$(date -u '+%F %T') backup written: $name ($(du -h "/backups/$name" | cut -f1))"
    # Old dumps go only after a new one has been written, so a failing database never empties the folder.
    # The names sort by the time they were written, newest last; a copy saved by restore.sh (before-restore-*) is kept.
    ls -1 /backups/money-life-*.dump | sort -r | tail -n +"$((KEEP + 1))" | while read -r old; do
      rm -f "$old" && echo "removed old backup: $old"
    done
  else
    echo "$(date -u '+%F %T') backup FAILED; keeping the earlier ones" >&2
    rm -f "/backups/$name.part"
  fi
  sleep $((EVERY_HOURS * 3600))
done
