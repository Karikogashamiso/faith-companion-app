-- profiles.notification_time held the old Settings "Daily notification time", which
-- scheduled nothing: reminders come only from the reminders table. Settings no longer
-- shows or saves it, and no view, function, trigger, policy or index refers to it.
ALTER TABLE public.profiles DROP COLUMN IF EXISTS notification_time;
