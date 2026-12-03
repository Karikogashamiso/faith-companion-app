-- Sign in with Apple refresh tokens, one per user, kept only so that deleting the
-- account can revoke the user's authorization at Apple (Apple's account deletion
-- requirement for apps that offer Sign in with Apple). Written by the apple-token
-- function, read and revoked by delete-account; no client role can read or write them.
CREATE TABLE public.apple_sign_in_tokens (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  refresh_token text NOT NULL CHECK (length(refresh_token) BETWEEN 1 AND 2048),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.apple_sign_in_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.apple_sign_in_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.apple_sign_in_tokens TO service_role;
