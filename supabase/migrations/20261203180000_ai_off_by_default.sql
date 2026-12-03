-- AI features are off until the person turns them on (welcome, onboarding or Settings).
-- Only new profiles are affected: existing rows keep the value they have, because a
-- stored true cannot tell a person who chose AI from one who got the old default, and
-- turning AI off for people who use it is a product decision, not a schema change.
ALTER TABLE public.profiles ALTER COLUMN ai_enabled SET DEFAULT false;
