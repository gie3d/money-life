-- A bill can be saved toward: its cost set aside month by month in the asset it's paid from, ready for the day it's
-- due (a yearly insurance premium, say). It then counts as spending in the month it's paid, not a share each month,
-- since the money set aside is still yours until then.
ALTER TABLE bills ADD COLUMN save_up BOOLEAN NOT NULL DEFAULT false;
