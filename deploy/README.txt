Money Life: install on Umbrel

1. Copy this whole folder to the Umbrel, e.g.
     scp -r money-life-umbrel umbrel@umbrel.local:~/
2. SSH in and go to it:
     ssh umbrel@umbrel.local
     cd ~/money-life-umbrel
3. Set a real database password:
     cp .env.example .env
     nano .env        # change POSTGRES_PASSWORD (and WEB_PORT if 3333 is taken)
   And a sign-up code, which anyone creating an account has to type. Without it nobody can sign up:
     mkdir -p data/secrets
     openssl rand -hex 8 > data/secrets/signup-code.txt
     cat data/secrets/signup-code.txt
   Change it any time by writing a new one into the file; no restart needed. Empty or delete the file to close
   sign-up once everyone has an account. Existing accounts keep signing in either way.
4. Load the image and start:
     docker load < money-life-image.tar.gz
     docker compose up -d
5. Open http://umbrel.local:3333 and sign up.

Update later: copy a new money-life-image.tar.gz over, then
     docker load < money-life-image.tar.gz && docker compose up -d
(migrations run automatically on start).

Data lives in ./data/postgres next to docker-compose.yml.

Backups
The `backup` service writes a full copy of the database to ./data/backups once a day and keeps the newest 3
(change BACKUP_EVERY_HOURS and BACKUP_KEEP in .env). The first one is written when it starts. Check them:
     ls -lh data/backups
     sudo docker compose logs backup
They sit on the same disk as the database, so also copy them somewhere else now and then. From the computer you
deploy from:
     make backup-pull          # copies them into ./backups there

Backups to Dropbox
The `offsite` service copies each new backup to a "money-life-backups" folder in your Dropbox (checked every hour)
and removes copies there after 90 days (OFFSITE_EVERY_MINUTES and OFFSITE_KEEP_DAYS in .env). It does nothing until
it can sign in, set up once:
  1. On a computer with a browser (a Mac: brew install rclone), sign in to Dropbox for rclone:
       rclone config create offsite dropbox
     That saves the sign-in as a remote named "offsite" in the Mac's rclone config (rclone config file says where).
  2. Copy just that remote here, as rclone/rclone.conf next to docker-compose.yml:
       mkdir -p rclone
       ssh <you>@<mac> rclone config show offsite > rclone/rclone.conf     # or paste it in with nano
     It starts with the line [offsite].
  3. Restart it and check that it copied:
       sudo docker compose up -d offsite
       sudo docker compose logs offsite
     A "money-life-backups" folder appears in your Dropbox.
Google Drive or another service works the same way: make the "offsite" remote for it instead (for Google Drive,
rclone config create offsite drive scope=drive.file). rclone/rclone.conf can reach your Dropbox: keep it as private
as .env. To encrypt the copies before they leave, add an rclone "crypt" remote over offsite and set OFFSITE_REMOTE
to it; keep its passwords somewhere safe, without them the copies can't be read.

To put the database back to a backup (everything in it now is replaced; a copy of it is saved first):
     ./restore.sh data/backups/money-life-20261118-030000.dump
Run ./restore.sh with nothing after it to list the backups.
Choose the password before the first start: Postgres ignores later changes to it.

Admins
An admin can see every user (Settings > Manage users) and remove one. There is no way to become an admin from the
app: promote someone with SQL on the server, after they have signed up:
     sudo docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
       -c "UPDATE users SET is_admin = true WHERE email = 'you@example.com';"
Set it to false the same way to demote. They see the change on their next page load. An admin can't remove
themselves or another admin.
