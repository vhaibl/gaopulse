-- Grant SELECT privilege on users table to authenticated role
-- This is needed for document comments to fetch user information

GRANT SELECT ON public.users TO authenticated;
