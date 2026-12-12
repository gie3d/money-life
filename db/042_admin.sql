-- An admin can list every user and remove one. There is no way to become one from the app: promote a user by
-- running SQL on the server, e.g.
--   UPDATE users SET is_admin = true WHERE email = 'someone@example.com';
ALTER TABLE users ADD COLUMN is_admin BOOLEAN NOT NULL DEFAULT false;
