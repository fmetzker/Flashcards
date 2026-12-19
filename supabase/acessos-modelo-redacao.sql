-- ============================================================================
-- Modelo de redação virou matéria avulsa (19/12/2026) — RODA UMA VEZ SÓ
-- Quem tinha liberado um concurso com Redação, ou a matéria Redação, ganha
-- também a matéria avulsa nova 'modelo-redacao', para o modelo não sumir.
-- ============================================================================
insert into public.acessos (conta_id, tipo, alvo, liberado_por)
select distinct conta_id, 'materia', 'modelo-redacao', null::uuid
from public.acessos
where (tipo = 'concurso' and alvo = 'angra-gcm-2026')
   or (tipo = 'materia'  and alvo = 'redacao')
on conflict do nothing;
