-- Tyrone Tyler D1 Athletic Training: schema, rules and booking logic

create extension if not exists pgcrypto;

-- People ---------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'athlete' check (role in ('athlete','coach')),
  sport text default 'Football',
  position text default '',
  grad_year int,
  school text default '',
  phone text default '',
  guardian_name text default '',
  guardian_phone text default '',
  waiver_signed_at timestamptz,
  credits int not null default 0 check (credits >= 0),
  created_at timestamptz not null default now()
);

create or replace function public.is_coach() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'coach');
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Schedule -------------------------------------------------------------
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null check (category in ('Speed','Strength','Position','Mind','Recovery','1-on-1')),
  starts_at timestamptz not null,
  duration_min int not null default 60,
  capacity int not null default 10 check (capacity > 0),
  coach_name text not null default 'Coach Tyrone',
  location text default '',
  description text default '',
  credit_cost int not null default 1,
  cancelled boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.sessions (starts_at);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('booked','waitlist','cancelled')),
  checked_in boolean not null default false,
  created_at timestamptz not null default now(),
  unique (session_id, athlete_id)
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null references public.sessions(id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  comment text default '',
  created_at timestamptz not null default now()
);

-- Passes and sales -----------------------------------------------------
create table public.packages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text default '',
  credits int not null,
  price_cents int not null,
  intro_only boolean not null default false,
  recurring boolean not null default false,
  sort int not null default 0,
  active boolean not null default true
);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  package_id uuid references public.packages(id),
  item text not null,
  credits int not null default 0,
  price_cents int not null,
  method text not null default 'demo',
  created_at timestamptz not null default now()
);

-- Training -------------------------------------------------------------
create table public.programs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  summary text default '',
  tag text default '',
  items jsonb not null default '[]',
  sort int not null default 0
);

create table public.enrollments (
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  program_id uuid not null references public.programs(id) on delete cascade,
  done jsonb not null default '[]',
  started_at timestamptz not null default now(),
  primary key (athlete_id, program_id)
);

create table public.test_results (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  test text not null,
  value numeric not null,
  unit text not null,
  lower_is_better boolean not null default false,
  tested_at date not null default current_date,
  logged_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- Communication --------------------------------------------------------
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  body text not null,
  author_id uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.automations (
  key text primary key,
  label text not null,
  detail text not null,
  enabled boolean not null default false,
  sort int not null default 0
);

-- Row level security ---------------------------------------------------
alter table public.profiles enable row level security;
alter table public.sessions enable row level security;
alter table public.bookings enable row level security;
alter table public.reviews enable row level security;
alter table public.packages enable row level security;
alter table public.purchases enable row level security;
alter table public.programs enable row level security;
alter table public.enrollments enable row level security;
alter table public.test_results enable row level security;
alter table public.announcements enable row level security;
alter table public.automations enable row level security;

create policy "own or coach reads profile" on public.profiles for select to authenticated using (id = auth.uid() or public.is_coach());
create policy "coach updates profiles" on public.profiles for update to authenticated using (public.is_coach());

create policy "read sessions" on public.sessions for select to authenticated using (true);
create policy "coach writes sessions" on public.sessions for all to authenticated using (public.is_coach()) with check (public.is_coach());

create policy "own or coach reads bookings" on public.bookings for select to authenticated using (athlete_id = auth.uid() or public.is_coach());

create policy "own or coach reads reviews" on public.reviews for select to authenticated using (athlete_id = auth.uid() or public.is_coach());

create policy "read packages" on public.packages for select to authenticated using (true);
create policy "coach writes packages" on public.packages for all to authenticated using (public.is_coach()) with check (public.is_coach());

create policy "own or coach reads purchases" on public.purchases for select to authenticated using (athlete_id = auth.uid() or public.is_coach());

create policy "read programs" on public.programs for select to authenticated using (true);
create policy "coach writes programs" on public.programs for all to authenticated using (public.is_coach()) with check (public.is_coach());

create policy "own or coach reads enrollments" on public.enrollments for select to authenticated using (athlete_id = auth.uid() or public.is_coach());
create policy "own enrollments write" on public.enrollments for insert to authenticated with check (athlete_id = auth.uid());
create policy "own enrollments update" on public.enrollments for update to authenticated using (athlete_id = auth.uid());
create policy "own enrollments delete" on public.enrollments for delete to authenticated using (athlete_id = auth.uid());

create policy "own or coach reads tests" on public.test_results for select to authenticated using (athlete_id = auth.uid() or public.is_coach());
create policy "coach writes tests" on public.test_results for all to authenticated using (public.is_coach()) with check (public.is_coach());

create policy "read announcements" on public.announcements for select to authenticated using (true);
create policy "coach writes announcements" on public.announcements for all to authenticated using (public.is_coach()) with check (public.is_coach());

create policy "read automations" on public.automations for select to authenticated using (true);
create policy "coach writes automations" on public.automations for update to authenticated using (public.is_coach());

-- Athletes edit their own profile, but not role or credits
create or replace function public.update_my_profile(
  p_full_name text, p_position text, p_grad_year int, p_school text, p_phone text,
  p_guardian_name text, p_guardian_phone text, p_sign_waiver boolean
) returns void language plpgsql security definer set search_path = public as $$
begin
  update profiles set
    full_name = coalesce(nullif(trim(p_full_name),''), full_name),
    position = coalesce(p_position, position),
    grad_year = p_grad_year,
    school = coalesce(p_school, school),
    phone = coalesce(p_phone, phone),
    guardian_name = coalesce(p_guardian_name, guardian_name),
    guardian_phone = coalesce(p_guardian_phone, guardian_phone),
    waiver_signed_at = case when p_sign_waiver and waiver_signed_at is null then now() else waiver_signed_at end
  where id = auth.uid();
end $$;

-- Schedule with counts and the caller's own status
create or replace function public.session_list(p_from timestamptz, p_to timestamptz)
returns table (
  id uuid, title text, category text, starts_at timestamptz, duration_min int, capacity int,
  coach_name text, location text, description text, credit_cost int, cancelled boolean,
  booked_count int, waitlist_count int, my_status text, my_booking_id uuid, my_checked_in boolean, my_reviewed boolean
) language sql stable security definer set search_path = public as $$
  select s.id, s.title, s.category, s.starts_at, s.duration_min, s.capacity, s.coach_name, s.location,
         s.description, s.credit_cost, s.cancelled,
         (select count(*)::int from bookings b where b.session_id = s.id and b.status = 'booked'),
         (select count(*)::int from bookings b where b.session_id = s.id and b.status = 'waitlist'),
         mb.status, mb.id, mb.checked_in,
         exists (select 1 from reviews r where r.booking_id = mb.id)
  from sessions s
  left join bookings mb on mb.session_id = s.id and mb.athlete_id = auth.uid() and mb.status <> 'cancelled'
  where s.starts_at >= p_from and s.starts_at < p_to
  order by s.starts_at;
$$;

-- Book: takes a spot and a credit, or joins the waitlist when full
create or replace function public.book_session(p_session uuid) returns text
language plpgsql security definer set search_path = public as $$
declare s sessions; booked int; me profiles; existing bookings;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into s from sessions where id = p_session for update;
  if not found or s.cancelled then raise exception 'That session is not available'; end if;
  if s.starts_at < now() then raise exception 'That session already started'; end if;
  select * into me from profiles where id = auth.uid() for update;
  select * into existing from bookings where session_id = p_session and athlete_id = auth.uid();
  if found and existing.status in ('booked','waitlist') then return existing.status; end if;
  select count(*) into booked from bookings where session_id = p_session and status = 'booked';
  if booked < s.capacity then
    if me.credits < s.credit_cost then raise exception 'Not enough credits. Buy a pass first.'; end if;
    update profiles set credits = credits - s.credit_cost where id = me.id;
    insert into bookings (session_id, athlete_id, status) values (p_session, me.id, 'booked')
      on conflict (session_id, athlete_id) do update set status = 'booked', checked_in = false, created_at = now();
    return 'booked';
  else
    insert into bookings (session_id, athlete_id, status) values (p_session, me.id, 'waitlist')
      on conflict (session_id, athlete_id) do update set status = 'waitlist', checked_in = false, created_at = now();
    return 'waitlist';
  end if;
end $$;

-- Moves the first waitlisted athlete who has credits into an open spot
create or replace function public.promote_waitlist(p_session uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare s sessions; booked int; w record;
begin
  select * into s from sessions where id = p_session for update;
  select count(*) into booked from bookings where session_id = p_session and status = 'booked';
  if booked >= s.capacity then return null; end if;
  for w in
    select b.id, b.athlete_id from bookings b join profiles p on p.id = b.athlete_id
    where b.session_id = p_session and b.status = 'waitlist' and p.credits >= s.credit_cost
    order by b.created_at
  loop
    update profiles set credits = credits - s.credit_cost where id = w.athlete_id;
    update bookings set status = 'booked' where id = w.id;
    return w.athlete_id;
  end loop;
  return null;
end $$;
revoke execute on function public.promote_waitlist(uuid) from public, anon, authenticated;

-- Cancel: refunds the credit when it's 12+ hours out, then fills from the waitlist
create or replace function public.cancel_booking(p_session uuid) returns text
language plpgsql security definer set search_path = public as $$
declare b bookings; s sessions; refunded boolean := false;
begin
  select * into b from bookings where session_id = p_session and athlete_id = auth.uid() for update;
  if not found or b.status = 'cancelled' then raise exception 'No booking to cancel'; end if;
  select * into s from sessions where id = p_session;
  if b.status = 'booked' and s.starts_at > now() + interval '12 hours' then
    update profiles set credits = credits + s.credit_cost where id = auth.uid();
    refunded := true;
  end if;
  update bookings set status = 'cancelled', checked_in = false where id = b.id;
  if b.status = 'booked' then perform promote_waitlist(p_session); end if;
  return case when b.status = 'waitlist' then 'left_waitlist' when refunded then 'refunded' else 'late_cancel' end;
end $$;

-- Demo checkout: adds the pass's credits and records the sale
create or replace function public.buy_package(p_package uuid) returns int
language plpgsql security definer set search_path = public as $$
declare k packages; c int;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into k from packages where id = p_package and active;
  if not found then raise exception 'That pass is not available'; end if;
  if k.intro_only and exists (select 1 from purchases where athlete_id = auth.uid() and package_id is not null) then
    raise exception 'The intro offer is for first-time athletes';
  end if;
  insert into purchases (athlete_id, package_id, item, credits, price_cents) values (auth.uid(), k.id, k.name, k.credits, k.price_cents);
  update profiles set credits = credits + k.credits where id = auth.uid() returning credits into c;
  -- a new credit may let a waitlisted spot go through
  perform promote_waitlist(b.session_id) from bookings b join sessions s on s.id = b.session_id
    where b.athlete_id = auth.uid() and b.status = 'waitlist' and s.starts_at > now();
  select credits into c from profiles where id = auth.uid();
  return c;
end $$;

create or replace function public.review_session(p_session uuid, p_stars int, p_comment text) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  select * into b from bookings where session_id = p_session and athlete_id = auth.uid() and status = 'booked';
  if not found then raise exception 'You can only rate sessions you booked'; end if;
  insert into reviews (booking_id, athlete_id, session_id, stars, comment) values (b.id, auth.uid(), p_session, p_stars, coalesce(p_comment,''))
    on conflict (booking_id) do update set stars = excluded.stars, comment = excluded.comment;
end $$;

-- Coach tools ----------------------------------------------------------
create or replace function public.coach_roster(p_session uuid)
returns table (booking_id uuid, athlete_id uuid, full_name text, athlete_position text, status text, checked_in boolean, credits int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_coach() then raise exception 'Coaches only'; end if;
  return query select b.id, p.id, p.full_name, p.position, b.status, b.checked_in, p.credits
    from bookings b join profiles p on p.id = b.athlete_id
    where b.session_id = p_session and b.status <> 'cancelled'
    order by b.status, b.created_at;
end $$;

create or replace function public.set_checkin(p_booking uuid, p_in boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_coach() then raise exception 'Coaches only'; end if;
  update bookings set checked_in = p_in where id = p_booking and status = 'booked';
end $$;

create or replace function public.coach_add_credits(p_athlete uuid, p_credits int, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_coach() then raise exception 'Coaches only'; end if;
  update profiles set credits = greatest(0, credits + p_credits) where id = p_athlete;
  insert into purchases (athlete_id, item, credits, price_cents, method) values (p_athlete, coalesce(nullif(p_note,''),'Coach adjustment'), p_credits, 0, 'in person');
end $$;

create or replace function public.coach_stats() returns json
language plpgsql stable security definer set search_path = public as $$
declare r json;
begin
  if not is_coach() then raise exception 'Coaches only'; end if;
  select json_build_object(
    'athletes', (select count(*) from profiles where role = 'athlete'),
    'sessions_week', (select count(*) from sessions where starts_at >= date_trunc('week', now()) and starts_at < date_trunc('week', now()) + interval '7 days' and not cancelled),
    'bookings_week', (select count(*) from bookings b join sessions s on s.id = b.session_id where b.status = 'booked' and s.starts_at >= date_trunc('week', now()) and s.starts_at < date_trunc('week', now()) + interval '7 days'),
    'checkins_30', (select count(*) from bookings b join sessions s on s.id = b.session_id where b.checked_in and s.starts_at > now() - interval '30 days'),
    'revenue_month', (select coalesce(sum(price_cents),0) from purchases where created_at >= date_trunc('month', now())),
    'passes_month', (select count(*) from purchases where package_id is not null and created_at >= date_trunc('month', now())),
    'avg_rating', (select round(avg(stars)::numeric,1) from reviews),
    'reviews', (select count(*) from reviews)
  ) into r;
  return r;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.promote_waitlist(uuid) from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
