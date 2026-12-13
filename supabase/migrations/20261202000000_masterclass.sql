-- ============================================================================
-- The QuantumLearn Masterclass: lecture videos, learner progress, the
-- Masterclass pass and its three level certificates.
--
--   * masterclass_videos:   which lectures have a video (YouTube id, chapters).
--                           Everyone can read published rows; only the server
--                           (admin page) writes.
--   * masterclass_progress: quiz and lab results per learner per lecture.
--                           Learners read their own rows; only the server
--                           writes, after grading.
--   * products / orders:    a new kind, 'masterclass', sold like Plus. Nothing
--                           is for sale until an admin puts it on sale.
--   * certificates:         a new kind, 'masterclass'. assessment_id holds the
--                           level ('masterclass-beginner', ...).
--
-- Safe to run more than once. Needs 20261124000000 (certificates) and
-- 20261128000000 (business).
-- ============================================================================

-- ------------------------------------------------------------------ videos --
create table if not exists public.masterclass_videos (
  code text primary key check (code ~ '^L[0-9]{3}$'),
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  duration_seconds integer check (duration_seconds between 1 and 36000),
  -- [{"t": 0, "title": "Intro"}, ...]
  chapters jsonb not null default '[]'::jsonb
    check (jsonb_typeof(chapters) = 'array' and pg_column_size(chapters) <= 20000),
  published boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.masterclass_videos enable row level security;
revoke all on public.masterclass_videos from anon, authenticated;
grant select on public.masterclass_videos to anon, authenticated;
grant all on public.masterclass_videos to service_role;

drop policy if exists "Published Masterclass videos are public" on public.masterclass_videos;
create policy "Published Masterclass videos are public"
  on public.masterclass_videos for select to anon, authenticated
  using (published);

-- ---------------------------------------------------------------- progress --
create table if not exists public.masterclass_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  code text not null check (code ~ '^L[0-9]{3}$'),
  watched_at timestamptz,
  quiz_best integer check (quiz_best >= 0),
  quiz_total integer check (quiz_total > 0),
  quiz_attempts integer not null default 0 check (quiz_attempts >= 0),
  quiz_passed_at timestamptz,
  lab_attempts integer not null default 0 check (lab_attempts >= 0),
  lab_passed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, code)
);

alter table public.masterclass_progress enable row level security;
revoke all on public.masterclass_progress from anon, authenticated;
grant select on public.masterclass_progress to authenticated;
grant all on public.masterclass_progress to service_role;

drop policy if exists "Learners read their Masterclass progress" on public.masterclass_progress;
create policy "Learners read their Masterclass progress"
  on public.masterclass_progress for select to authenticated
  using (user_id = auth.uid());

-- ------------------------------------------------------- products / orders --
-- Replace the kind checks, and the rule that only courses may have no end
-- date (a Masterclass pass may be for life, like a course).
do $$
declare
  c record;
begin
  for c in
    select conrelid::regclass::text as tbl, conname
    from pg_constraint
    where contype = 'c'
      and conrelid in ('public.products'::regclass, 'public.orders'::regclass)
      and (
        pg_get_constraintdef(oid) ilike '%kind = ANY%'
        or pg_get_constraintdef(oid) ilike '%days IS NOT NULL%'
      )
      and pg_get_constraintdef(oid) not ilike '%course_id%'
  loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;
end
$$;

alter table public.products add constraint products_kind_check
  check (kind in ('plus', 'course', 'masterclass'));
alter table public.products add constraint products_plus_days_check
  check (kind <> 'plus' or days is not null);
alter table public.orders add constraint orders_kind_check
  check (kind in ('plus', 'course', 'masterclass'));

-- Buyers, staff and licensed college members.
create or replace function public.has_masterclass(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from orders o
    where o.user_id = p_user_id and o.kind = 'masterclass' and o.status = 'paid'
      and (o.access_until is null or o.access_until > now())
  ) or exists (
    select 1 from profiles f where f.id = p_user_id and f.role in ('admin', 'tutor')
  ) or exists (
    select 1 from organization_members m
    join organizations g on g.id = m.organization_id
    where m.user_id = p_user_id and g.license_until > now()
  );
$$;

revoke all on function public.has_masterclass(uuid) from public, anon, authenticated;
grant execute on function public.has_masterclass(uuid) to service_role;

-- ------------------------------------------------------------ certificates --
alter table public.certificates drop constraint if exists certificates_kind_check;
alter table public.certificates add constraint certificates_kind_check
  check (kind in ('course', 'assessment', 'masterclass'));

create unique index if not exists certificates_user_masterclass_key
  on public.certificates (user_id, assessment_id)
  where kind = 'masterclass' and assessment_id is not null;

-- ------------------------------------------------------------------- touch --
create or replace function public.masterclass_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists masterclass_videos_touch on public.masterclass_videos;
create trigger masterclass_videos_touch
  before insert or update on public.masterclass_videos
  for each row execute function public.masterclass_touch();

drop trigger if exists masterclass_progress_touch on public.masterclass_progress;
create trigger masterclass_progress_touch
  before insert or update on public.masterclass_progress
  for each row execute function public.masterclass_touch();

-- ----------------------------------------------------------- first videos --
-- Module 01 playlist on the QuantumLearn AI channel (PLcmvcMBoU2Ig).
-- Chapters match quantumlearn-youtube/uploads/L00X-youtube.txt.
insert into public.masterclass_videos (code, youtube_id, duration_seconds, chapters)
values
  ('L001', '892tgZos5FQ', 529,
   '[{"t":0,"title":"A new kind of computer"},{"t":50,"title":"Feynman''s problem: simulating nature"},{"t":96,"title":"Where speed-ups are known"},{"t":150,"title":"What a quantum computer is not"},{"t":195,"title":"The NISQ reality"},{"t":246,"title":"Can it break RSA today?"},{"t":297,"title":"First look: the Bell state"},{"t":351,"title":"A glimpse of Shor''s algorithm"},{"t":399,"title":"How this Masterclass works"},{"t":449,"title":"Knowledge check"},{"t":479,"title":"Recap"},{"t":503,"title":"What''s next"}]'::jsonb),
  ('L002', '10pAfVPfIAY', 497,
   '[{"t":0,"title":"Opening the Lab"},{"t":45,"title":"The layout in one look"},{"t":86,"title":"The palette and your first gate"},{"t":142,"title":"Time and editing tools"},{"t":176,"title":"The run bar and the engines"},{"t":213,"title":"Run, outcomes and bit order"},{"t":267,"title":"The State and Bloch tabs"},{"t":301,"title":"Entanglement, Observables, Optimize and Unitary"},{"t":341,"title":"Code, AI tutor and Issues"},{"t":375,"title":"Library, Challenges, Files and Limits"},{"t":421,"title":"Knowledge check"},{"t":448,"title":"Recap"},{"t":471,"title":"What''s next"}]'::jsonb),
  ('L003', '-kq_BS8wQ7Q', 584,
   '[{"t":0,"title":"Bits"},{"t":56,"title":"Logic gates and truth tables"},{"t":107,"title":"AND forgets"},{"t":164,"title":"Landauer''s principle: forgetting costs energy"},{"t":206,"title":"Keep the inputs: reversible XOR"},{"t":264,"title":"The Toffoli gate: a reversible AND"},{"t":323,"title":"X: the quantum NOT"},{"t":362,"title":"Find and inspect the Toffoli gate"},{"t":404,"title":"Toffoli''s truth table, and undoing it"},{"t":466,"title":"Why this matters for quantum computing"},{"t":504,"title":"Knowledge check"},{"t":531,"title":"Recap"},{"t":555,"title":"What''s next"}]'::jsonb),
  ('L004', 'svZEJeHLY-M', 586,
   '[{"t":0,"title":"Numbers with a direction"},{"t":53,"title":"The imaginary unit i"},{"t":100,"title":"The complex plane"},{"t":132,"title":"Adding and subtracting"},{"t":178,"title":"Multiplying"},{"t":245,"title":"Conjugate and modulus"},{"t":306,"title":"Your turn on paper: w = 1 − 2i"},{"t":350,"title":"From complex amplitude to probability"},{"t":411,"title":"A complex amplitude: H then S"},{"t":464,"title":"H, S, H: amplitudes (1 ± i)/2"},{"t":497,"title":"Knowledge check"},{"t":526,"title":"Recap"},{"t":557,"title":"What''s next"}]'::jsonb),
  ('L005', 'MKcv1dLS7Wc', 558,
   '[{"t":0,"title":"Two ways to find a point"},{"t":38,"title":"Modulus and phase"},{"t":94,"title":"Euler''s formula"},{"t":138,"title":"Polar form r·e^{iφ}"},{"t":182,"title":"Multiply lengths, add angles"},{"t":248,"title":"Phase in a quantum amplitude"},{"t":292,"title":"The phase gate P(λ)"},{"t":337,"title":"H then P(π/4)"},{"t":376,"title":"Turn the dial: π/2 and π"},{"t":429,"title":"Global phase vs relative phase: a first look"},{"t":471,"title":"Knowledge check"},{"t":502,"title":"Recap"},{"t":529,"title":"What''s next"}]'::jsonb),
  ('L006', 'zxwqcEC1hdQ', 557,
   '[{"t":0,"title":"A state is a list of numbers"},{"t":47,"title":"Linear combinations"},{"t":93,"title":"|+⟩ and |−⟩ as vectors"},{"t":143,"title":"The norm: a vector''s length"},{"t":196,"title":"The inner product"},{"t":259,"title":"Why conjugate?"},{"t":294,"title":"Inner products give probabilities"},{"t":349,"title":"Orthonormal bases"},{"t":391,"title":"RY and the amplitude table"},{"t":447,"title":"All the way to |1⟩"},{"t":476,"title":"Knowledge check"},{"t":505,"title":"Recap"},{"t":527,"title":"What''s next"}]'::jsonb),
  ('L007', 'hC94HE1Nzs8', 552,
   '[{"t":0,"title":"Gates move vectors"},{"t":47,"title":"The matrix–vector product"},{"t":100,"title":"Columns are where the basis goes"},{"t":142,"title":"The Hadamard matrix"},{"t":186,"title":"The identity"},{"t":223,"title":"Order matters"},{"t":279,"title":"Unitary matrices: U†U = I"},{"t":338,"title":"The Unitary tab for X"},{"t":374,"title":"H in the Unitary tab"},{"t":421,"title":"H then X vs X then H"},{"t":474,"title":"Knowledge check"},{"t":501,"title":"Recap"},{"t":525,"title":"What''s next"}]'::jsonb),
  ('L008', 'Dcl-8-Yi1h4', 562,
   '[{"t":0,"title":"From kets to bras"},{"t":56,"title":"Bra times ket: a number"},{"t":112,"title":"Ket times bra: a matrix"},{"t":172,"title":"Projectors"},{"t":222,"title":"Completeness"},{"t":271,"title":"Probability as ⟨ψ|P|ψ⟩"},{"t":320,"title":"A first look at the density matrix"},{"t":365,"title":"The density matrix of |0⟩"},{"t":404,"title":"The density matrix of |+⟩"},{"t":439,"title":"Same probabilities, different ρ: |−⟩"},{"t":479,"title":"Knowledge check"},{"t":510,"title":"Recap"},{"t":534,"title":"What''s next"}]'::jsonb),
  ('L009', 'ku_1UdK3cYQ', 567,
   '[{"t":0,"title":"Quantum answers are random"},{"t":45,"title":"Probability distributions"},{"t":93,"title":"Expectation values"},{"t":137,"title":"Variance: how spread out"},{"t":181,"title":"Frequencies approach probabilities"},{"t":233,"title":"The error shrinks like 1/√N"},{"t":297,"title":"Comparing two distributions"},{"t":363,"title":"100 shots on H"},{"t":404,"title":"10,000 shots on H"},{"t":441,"title":"Reading results honestly"},{"t":475,"title":"Knowledge check"},{"t":507,"title":"Recap"},{"t":536,"title":"What''s next"}]'::jsonb),
  ('L010', 'JYJTF0snh5c', 540,
   '[{"t":0,"title":"Putting systems together"},{"t":40,"title":"The tensor product of vectors"},{"t":98,"title":"Superpositions multiply out"},{"t":154,"title":"Kets as bit strings, and the bit order"},{"t":209,"title":"The tensor product of matrices"},{"t":260,"title":"Gates act qubit by qubit"},{"t":308,"title":"The Hilbert tower: 2ⁿ"},{"t":355,"title":"X on q1 gives |01⟩"},{"t":387,"title":"Three qubits"},{"t":422,"title":"The limit, and the common mistake"},{"t":461,"title":"Knowledge check"},{"t":489,"title":"Recap"},{"t":513,"title":"What''s next"}]'::jsonb)
on conflict (code) do update
  set youtube_id = excluded.youtube_id,
      duration_seconds = excluded.duration_seconds,
      chapters = excluded.chapters
  -- Only rows left from the first uploads; a video an admin saved since stays.
  where public.masterclass_videos.updated_at < '2026-11-30T00:00:00Z';
