-- New profiles take the name a Google or Apple sign-in provides. Apple sends the
-- name only on the first sign-in (the Auth server stores it as full_name) and may
-- give a private relay address, whose local part is not a name: such a profile
-- starts without one and onboarding asks for it.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  meta jsonb := coalesce(NEW.raw_user_meta_data, '{}'::jsonb);
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    coalesce(
      nullif(btrim(meta->>'display_name'), ''),
      nullif(btrim(meta->>'full_name'), ''),
      nullif(btrim(meta->>'name'), ''),
      CASE
        WHEN NEW.email ILIKE '%@privaterelay.appleid.com' THEN NULL
        ELSE nullif(split_part(NEW.email, '@', 1), '')
      END
    )
  );
  RETURN NEW;
END;
$$;
