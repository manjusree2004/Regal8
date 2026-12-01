-- Authentication: Supabase public sign-up is enabled on this project (auth setting
-- disable_signup = false). Anyone who calls the sign-up API with an email they can confirm
-- became an ACTIVE "employee" through handle_new_user(), which lets them sign in to REGAL 8
-- and read what every employee can read (for example the studio material stock).
--
-- Fix, layer 1 (dashboard, owner): Authentication -> Sign In / Providers -> turn OFF
--   "Allow new users to sign up". Invitations keep working: they use the admin API.
-- Fix, layer 2 (this migration): a new auth user's profile starts INACTIVE. Invited people
--   are switched to active by markInvitationAccepted() (app/actions/members.ts), which
--   upserts the profile with active = true when they open their invitation link.
--
-- Existing profiles are not touched. Safe to run more than once.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, role, active)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1), 'New user'),
    new.email,
    'employee',
    false
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
