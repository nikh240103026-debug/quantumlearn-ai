-- ============================================================================
-- Lesson -> curriculum topic links, so the roadmap counts finished lessons.
--
-- Why: topic progress (curriculum_topic_progress) only moved with practice
-- results, so a learner who finished lessons still saw 0% on the roadmap.
-- Topic progress is now worked out when it is read, in one helper
-- (src/lib/curriculum/topic-progress.ts):
--   * a topic with published linked lessons: 50% x the share of those
--     lessons the learner completed (user_progress) + 50% x practice;
--   * a topic with no linked lessons: practice only, as before.
-- Nothing is copied into curriculum_topic_progress, so no backfill.
--
-- What it does:
--   1. Creates lesson_topics (lesson_id, topic_id). Signed-in users can read
--      it; only the service role writes it (the admin lesson editor's API,
--      after the admin check), like the other admin-managed tables.
--   2. Links each lesson to one to three topics, by lesson slug. Lessons that
--      don't exist yet (draft courses whose migration hasn't run) are simply
--      skipped: run this file again after a draft course migration to add
--      its links. Draft lessons are unpublished, and unpublished lessons
--      don't count until they are published.
--
-- Safe to run more than once: "if not exists", "drop policy if exists" and
-- "on conflict do nothing".
-- ============================================================================

begin;

create table if not exists public.lesson_topics (
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  topic_id text not null,
  created_at timestamptz not null default now(),
  primary key (lesson_id, topic_id)
);

create index if not exists lesson_topics_topic_id_idx on public.lesson_topics (topic_id);

alter table public.lesson_topics enable row level security;
revoke all on public.lesson_topics from anon, authenticated;
grant select on public.lesson_topics to authenticated;
grant all on public.lesson_topics to service_role;

drop policy if exists "Signed-in users read lesson topics" on public.lesson_topics;
create policy "Signed-in users read lesson topics"
  on public.lesson_topics
  for select
  to authenticated
  using (true);

-- Lesson slug -> topic. Only topics that exist in curriculum_topics are added.
insert into public.lesson_topics (lesson_id, topic_id)
select l.id, t.id
from (values
  -- Quantum Computing Fundamentals (live course)
  ('what-is-quantum-computing', 'topic-qubits'),
  ('classical-bits-vs-qubits', 'topic-qubits'),
  ('quantum-states-and-superposition', 'topic-qubits'),
  ('quantum-states-and-superposition', 'topic-quantum-mechanics'),
  ('measurement-and-probability', 'topic-probability'),
  ('measurement-and-probability', 'topic-quantum-mechanics'),
  ('the-bloch-sphere', 'topic-qubits'),
  ('the-bloch-sphere', 'topic-complex-numbers'),
  ('quantum-gates', 'topic-quantum-circuits'),
  ('quantum-gates', 'topic-linear-algebra'),
  ('single-qubit-gates', 'topic-quantum-circuits'),
  ('single-qubit-gates', 'topic-linear-algebra'),
  ('multi-qubit-systems', 'topic-qubits'),
  ('multi-qubit-systems', 'topic-linear-algebra'),
  ('entanglement', 'topic-entanglement'),
  ('quantum-circuits', 'topic-quantum-circuits'),

  -- Mathematics for Quantum Computing (draft)
  ('complex-numbers-for-quantum', 'topic-complex-numbers'),
  ('vectors-and-dirac-notation', 'topic-linear-algebra'),
  ('vectors-and-dirac-notation', 'topic-qubits'),
  ('matrices-and-unitary-operators', 'topic-linear-algebra'),
  ('tensor-products', 'topic-linear-algebra'),
  ('probability-for-quantum', 'topic-probability'),
  ('discrete-fourier-transform', 'topic-qft'),
  ('discrete-fourier-transform', 'topic-complex-numbers'),

  -- Quantum Mechanics Foundations (draft)
  ('wave-particle-duality', 'topic-quantum-mechanics'),
  ('schrodinger-equation', 'topic-quantum-mechanics'),
  ('postulates-of-quantum-mechanics', 'topic-quantum-mechanics'),
  ('postulates-of-quantum-mechanics', 'topic-probability'),
  ('spin-and-stern-gerlach', 'topic-quantum-mechanics'),
  ('spin-and-stern-gerlach', 'topic-qubits'),
  ('angular-momentum-and-pauli-matrices', 'topic-quantum-mechanics'),
  ('angular-momentum-and-pauli-matrices', 'topic-linear-algebra'),
  ('two-level-systems', 'topic-qubits'),
  ('two-level-systems', 'topic-quantum-mechanics'),

  -- Quantum Algorithms (draft)
  ('oracles-and-phase-kickback', 'topic-deutsch-jozsa'),
  ('oracles-and-phase-kickback', 'topic-quantum-circuits'),
  ('deutsch-jozsa-algorithm', 'topic-deutsch-jozsa'),
  ('bernstein-vazirani-algorithm', 'topic-deutsch-jozsa'),
  ('grovers-search-algorithm', 'topic-grover'),
  ('quantum-fourier-transform', 'topic-qft'),
  ('quantum-phase-estimation', 'topic-phase-estimation'),
  ('shors-algorithm', 'topic-shor'),
  ('variational-algorithms', 'topic-vqe'),
  ('variational-algorithms', 'topic-qaoa'),
  ('variational-algorithms', 'topic-hybrid-computing'),

  -- Quantum Information & Communication (draft)
  ('density-matrices-and-mixed-states', 'topic-quantum-information'),
  ('quantum-entropy', 'topic-quantum-information'),
  ('no-cloning-theorem', 'topic-quantum-information'),
  ('no-cloning-theorem', 'topic-quantum-cryptography'),
  ('teleportation-and-superdense-coding', 'topic-teleportation'),
  ('teleportation-and-superdense-coding', 'topic-entanglement'),
  ('quantum-key-distribution', 'topic-quantum-cryptography'),
  ('quantum-channels-and-networks', 'topic-quantum-information'),

  -- Quantum Hardware & Physical Systems (draft)
  ('what-makes-a-good-qubit', 'topic-quantum-hardware'),
  ('what-makes-a-good-qubit', 'topic-hardware-constraints'),
  ('superconducting-qubits', 'topic-quantum-hardware'),
  ('trapped-ion-qubits', 'topic-quantum-hardware'),
  ('photonic-quantum-computing', 'topic-quantum-hardware'),
  ('neutral-atom-and-spin-qubits', 'topic-quantum-hardware'),
  ('topological-qubits-and-the-road-ahead', 'topic-quantum-hardware'),
  ('topological-qubits-and-the-road-ahead', 'topic-fault-tolerance'),

  -- Quantum Noise & Error Correction (draft)
  ('noise-and-decoherence', 'topic-quantum-noise'),
  ('bit-flip-and-phase-flip-codes', 'topic-quantum-error-correction'),
  ('shor-and-steane-codes', 'topic-quantum-error-correction'),
  ('stabilizer-formalism', 'topic-quantum-error-correction'),
  ('surface-codes', 'topic-quantum-error-correction'),
  ('surface-codes', 'topic-fault-tolerance'),
  ('fault-tolerance-and-thresholds', 'topic-fault-tolerance'),

  -- Quantum Programming & Advanced Computing (draft)
  ('programming-with-qiskit', 'topic-qiskit'),
  ('programming-with-qiskit', 'topic-quantum-programming'),
  ('programming-with-cirq', 'topic-cirq'),
  ('programming-with-cirq', 'topic-quantum-programming'),
  ('pennylane-and-differentiable-programming', 'topic-pennylane'),
  ('pennylane-and-differentiable-programming', 'topic-quantum-machine-learning'),
  ('pennylane-and-differentiable-programming', 'topic-hybrid-computing'),
  ('compilation-and-transpilation', 'topic-compilation'),
  ('compilation-and-transpilation', 'topic-hardware-constraints'),
  ('simulating-quantum-circuits', 'topic-simulation'),
  ('benchmarking-quantum-computers', 'topic-hardware-execution'),
  ('benchmarking-quantum-computers', 'topic-hardware-constraints')
) as m(lesson_slug, topic_id)
join public.lessons l on l.slug = m.lesson_slug
join public.curriculum_topics t on t.id = m.topic_id
on conflict (lesson_id, topic_id) do nothing;

commit;

-- Check afterwards: each topic's linked lessons, published or not.
--   select t.title as topic, count(*) filter (where l.is_published) as published,
--          count(*) filter (where not l.is_published) as unpublished
--   from lesson_topics lt
--   join lessons l on l.id = lt.lesson_id
--   join curriculum_topics t on t.id = lt.topic_id
--   group by t.module_id, t.order_index, t.title
--   order by t.module_id, t.order_index;
