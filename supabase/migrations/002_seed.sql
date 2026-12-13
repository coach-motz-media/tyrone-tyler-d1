-- Sample content so the demo opens in a working state. Replace with Tyrone's real offering.

insert into public.packages (name, description, credits, price_cents, intro_only, recurring, sort) values
  ('Intro offer', 'First 2 sessions for new athletes', 2, 2900, true, false, 1),
  ('Drop-in', '1 session', 1, 3000, false, false, 2),
  ('5-pack', '5 sessions, good for 60 days', 5, 13500, false, false, 3),
  ('10-pack', '10 sessions, good for 90 days', 10, 25000, false, false, 4),
  ('D1 Unlimited', 'Monthly, auto-renews', 30, 19900, false, true, 5);

insert into public.programs (name, summary, tag, sort, items) values
  ('Off-Season Speed Build', '8 weeks, 3 days a week', 'Speed', 1,
   '["Dynamic warm-up · 10 min","Wall drives · 3×20 s","Sled push · 6×15 yd","Flying 10s · 5 reps","Hip mobility flow · 8 min"]'),
  ('DB Footwork Foundations', '4 weeks, 2 days a week', 'Position', 2,
   '["Backpedal ladder · 4 reps","T-step and drive · 6 reps","W-drill · 4 reps","Hip turn and run · 6 reps","Ball skills · 20 catches"]'),
  ('Combine Prep', '6 weeks, 4 days a week', 'Testing', 3,
   '["40 start reps · 6","Vertical approach jumps · 5","5-10-5 shuttle · 4","Broad jump · 5","Bench endurance · 2 sets"]'),
  ('Game-Day Mindset', 'Daily, 10 minutes', 'Mind', 4,
   '["Box breathing · 4 min","Visualize three plays","Write one focus word","Review last rep you missed","Reset routine · 1 min"]');

insert into public.automations (key, label, detail, enabled, sort) values
  ('reminder', 'Session reminder', '24 hours and 2 hours before', true, 1),
  ('low_credits', 'Low credits', 'When an athlete is down to 1 credit', true, 2),
  ('win_back', 'We miss you', 'After 14 days with no visit', false, 3),
  ('review', 'Rate your session', 'An hour after it ends', true, 4),
  ('birthday', 'Birthday', 'Morning of', false, 5);

-- Three weeks of schedule, Central time, starting the Monday of this week
insert into public.sessions (title, category, starts_at, duration_min, capacity, location, description)
select t.title, t.category,
       ((date_trunc('week', (now() at time zone 'America/Chicago'))::date + d) + t.at) at time zone 'America/Chicago',
       t.len, t.cap, t.loc, t.descr
from generate_series(0, 20) d
cross join (values
  ('Speed & Agility', 'Speed', time '06:00', 60, 10, 'Field house', 'Acceleration, change of direction and top-speed mechanics. Bring flats.', array[1,3,5]),
  ('D1 Strength', 'Strength', time '16:30', 75, 8, 'Weight room', 'Lifts built for athletes: power, strength and durability.', array[1,2,3,4]),
  ('DB / WR Skills', 'Position', time '18:00', 60, 6, 'Turf', 'Footwork, hands and release work, live 1-on-1 reps to finish.', array[2,4]),
  ('Lineman Power', 'Position', time '17:30', 60, 6, 'Turf', 'Get-off, hand fighting and leverage.', array[1,3]),
  ('Mindset & Film', 'Mind', time '19:15', 45, 12, 'Classroom', 'Film breakdown and mental reps: focus, routines, pressure.', array[2,4]),
  ('Recovery & Mobility', 'Recovery', time '10:00', 45, 10, 'Studio', 'Mobility, soft tissue and breathing to bounce back.', array[6]),
  ('Saturday Speed', 'Speed', time '09:00', 75, 12, 'Field house', 'Long speed day with timed reps.', array[6]),
  ('1-on-1 with Tyrone', '1-on-1', time '15:00', 60, 1, 'Field house', 'Private session built around your position and your last test numbers.', array[1,2,3,4,5])
) as t(title, category, at, len, cap, loc, descr, dows)
where extract(isodow from (date_trunc('week', (now() at time zone 'America/Chicago'))::date + d))::int = any(t.dows);

insert into public.announcements (body) values
  ('Saturday speed moves inside if it''s below 20°. Bring flats.');

-- Sample people ---------------------------------------------------------
create or replace function pg_temp.mk_user(p_email text, p_name text, p_pw text) returns uuid
language plpgsql as $$
declare uid uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', p_email,
    crypt(p_pw, gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
    json_build_object('full_name', p_name)::jsonb, now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, json_build_object('sub', uid::text, 'email', p_email)::jsonb, 'email', now(), now(), now());
  return uid;
end $$;

do $$
declare coach uuid; a uuid; i int; s record; n int := 0;
  people text[][] := array[
    ['demo.athlete@ttd1.app','Jaylen Brooks','WR','2027','Valley HS'],
    ['marcus@example.com','Marcus Reed','DB','2028','Dowling Catholic'],
    ['ava@example.com','Ava Thompson','Sprinter','2027','Ankeny Centennial'],
    ['caleb@example.com','Caleb Ortiz','OL','2026','Waukee Northwest'],
    ['devin@example.com','Devin Carter','RB','2028','Johnston'],
    ['noah@example.com','Noah Kim','LB','2027','Urbandale']];
begin
  coach := pg_temp.mk_user('demo.coach@ttd1.app', 'Tyrone Tyler', 'TTD1-demo-coach');
  update public.profiles set role = 'coach', position = 'Head trainer' where id = coach;
  for i in 1..array_length(people,1) loop
    a := pg_temp.mk_user(people[i][1], people[i][2], case when i = 1 then 'TTD1-demo-athlete' else encode(gen_random_bytes(12),'hex') end);
    update public.profiles set position = people[i][3], grad_year = people[i][4]::int, school = people[i][5],
      credits = 4 + i, waiver_signed_at = now() - interval '40 days' where id = a;
    insert into public.purchases (athlete_id, package_id, item, credits, price_cents, created_at)
      select a, id, name, credits, price_cents, now() - (i * 3 || ' days')::interval from public.packages where sort = 2 + (i % 3);
    insert into public.test_results (athlete_id, test, value, unit, lower_is_better, tested_at, logged_by)
      select a, t.test, round((t.base + t.step * k + t.spread * i)::numeric, 2), t.unit, t.low,
             (current_date - ((3 - k) * 30)), coach
      from generate_series(0,3) k
      cross join (values ('40-yard dash', 4.92, -0.07, 0.03, 's', true),
                         ('Vertical jump', 28.0, 1.5, 0.5, 'in', false),
                         ('Pro agility (5-10-5)', 4.61, -0.06, 0.02, 's', true),
                         ('Broad jump', 104, 3, 1, 'in', false)) as t(test, base, step, spread, unit, low);
    -- past visits, checked in
    for s in select id from public.sessions where starts_at < now() and capacity > 1 order by starts_at desc limit 3 offset (i % 2) loop
      insert into public.bookings (session_id, athlete_id, status, checked_in) values (s.id, a, 'booked', true) on conflict do nothing;
    end loop;
    -- upcoming bookings
    for s in select id from public.sessions where starts_at > now() and capacity > 1 order by starts_at limit 2 offset (i % 3) loop
      insert into public.bookings (session_id, athlete_id, status) values (s.id, a, 'booked') on conflict do nothing;
    end loop;
  end loop;
  -- the demo athlete is enrolled in a program with some work done
  insert into public.enrollments (athlete_id, program_id, done)
    select p.id, g.id, '[0,1]' from public.profiles p, public.programs g
    where p.full_name = 'Jaylen Brooks' and g.sort in (1,4);
  insert into public.reviews (booking_id, athlete_id, session_id, stars)
    select b.id, b.athlete_id, b.session_id, 5 from public.bookings b join public.profiles p on p.id = b.athlete_id
    where b.checked_in and p.full_name <> 'Jaylen Brooks' limit 6;
end $$;
