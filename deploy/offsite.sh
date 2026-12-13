#!/bin/sh
# Runs in the `offsite` container (rclone): copies the dumps in /backups to OFFSITE_REMOTE (Dropbox, Google Drive or any
# other rclone remote) every OFFSITE_EVERY_MINUTES minutes, and removes copies there older than OFFSITE_KEEP_DAYS days
# (0 keeps them all). Only new dumps are uploaded, so checking often costs nothing. Set up the remote first: see
# "Backups to Dropbox" in README.txt.
set -u

REMOTE="${OFFSITE_REMOTE:-offsite:money-life-backups}"
EVERY_MINUTES="${OFFSITE_EVERY_MINUTES:-60}"
KEEP_DAYS="${OFFSITE_KEEP_DAYS:-90}"
CONF="${RCLONE_CONFIG:-/config/rclone/rclone.conf}"

while true; do
  if [ ! -s "$CONF" ]; then
    echo "$(date -u '+%F %T') no rclone setup in rclone/rclone.conf yet; nothing uploaded (see README.txt)" >&2
  elif rclone copy /backups "$REMOTE" --include 'money-life-*.dump' --include 'before-restore-*.dump' --stats-one-line -v; then
    echo "$(date -u '+%F %T') backups copied to $REMOTE"
    # Old copies go only after a copy has worked; deleted for good rather than left in the Drive bin.
    if [ "$KEEP_DAYS" -gt 0 ]; then
      rclone delete "$REMOTE" --min-age "${KEEP_DAYS}d" --include '*.dump' --drive-use-trash=false -v
    fi
  else
    echo "$(date -u '+%F %T') copy to $REMOTE FAILED; will try again" >&2
  fi
  sleep $((EVERY_MINUTES * 60))
done
