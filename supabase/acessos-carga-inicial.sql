-- ============================================================================
-- Carga inicial da tabela acessos (schema.sql 2.5) — RODA UMA VEZ SÓ
--
-- Para nenhuma conta que já usava o app perder o que estuda quando a
-- liberação por pessoa entrou (19/12/2026). Para cada conta aprovada que
-- não é aprovador:
--   - concurso cujas matérias estão TODAS em perfis.materias_ativas vira
--     acesso 'concurso';
--   - cada matéria de materias_ativas que não veio por esses concursos vira
--     acesso 'materia' (avulsa).
-- Conta com materias_ativas vazio fica sem nada liberado: o administrador
-- libera pela tela Pessoas.
--
-- Lista de concursos copiada de concursos.json em 19/12/2026. Não reexecutar
-- depois que ele começar a mexer na tela Pessoas: devolveria o que ele tirou.
-- ============================================================================
with conc(id, mats) as (
  values
    ('vr-enf-2026', '["enfermagem", "portugues", "sus"]'::jsonb),
    ('caaq-cdm', '["matematica", "portugues"]'::jsonb),
    ('caaq-elt', '["matematica", "portugues"]'::jsonb),
    ('ason', '["fisica", "ingles", "matematica", "portugues"]'::jsonb),
    ('cfaq-moc-mom', '["matematica", "portugues"]'::jsonb),
    ('angra-gcm-2026', '["direito-adm-const", "guarda-municipal", "informatica", "matematica", "portugues", "redacao"]'::jsonb)
),
contas as (
  select p.id, p.materias_ativas
  from public.perfis p
  where p.status = 'aprovado'
    and not exists (select 1 from public.aprovadores a where a.user_id = p.id)
),
por_concurso as (
  select ct.id as conta_id, c.id as alvo, c.mats
  from contas ct join conc c on ct.materias_ativas @> c.mats
),
ins_concursos as (
  insert into public.acessos (conta_id, tipo, alvo, liberado_por)
  select conta_id, 'concurso', alvo, null from por_concurso
  on conflict do nothing
  returning conta_id
)
insert into public.acessos (conta_id, tipo, alvo, liberado_por)
select ct.id, 'materia', m.alvo, null
from contas ct
cross join lateral jsonb_array_elements_text(ct.materias_ativas) as m(alvo)
where not exists (
  select 1 from por_concurso pc
  where pc.conta_id = ct.id and pc.mats ? m.alvo
)
on conflict do nothing;
