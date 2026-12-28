-- Call auth.uid() once per query instead of once per row in the 20 owner policies on users,
-- habits, habit_stacks, habit_completions and tasks (Supabase advisor: auth_rls_initplan).
-- daily_notes has had this form since it was made. Who may do what stays the same: ALTER POLICY
-- keeps each policy's name, command and roles, and there is no moment without a policy.
--
-- Do NOT `supabase db push`: it would also apply 20260725210000, which is held back. Apply this
-- file on its own, then mark it applied:
--   supabase db query --remote -f supabase/migrations/20261228030000_read_auth_uid_once_per_query.sql
--   supabase migration repair --remote --status applied 20261228030000
-- No type or client change goes with it. Safe to run twice.

begin;

set local lock_timeout = '5s';

-- Stop if production is not what this was written against (read 2026-12-28).
do $$
declare
  unexpected text;
begin
  -- Exactly these policies: none added, removed, renamed, or given another command, role or rule.
  -- `is distinct from` and `is not true` make a policy with no rule at all count as different.
  with owned (tbl, col) as (
    values ('users', 'id'), ('habits', 'user_id'), ('habit_stacks', 'user_id'),
           ('habit_completions', 'user_id'), ('tasks', 'user_id')
  ), expected (tbl, name, cmd, roles) as (
    values
      ('users', 'Users can read own data', 'SELECT', '{authenticated}'),
      ('users', 'Users can insert their own data', 'INSERT', '{authenticated}'),
      ('users', 'Users can update their own data', 'UPDATE', '{authenticated}'),
      ('users', 'Users can delete their own data', 'DELETE', '{authenticated}'),
      ('habits', 'Users can read own habits', 'SELECT', '{authenticated}'),
      ('habits', 'Users can create own habits', 'INSERT', '{authenticated}'),
      ('habits', 'Users can update own habits', 'UPDATE', '{authenticated}'),
      ('habits', 'Users can delete own habits', 'DELETE', '{authenticated}'),
      ('habit_stacks', 'Users can read own stacks', 'SELECT', '{authenticated}'),
      ('habit_stacks', 'Users can create own stacks', 'INSERT', '{authenticated}'),
      ('habit_stacks', 'Users can update own stacks', 'UPDATE', '{authenticated}'),
      ('habit_stacks', 'Users can delete own stacks', 'DELETE', '{authenticated}'),
      ('habit_completions', 'Users can read own completions', 'SELECT', '{authenticated}'),
      ('habit_completions', 'Users can create own completions', 'INSERT', '{authenticated}'),
      ('habit_completions', 'Users can update own completions', 'UPDATE', '{public}'),
      ('habit_completions', 'Users can delete own completions', 'DELETE', '{authenticated}'),
      ('tasks', 'Users can read own tasks', 'SELECT', '{public}'),
      ('tasks', 'Users can create own tasks', 'INSERT', '{public}'),
      ('tasks', 'Users can update own tasks', 'UPDATE', '{public}'),
      ('tasks', 'Users can delete own tasks', 'DELETE', '{public}')
  ), live as (
    select p.*,
           -- The owner rule as Postgres prints it, before and after this migration.
           array[format('(auth.uid() = %s)', o.col),
                 format('(( SELECT auth.uid() AS uid) = %s)', o.col)] as owner_rule
      from pg_policies p
      join owned o on o.tbl = p.tablename
     where p.schemaname = 'public'
  )
  select string_agg(format('%s: %s', coalesce(e.tbl, l.tablename), coalesce(e.name, l.policyname)), ', ')
    into unexpected
    from expected e
    full join live l on l.tablename = e.tbl and l.policyname = e.name
   where e.name is null
      or l.policyname is null
      or l.permissive is distinct from 'PERMISSIVE'
      or l.cmd is distinct from e.cmd
      or l.roles::text is distinct from e.roles
      or case when e.cmd = 'INSERT' then l.qual is not null
              else (l.qual = any (l.owner_rule)) is not true end
      or case when e.cmd in ('INSERT', 'UPDATE') then (l.with_check = any (l.owner_rule)) is not true
              else l.with_check is not null end;

  if unexpected is not null then
    raise exception 'policies differ from what this migration expects: %', unexpected;
  end if;

  -- The rule means "yours" only while row-level security is on and the column holds the account's id.
  select string_agg(k.tbl, ', ')
    into unexpected
    from (values
      ('users', 'FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE'),
      ('habits', 'FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE'),
      ('habit_stacks', 'FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE'),
      ('habit_completions', 'FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE'),
      ('tasks', 'FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE')
    ) as k (tbl, key)
   where not exists (
     select from pg_class c
       join pg_constraint f on f.conrelid = c.oid and f.contype = 'f' and f.convalidated
      where c.relnamespace = 'public'::regnamespace and c.relname = k.tbl and c.relrowsecurity
        -- Postgres leaves the schema out when it is on the search_path.
        and replace(pg_get_constraintdef(f.oid), 'REFERENCES users(', 'REFERENCES public.users(') = k.key
   );

  if unexpected is not null then
    raise exception 'row-level security is off, or the key to the account is missing, on: %', unexpected;
  end if;
end
$$;

alter policy "Users can read own data" on public.users
  using ((select auth.uid()) = id);
alter policy "Users can insert their own data" on public.users
  with check ((select auth.uid()) = id);
alter policy "Users can update their own data" on public.users
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
alter policy "Users can delete their own data" on public.users
  using ((select auth.uid()) = id);

alter policy "Users can read own habits" on public.habits
  using ((select auth.uid()) = user_id);
alter policy "Users can create own habits" on public.habits
  with check ((select auth.uid()) = user_id);
alter policy "Users can update own habits" on public.habits
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Users can delete own habits" on public.habits
  using ((select auth.uid()) = user_id);

alter policy "Users can read own stacks" on public.habit_stacks
  using ((select auth.uid()) = user_id);
alter policy "Users can create own stacks" on public.habit_stacks
  with check ((select auth.uid()) = user_id);
alter policy "Users can update own stacks" on public.habit_stacks
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Users can delete own stacks" on public.habit_stacks
  using ((select auth.uid()) = user_id);

alter policy "Users can read own completions" on public.habit_completions
  using ((select auth.uid()) = user_id);
alter policy "Users can create own completions" on public.habit_completions
  with check ((select auth.uid()) = user_id);
alter policy "Users can update own completions" on public.habit_completions
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Users can delete own completions" on public.habit_completions
  using ((select auth.uid()) = user_id);

alter policy "Users can read own tasks" on public.tasks
  using ((select auth.uid()) = user_id);
alter policy "Users can create own tasks" on public.tasks
  with check ((select auth.uid()) = user_id);
alter policy "Users can update own tasks" on public.tasks
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Users can delete own tasks" on public.tasks
  using ((select auth.uid()) = user_id);

commit;
