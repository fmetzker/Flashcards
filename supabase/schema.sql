-- ============================================================================
-- Fase 3a — fundação do backend
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e execute. É idempotente:
-- rodar de novo não quebra nada.
--
-- O QUE **NÃO** ESTÁ AQUI, DE PROPÓSITO: as questões, as matérias e os
-- concursos. Eles continuam em banco/*.json e concursos.json, versionados no
-- repositório e conferidos por validar.ps1. São idênticos para todo mundo e
-- nunca variam por usuário — pôr no Postgres seria pagar consulta para ler
-- conteúdo estático e ainda exigir uma tela de administração (isso é a Fase 4).
--
-- Aqui mora só o que é de cada pessoa: conta, preferências e progresso.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. Allowlist de convidados
--
-- O grupo é fechado (família e amigos). Sem isto, qualquer um com a chave anon
-- — que é pública por design e vai dentro do cliente — poderia se cadastrar.
-- ----------------------------------------------------------------------------
create table if not exists public.convidados (
  email        text primary key,
  nome         text,
  convidado_em timestamptz not null default now()
);

alter table public.convidados enable row level security;

-- Nenhuma policy é criada para esta tabela, e isso é intencional: com RLS
-- ligada e zero policies, a API nega tudo. A lista de e-mails do grupo não
-- pode ser enumerável por quem tiver a chave anon. Só o gatilho abaixo lê,
-- e ele roda como security definer.
revoke all on public.convidados from anon, authenticated;


-- Gatilho que barra cadastro de quem não foi convidado.
-- Falha FECHADO: se o e-mail não estiver na lista, o cadastro é recusado.
create or replace function public.exigir_convite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.convidados c
    where lower(c.email) = lower(new.email)
  ) then
    raise exception 'E-mail não convidado: %', new.email
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

-- DESLIGADO: o cadastro deixou de ser fechado. Qualquer pessoa pode criar
-- conta; o controle passou a ser DEPOIS do cadastro, via perfis.status
-- (seção 2.1) — a conta nasce 'pendente' e não enxerga nada até um aprovador
-- liberar. A função e a tabela `convidados` ficam de pé, sem uso, para o caso
-- de você querer voltar ao modelo fechado: basta recriar o gatilho abaixo.
drop trigger if exists exigir_convite on auth.users;


-- ----------------------------------------------------------------------------
-- 2. Perfis
--
-- Uma linha por conta. Tabela única em vez de perfis + preferencias separadas:
-- para 5 a 10 pessoas, separar só multiplica policies para manter certas.
--
-- O que a conta ESTUDA não mora aqui, e isso é decisão, não esquecimento:
-- quais concursos segue, quais matérias avulsas marcou e o progresso de cada
-- cartão vivem no localStorage de cada aparelho (CLAUDE.md, regra 1), e o que
-- chega ao servidor é o LOG de respostas (eventos_resposta), nunca o estado.
-- As colunas daqui são só o que o SERVIDOR precisa saber: quem é a pessoa,
-- se foi aprovada, e os dois campos que o Painel de desempenho depende
-- (seções 2.2 e 2.3).
--
-- Nasceram aqui, e saíram em agosto/2026 por nunca terem sido lidas nem
-- escritas pelo app (ver limpar-colunas-mortas.sql):
--   concurso      — a conta passou a seguir VÁRIOS concursos (E.concursos),
--                   e a escolha nunca foi sincronizada para cá.
--   meta          — a meta deixou de ser configurável: hoje é a soma das
--                   cotas dos blocos (CLAUDE.md, "Meta e progresso do dia").
--   ultimo_backup — do tempo em que o backup era manual, por arquivo.
-- ----------------------------------------------------------------------------
create table if not exists public.perfis (
  id            uuid primary key references auth.users(id) on delete cascade,
  nome          text not null default '',
  atualizado_em timestamptz not null default now()
);

alter table public.perfis enable row level security;

drop policy if exists "perfil próprio: ler"       on public.perfis;
drop policy if exists "perfil próprio: criar"     on public.perfis;
drop policy if exists "perfil próprio: atualizar" on public.perfis;

create policy "perfil próprio: ler"
  on public.perfis for select using (id = auth.uid());
create policy "perfil próprio: criar"
  on public.perfis for insert with check (id = auth.uid());
create policy "perfil próprio: atualizar"
  on public.perfis for update using (id = auth.uid()) with check (id = auth.uid());
-- Sem policy de delete: apagar conta é operação de painel, não de aplicativo.


-- Cria o perfil sozinho quando a conta nasce, para não depender de o cliente
-- lembrar de fazer isso logo depois do cadastro.
-- O e-mail é copiado para cá porque auth.users não é legível pela API, e a
-- tela de aprovação precisa mostrar QUEM está pedindo acesso. Não vaza nada:
-- a RLS de perfis só deixa ver a própria linha, ou todas se for aprovador.
create or replace function public.criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.perfis (id, nome, email)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'nome', ''), split_part(new.email, '@', 1)),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists criar_perfil on auth.users;
create trigger criar_perfil
  after insert on auth.users
  for each row execute function public.criar_perfil();


-- ----------------------------------------------------------------------------
-- 2.1 Aprovação de contas
--
-- O cadastro é aberto (o gatilho exigir_convite foi desligado na seção 1),
-- mas a conta nasce 'pendente' e não enxerga NADA até um aprovador liberar.
-- O portão fica no servidor, não na tela: cada tabela de dados exige
-- conta_aprovada() na policy. Esconder o botão no app não protegeria nada.
--
-- Precisa vir ANTES das seções 3, 4 e 8: as policies de lá chamam
-- conta_aprovada(), e o Postgres exige que a função já exista na hora de
-- criar a policy. Mesma lição que a seção 7.1 aprendeu com sou_revisor().
-- ----------------------------------------------------------------------------

-- e-mail para a tela de aprovação (ver comentário em criar_perfil, acima)
alter table public.perfis add column if not exists email text;

-- Guardado assim, em bloco, e não com um simples "add column ... default":
-- adicionar a coluna preenche TODAS as linhas existentes com 'pendente', o
-- que trancaria pra fora quem já usava o app. O backfill para 'aprovado'
-- precisa rodar junto, e só na primeira vez — este arquivo é idempotente e
-- feito para ser reexecutado, e um update solto aprovaria, a cada execução,
-- todo mundo que estivesse esperando na fila naquele momento.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'perfis' and column_name = 'status'
  ) then
    alter table public.perfis
      add column status text not null default 'pendente'
        check (status in ('pendente','aprovado','rejeitado')),
      add column aprovado_por uuid references auth.users(id),
      add column aprovado_em  timestamptz;
    -- quem já tinha conta antes desta mudança entrou quando o cadastro era
    -- fechado por convite: já estava autorizado, não faz sentido barrar agora
    update public.perfis set status = 'aprovado';
  end if;
end $$;

-- backfill de e-mail para as contas criadas antes desta coluna existir
update public.perfis p
   set email = u.email
  from auth.users u
 where u.id = p.id and p.email is null;

create index if not exists perfis_por_status on public.perfis (status, atualizado_em);


-- Quem pode aprovar contas. Mesmo desenho de `revisores`: RLS ligada, zero
-- policies, revoke all — ninguém lê a lista pela API, nem as policies que
-- dependem dela (por isso sou_aprovador() é security definer).
create table if not exists public.aprovadores (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now()
);

alter table public.aprovadores enable row level security;
revoke all on public.aprovadores from anon, authenticated;

create or replace function public.sou_aprovador()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (select 1 from public.aprovadores where user_id = auth.uid());
$$;

grant execute on function public.sou_aprovador() to authenticated;

-- "Minha conta já foi liberada?" — security definer pelo mesmo motivo de
-- sou_revisor(): uma policy que consultasse perfis direto rodaria com o
-- privilégio de quem está consultando e cairia na RLS da própria perfis,
-- criando recursão. Aqui a função lê com privilégio elevado e devolve só um
-- booleano.
create or replace function public.conta_aprovada()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.perfis where id = auth.uid() and status = 'aprovado'
  );
$$;

grant execute on function public.conta_aprovada() to authenticated;


-- Só aprovador muda status — e a assinatura de quem decidiu vem do servidor.
-- Sem isto, qualquer pessoa poderia se auto-aprovar com um PATCH direto na
-- API: a policy "perfil próprio: atualizar" existe justamente para deixar a
-- pessoa editar o próprio perfil (nome, meta), e status mora na mesma linha.
create or replace function public.proteger_status_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    if not public.sou_aprovador() then
      raise exception 'Só um aprovador pode mudar o status de uma conta'
        using errcode = 'insufficient_privilege';
    end if;
    new.aprovado_por := auth.uid();
    new.aprovado_em  := now();
  end if;
  -- e-mail é identidade, não campo editável: é por ele que o aprovador
  -- reconhece quem está pedindo acesso, então não pode ser forjado pelo
  -- cliente. Só congela quando já tem valor — senão bloquearia o próprio
  -- backfill das contas criadas antes desta coluna existir (acima), que
  -- preenche justamente de null para o e-mail de verdade.
  if old.email is not null then new.email := old.email; end if;
  -- apelido do ranking: só o administrador muda (pedido do Francisco, 27/12:
  -- "Remova a opção de alterar o nome no ranking e deixe apenas para mim no
  -- painel de administração"). auth.uid() nulo = SQL do próprio painel (como
  -- o backfill da seção 2.8), que pode.
  if new.ranking_apelido is distinct from old.ranking_apelido
     and auth.uid() is not null and not public.sou_aprovador() then
    raise exception 'Só o administrador muda o apelido do ranking'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

drop trigger if exists proteger_status_perfil on public.perfis;
create trigger proteger_status_perfil
  before update on public.perfis
  for each row execute function public.proteger_status_perfil();


-- policies de perfis para o aprovador (as do próprio dono ficam na seção 2)
drop policy if exists "aprovador: ver todos" on public.perfis;
drop policy if exists "aprovador: decidir"   on public.perfis;

create policy "aprovador: ver todos"
  on public.perfis for select using (public.sou_aprovador());
create policy "aprovador: decidir"
  on public.perfis for update using (public.sou_aprovador()) with check (public.sou_aprovador());

-- Recriada aqui, e não na seção 2, porque cita a coluna `status` — que só
-- passa a existir logo acima. Na prática quem cria a linha é o gatilho
-- criar_perfil (security definer, ignora RLS); esta policy é a rede de
-- segurança para o caso de alguém tentar inserir o próprio perfil pela API
-- já nascendo aprovado.
drop policy if exists "perfil próprio: criar" on public.perfis;
create policy "perfil próprio: criar"
  on public.perfis for insert with check (id = auth.uid() and status = 'pendente');


-- ----------------------------------------------------------------------------
-- 2.2 Matérias ativas — Painel de desempenho
--
-- Quais matérias esta conta estuda AGORA: materiasInscritas() no cliente
-- (união das matérias dos concursos inscritos + matérias avulsas marcadas),
-- sincronizado sempre que muda (sincronizarMateriasAtivas() em index.html).
--
-- eventos_resposta é append-only e nunca esquece matéria abandonada: sem
-- isto, o Painel de desempenho não tinha como distinguir "revisão atrasada
-- de verdade" de "cartão de matéria que a conta nem estuda mais" — essa
-- distinção só existia no localStorage de cada aparelho. Escrita já cai na
-- policy "perfil próprio: atualizar" (seção 2) — não precisa de policy
-- nova, só a coluna.
-- ----------------------------------------------------------------------------
alter table public.perfis add column if not exists materias_ativas jsonb not null default '[]'::jsonb;


-- ----------------------------------------------------------------------------
-- 2.3 Marco de reset de progresso — Painel de desempenho
--
-- Instante do último zerar() da conta (null = nunca zerou). eventos_resposta
-- é append-only: o reset limpa o `E` do aparelho, mas NÃO tem como apagar o
-- log aqui (sem policy de update/delete, seção 3 — e um delete apagaria o
-- histórico de todos os aparelhos da conta, não só de quem clicou).
--
-- Este marco é o que faz "zerei meu progresso" valer para a conta inteira, e
-- não só para a tela do aparelho que zerou: o painel e resumo_desempenho
-- (abaixo) ignoram todo evento anterior a ele. Sem isso, uma conta que zerou
-- via 0 atrasadas na própria tela Estatísticas (lê o `E` local, zerado) e 74
-- no painel (lê o servidor, intacto) — dois números certos respondendo a
-- perguntas diferentes, sem nada dizendo qual valia.
--
-- Escrita cai na policy "perfil próprio: atualizar" (seção 2) — não precisa
-- de policy nova. Sincronizado por sincronizarMateriasAtivas() (index.html),
-- junto de materias_ativas.
-- ----------------------------------------------------------------------------
alter table public.perfis add column if not exists progresso_zerado_em timestamptz;


-- ----------------------------------------------------------------------------
-- 2.4 Marcos de reset POR MATÉRIA — Painel de desempenho
--
-- `{"manutencao-mecanica": "2026-09-03T09:12:00.000Z", ...}` — instante do
-- último zerarMateria() de cada matéria (index.html). Mesma ideia do
-- progresso_zerado_em (2.3), um nível mais fino: lá o corte vale para a conta
-- inteira, aqui vale só para os cartões daquela matéria.
--
-- Por que precisa existir: zerarMateria() nasceu só local (apaga as entradas
-- de E.cartoes daquele aparelho e pronto). eventos_resposta é append-only, e
-- sem marco nenhum aqui o painel continuava derivando do log e contando como
-- ATRASADO um cartão que a pessoa zerou de propósito — 8 no painel contra 3
-- na tela Estatísticas da mesma conta, o mesmo tipo de descompasso que o
-- progresso_zerado_em resolveu para o reset geral (HISTORICO.md).
--
-- Corte por INSTANTE, não delete: o log fica inteiro. Um evento daquela
-- matéria anterior ao marco não conta mais; um POSTERIOR conta normalmente —
-- é isso que faz o número voltar a crescer sozinho quando a pessoa recomeça a
-- estudar a matéria, em vez de congelar.
--
-- Escrita cai na policy "perfil próprio: atualizar" (seção 2) — não precisa
-- de policy nova, e o gatilho proteger_status_perfil só congela status/email.
-- Sincronizado por sincronizarMateriasAtivas() (index.html), junto de
-- materias_ativas e progresso_zerado_em.
-- ----------------------------------------------------------------------------
alter table public.perfis add column if not exists materias_zeradas jsonb not null default '{}'::jsonb;


-- ----------------------------------------------------------------------------
-- 2.5 Acesso por pessoa — o que cada conta pode ver (19/12/2026)
--
-- Pedido do Francisco: cadastro com nome, e ele, como administrador, libera
-- concursos inteiros e matérias avulsas para quem quiser, em vez de toda
-- conta ver tudo. Uma linha por item liberado. tipo 'concurso' = id de
-- concursos.json (traz todas as matérias dele); tipo 'materia' = id de
-- banco/materias.json, seguida como avulsa.
--
-- Corte de TELA, escolhido por ele ("Coloca o 1"): o app só mostra e só
-- segue o que está aqui (receberAcesso/concursosLiberados, motor.js), mas as
-- questões continuam em banco/*.json, num repositório público — quem souber
-- o endereço lê. Bloqueio de verdade exigiria servir as questões por aqui,
-- com RLS que olhe esta tabela.
--
-- Quem é aprovador (sou_aprovador) vê tudo no app e é quem escreve aqui, pela
-- tela Pessoas. A própria conta só lê as suas linhas. Apagar perfil apaga as
-- linhas junto (on delete cascade).
-- ----------------------------------------------------------------------------
create table if not exists public.acessos (
  conta_id     uuid not null references public.perfis(id) on delete cascade,
  tipo         text not null check (tipo in ('concurso', 'materia')),
  alvo         text not null check (alvo <> ''),
  liberado_por uuid default auth.uid(),
  liberado_em  timestamptz not null default now(),
  primary key (conta_id, tipo, alvo)
);

alter table public.acessos enable row level security;
revoke all on public.acessos from anon, authenticated;
grant select, insert, delete on public.acessos to authenticated;

drop policy if exists "acesso próprio: ler"  on public.acessos;
drop policy if exists "aprovador: ver"       on public.acessos;
drop policy if exists "aprovador: liberar"   on public.acessos;
drop policy if exists "aprovador: tirar"     on public.acessos;

create policy "acesso próprio: ler"
  on public.acessos for select using (conta_id = auth.uid());
create policy "aprovador: ver"
  on public.acessos for select using (public.sou_aprovador());
-- liberado_por = quem está logado: o cliente não assina por outra pessoa
create policy "aprovador: liberar"
  on public.acessos for insert
  with check (public.sou_aprovador() and liberado_por = auth.uid());
create policy "aprovador: tirar"
  on public.acessos for delete using (public.sou_aprovador());

-- O nome da pessoa (perfis.nome) o aprovador já podia mudar pela policy
-- "aprovador: decidir" (seção 2.1); o cadastro manda o nome em user_metadata
-- e criar_perfil copia. Nada novo aqui para isso.
--
-- Carga inicial (as contas que já existiam liberadas pelo que estudavam) NÃO
-- mora aqui: este arquivo é reexecutável, e refazer a carga devolveria a
-- pessoa o que ele tirou. Ficou em supabase/acessos-carga-inicial.sql, que
-- roda uma vez só.


-- ----------------------------------------------------------------------------
-- 2.6 Excluir conta pela tela Pessoas (19/12/2026)
--
-- Pedido do Francisco: "Quero que tenha a opção de excluir alguma conta. Com
-- confirmação." A confirmação é na tela (excluirConta, index.html); quem
-- decide se pode é esta function:
--   - só aprovador (sou_aprovador);
--   - nunca a própria conta, nem a de outro aprovador (para o app não ficar
--     sem ninguém que aprove).
-- Apagar de auth.users leva em cascata perfis, acessos, eventos_resposta,
-- simulados, propostas, reportes e correcoes da pessoa — todo o histórico.
-- Antes, solta as colunas que só ASSINAM decisões dela (aprovado_por,
-- revisado_por, resolvido_por): são "no action", e travariam o delete se a
-- pessoa tivesse revisado algo.
-- ----------------------------------------------------------------------------
create or replace function public.excluir_conta(conta uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.sou_aprovador() then
    raise exception 'Só quem administra pode excluir contas'
      using errcode = 'insufficient_privilege';
  end if;
  if conta = auth.uid() then
    raise exception 'Não dá para excluir a própria conta por aqui';
  end if;
  if exists (select 1 from public.aprovadores where user_id = conta) then
    raise exception 'Esta conta é de administrador e não pode ser excluída por aqui';
  end if;
  if not exists (select 1 from auth.users where id = conta) then
    raise exception 'Conta não encontrada';
  end if;

  update public.perfis    set aprovado_por  = null where aprovado_por  = conta;
  update public.propostas set revisado_por  = null where revisado_por  = conta;
  update public.reportes  set resolvido_por = null where resolvido_por = conta;
  update public.correcoes set revisado_por  = null where revisado_por  = conta;

  delete from auth.users where id = conta;
end;
$$;

revoke all on function public.excluir_conta(uuid) from public, anon;
grant execute on function public.excluir_conta(uuid) to authenticated;


-- ----------------------------------------------------------------------------
-- 2.7 Escolhas do cronograma (19/12/2026)
--
-- O cronograma (index.html/motor.js, cronCfg) guarda as escolhas da pessoa:
-- data alvo, dias antes da prova sem cartão novo, quantas questões aguenta
-- por dia, dias sem estudo, corte por matéria e tópicos desligados. Ficam
-- aqui só para não se perderem ao reinstalar o app ou trocar de aparelho:
-- vale o mais novo (campo `atualizado` dentro do json). A própria pessoa
-- grava (policy de update do dono, seção 2); o gatilho proteger_status_perfil
-- não olha esta coluna. Sem a coluna o app segue funcionando só com o
-- aparelho (o PATCH falha sozinho, em separado).
-- ----------------------------------------------------------------------------
alter table public.perfis add column if not exists cronograma jsonb;


-- ----------------------------------------------------------------------------
-- 2.8 Ranking (23/12/2026)
--
-- Pedido do Francisco: "Gostaria de criar um ranking no app. Me ajude a fazer
-- de uma forma justa"; ele escolheu o domínio das Estatísticas, e depois:
-- "As questões com atraso igual ou superior a 7 dias não contam no ranking" e
-- "Todos aparecem, coloca apelido na criação da conta. Para quem já criou,
-- copia do nome"; e: "Gostaria que convertesse em pontos e desse o número.
-- Pessoas cadastradas em cursos diferentes deveriam poder concorrer no ranking
-- por quantidade de pontos. Oculte o curso que a pessoa estuda"; "Os pontos
-- devem ser vinculados as questões, não ao curso"; "Só entra na
-- classificação quem tem algum ponto, mesmo que inativo por estar em atraso".
-- Os pontos são calculados no aparelho (notaRanking, motor.js: soma de
-- caixa-1, de 0 a 7, sobre toda questão com progresso que ainda existe no
-- banco, com a revisão atrasada 7 dias ou mais valendo 0), porque o progresso
-- de cada cartão vive no aparelho (seção 2). O aparelho manda junto
-- ranking_vence ({"AAAA-MM-DD": pontos}: em que dia cada ponto deixa de
-- valer, vencimento + 7 dias), e pontos_hoje() desconta o que já venceu:
-- quem parou de abrir o app perde os pontos no dia certo. O aparelho grava pela
-- policy de update do dono (seção 2); o gatilho proteger_status_perfil não
-- olha estas colunas.
--
-- Quem lê é a função ranking(), e não uma policy de select: ela devolve só
-- apelido, pontos e dias sem estudar, nunca nome, e-mail, curso ou id de
-- outra conta. Aparece só quem tem algum ponto hoje ("só quero que não
-- apareça quem não tem nenhum ponto"); a própria linha volta sempre, para o
-- app saber o apelido e a situação de quem chama. plpgsql de propósito: o corpo só é
-- conferido ao rodar, e eventos_resposta nasce na seção 3, abaixo.
-- ----------------------------------------------------------------------------
alter table public.perfis add column if not exists ranking_apelido text;
alter table public.perfis add column if not exists ranking_em      timestamptz;

alter table public.perfis drop constraint if exists perfis_ranking_apelido_tamanho;
alter table public.perfis add constraint perfis_ranking_apelido_tamanho
  check (ranking_apelido is null or char_length(ranking_apelido) <= 20);   -- APELIDO_MAX no motor.js
alter table public.perfis add column if not exists ranking_pontos  integer;
alter table public.perfis add column if not exists ranking_vence   jsonb;
alter table public.perfis drop constraint if exists perfis_ranking_pontos_faixa;
alter table public.perfis add constraint perfis_ranking_pontos_faixa
  check (ranking_pontos is null or ranking_pontos >= 0);
alter table public.perfis drop constraint if exists perfis_ranking_vence_objeto;
alter table public.perfis add constraint perfis_ranking_vence_objeto
  check (ranking_vence is null or jsonb_typeof(ranking_vence) = 'object');
-- a primeira versão (v364) guardava porcentagem e curso
alter table public.perfis drop column if exists ranking_pct;
alter table public.perfis drop column if exists ranking_curso;

-- Apelido a partir de um nome: até 20 letras, cortando no fim de uma palavra.
create or replace function public.apelido_do_nome(nome text)
returns text
language sql
immutable
set search_path = public
as $$
  select nullif(case
    when char_length(btrim(regexp_replace(coalesce(nome, ''), '\s+', ' ', 'g'))) <= 20
      then btrim(regexp_replace(coalesce(nome, ''), '\s+', ' ', 'g'))
    else coalesce(nullif(btrim(regexp_replace(left(btrim(regexp_replace(nome, '\s+', ' ', 'g')), 21), '\s+\S*$', '')), ''),
                  left(btrim(nome), 20))
  end, '');
$$;

-- Contas que já existiam: o apelido sai do nome. Quem tem como nome o começo
-- do próprio e-mail (contas antigas, ou cadastro sem nome) fica sem apelido,
-- para o e-mail não aparecer no ranking; o app pede um apelido a essas.
update public.perfis
   set ranking_apelido = public.apelido_do_nome(nome)
 where ranking_apelido is null
   and btrim(coalesce(nome, '')) <> ''
   and (email is null or btrim(nome) <> split_part(email, '@', 1));

-- Conta nova: o cadastro manda o apelido em user_metadata, junto do nome.
create or replace function public.criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.perfis (id, nome, email, ranking_apelido)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'nome', ''), split_part(new.email, '@', 1)),
    new.email,
    coalesce(public.apelido_do_nome(new.raw_user_meta_data->>'apelido'),
             public.apelido_do_nome(new.raw_user_meta_data->>'nome'))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- pontos que ainda valem hoje (horário de Brasília): os mandados pelo aparelho
-- menos os que já venceram. Chave que não é data é ignorada.
create or replace function public.pontos_hoje(pontos integer, vence jsonb)
returns integer
language sql
stable
set search_path = public
as $$
  select case when pontos is null then null else greatest(0, pontos - coalesce((
    select sum(case when v.value ~ '^[0-9]+$' then v.value::integer else 0 end)
    from jsonb_each_text(coalesce(vence, '{}'::jsonb)) v
    where v.key ~ '^\d{4}-\d{2}-\d{2}$'
      and v.key::date <= (now() at time zone 'America/Sao_Paulo')::date), 0))::integer end;
$$;
-- só a função ranking() usa (ela roda como dona); ninguém chama pela API
revoke all on function public.pontos_hoje(integer, jsonb) from public, anon, authenticated;

-- Virada do dia (27/12, v377; pedido do Francisco: "O ranking leva em
-- consideração mudança de dia 00:00 no horário de brasilia" e "Aparece em
-- verde ou vermelho do lado dos pontos o quanto o ranking mudou desde a virada
-- do dia anterior"). Sem agendador: no primeiro update do dia de uma conta, o
-- gatilho guarda o que a linha VELHA valia à meia-noite (pontos_no_dia). Quem
-- não mudou desde a meia-noite vale à meia-noite o mesmo que agora, porque os
-- pontos só vencem na troca de data. O gatilho ignora o que o cliente mandar
-- nessas colunas (a policy de update do dono deixa escrever a linha toda).
alter table public.perfis add column if not exists ranking_virada_dia    date;
alter table public.perfis add column if not exists ranking_virada_pontos integer;

create or replace function public.pontos_no_dia(pontos integer, vence jsonb, dia date)
returns integer
language sql
immutable
set search_path = public
as $$
  select case when pontos is null then null else greatest(0, pontos - coalesce((
    select sum(case when v.value ~ '^[0-9]+$' then v.value::integer else 0 end)
    from jsonb_each_text(coalesce(vence, '{}'::jsonb)) v
    where v.key ~ '^\d{4}-\d{2}-\d{2}$'
      and v.key::date <= dia), 0))::integer end;
$$;
revoke all on function public.pontos_no_dia(integer, jsonb, date) from public, anon, authenticated;

create or replace function public.ranking_virada_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if old.ranking_virada_dia is null or old.ranking_virada_dia < hoje then
    new.ranking_virada_dia    := hoje;
    new.ranking_virada_pontos := public.pontos_no_dia(old.ranking_pontos, old.ranking_vence, hoje);
  else
    new.ranking_virada_dia    := old.ranking_virada_dia;
    new.ranking_virada_pontos := old.ranking_virada_pontos;
  end if;
  return new;
end;
$$;
revoke all on function public.ranking_virada_perfil() from public, anon, authenticated;

drop trigger if exists ranking_virada_perfil on public.perfis;
create trigger ranking_virada_perfil
  before update on public.perfis
  for each row execute function public.ranking_virada_perfil();

-- var_pontos = pontos agora − pontos na virada; var_posicao = posição na
-- virada − posição agora (positivo = subiu; nula se não estava classificada).
drop function if exists public.ranking();
create function public.ranking()
returns table (posicao integer, apelido text, pontos integer, eu boolean, dias_sem_estudar integer,
               var_pontos integer, var_posicao integer)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not public.conta_aprovada() then
    return;
  end if;
  return query
    with base as (
      select p.id, nullif(btrim(p.ranking_apelido), '') as apelido,
             public.pontos_hoje(p.ranking_pontos, p.ranking_vence) as pts,
             case when p.ranking_virada_dia = hoje then p.ranking_virada_pontos
                  else public.pontos_hoje(p.ranking_pontos, p.ranking_vence) end as pts_virada,
             (select max(e.ts) from public.eventos_resposta e where e.usuario_id = p.id) as ultimo
      from public.perfis p
      where p.status = 'aprovado'
    ), marcada as (
      select b.*, coalesce(b.pts, 0) > 0 as classificada, coalesce(b.pts_virada, 0) > 0 as classificada_virada
      from base b
    ), posicoes as (
      select m.*,
             case when m.classificada then rank() over (partition by m.classificada order by m.pts desc) end as pos_agora,
             case when m.classificada_virada then rank() over (partition by m.classificada_virada order by m.pts_virada desc) end as pos_virada
      from marcada m
    )
    select x.pos_agora::integer,
           x.apelido,
           x.pts,
           x.id = auth.uid(),
           case when x.ultimo is null then null
                else ((now() at time zone 'America/Sao_Paulo')::date - (x.ultimo at time zone 'America/Sao_Paulo')::date)::integer end,
           (coalesce(x.pts, 0) - coalesce(x.pts_virada, 0))::integer,
           (x.pos_virada - x.pos_agora)::integer
    from posicoes x
    where x.classificada or x.id = auth.uid()
    order by x.classificada desc, x.pts desc nulls last, x.ultimo desc nulls last, x.apelido;
end;
$$;

revoke all on function public.ranking() from public, anon;
grant execute on function public.ranking() to authenticated;



-- ----------------------------------------------------------------------------
-- 3. Eventos de resposta — o log append-only
--
-- Cada resposta vira um evento. Duas decisões que valem explicação:
--
-- `id` é gerado no CLIENTE (uuid). É isso que torna o envio idempotente: se a
-- rede cair no meio e o app reenviar, o insert colide na chave primária em vez
-- de duplicar a resposta.
--
-- `caixa_depois` e `prox` são GRAVADOS, não recalculados. O motor Leitner tem
-- teto dinâmico — proximaData() depende de diasAte(), que muda todo dia. Um
-- "replay" do log daqui a duas semanas produziria um prox diferente do que foi
-- calculado na hora da resposta. Com o resultado gravado no evento, derivar o
-- estado vira "pegar o evento mais recente de cada questão": fiel e simples.
-- ----------------------------------------------------------------------------
create table if not exists public.eventos_resposta (
  id           uuid primary key,
  usuario_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  questao_id   text not null check (questao_id ~ '^[0-9a-f]{10}$'),  -- regra 5 do CLAUDE.md
  ts           timestamptz not null,        -- quando a pessoa respondeu (relógio do aparelho)
  resultado    text not null check (resultado in ('sabia','chutei','errei')),
  caixa_depois smallint not null check (caixa_depois between 1 and 8),
  prox         date not null,
  criado_em    timestamptz not null default now()  -- relógio do servidor: cursor do pull
);

-- pull incremental: "me dê o que chegou depois deste instante"
create index if not exists eventos_por_usuario_tempo
  on public.eventos_resposta (usuario_id, criado_em);
-- estado atual: o evento mais recente de cada questão
create index if not exists eventos_por_questao
  on public.eventos_resposta (usuario_id, questao_id, ts desc);

alter table public.eventos_resposta enable row level security;

drop policy if exists "eventos próprios: ler"   on public.eventos_resposta;
drop policy if exists "eventos próprios: criar" on public.eventos_resposta;

-- conta_aprovada() (seção 2.1): conta pendente não lê nem grava nada. É aqui
-- que a aprovação vira portão de verdade — no servidor, não na tela.
create policy "eventos próprios: ler"
  on public.eventos_resposta for select using (usuario_id = auth.uid() and public.conta_aprovada());
create policy "eventos próprios: criar"
  on public.eventos_resposta for insert with check (usuario_id = auth.uid() and public.conta_aprovada());
-- Sem policy de update nem de delete, de propósito: é a AUSÊNCIA delas que
-- torna o log append-only de verdade, no banco, e não só por convenção do app.

-- Painel de desempenho dos alunos: aprovador lê o log de QUALQUER conta, não
-- só o próprio — é o que permite reconstruir o estado de cada aluno (replay
-- do log, mesma lógica de aplicarEventoRemoto() no cliente) sem um blob de
-- estado por conta no servidor. Mesmo molde de "aprovador: ver todos" em
-- perfis (seção 2.1): papel já existente, RLS de policy extra, sem tabela
-- nova. RLS é permissiva por padrão dentro do mesmo comando (select) — esta
-- policy só ACRESCENTA quem mais pode ler, nunca tira o que "eventos
-- próprios: ler" já garante para o dono da conta.
drop policy if exists "eventos: aprovador lê tudo" on public.eventos_resposta;
create policy "eventos: aprovador lê tudo"
  on public.eventos_resposta for select using (public.sou_aprovador());

-- 3.1 Leitner de 8 caixas (eram 5) — index.html:CAIXA_MAX é a outra metade
-- desta constante; os dois lados têm de concordar, e nada os liga automa-
-- ticamente. `create table if not exists`, acima, não altera uma constraint
-- que já existe num banco publicado — precisa deste ALTER explícito, e ele
-- roda de novo sem erro a cada reexecução do arquivo (mesmo nome de sempre
-- para o check sem nome: <tabela>_<coluna>_check).
alter table public.eventos_resposta
  drop constraint if exists eventos_resposta_caixa_depois_check;
alter table public.eventos_resposta
  add constraint eventos_resposta_caixa_depois_check check (caixa_depois between 1 and 8);


-- ----------------------------------------------------------------------------
-- 4. Simulados
--
-- Histórico de simulados. Hoje vive num array local e se perde se o aparelho
-- morrer; é progresso de verdade e merece sincronizar.
-- ----------------------------------------------------------------------------
create table if not exists public.simulados (
  id         uuid primary key,
  usuario_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data       date not null,
  acertos    smallint not null check (acertos >= 0),
  total      smallint not null check (total > 0),
  concurso   text,
  criado_em  timestamptz not null default now()
);

create index if not exists simulados_por_usuario
  on public.simulados (usuario_id, data desc);

alter table public.simulados enable row level security;

drop policy if exists "simulados próprios: ler"   on public.simulados;
drop policy if exists "simulados próprios: criar" on public.simulados;

create policy "simulados próprios: ler"
  on public.simulados for select using (usuario_id = auth.uid() and public.conta_aprovada());
create policy "simulados próprios: criar"
  on public.simulados for insert with check (usuario_id = auth.uid() and public.conta_aprovada());

-- Painel de desempenho — mesmo motivo e mesmo molde da policy equivalente em
-- eventos_resposta (seção 3), logo acima.
drop policy if exists "simulados: aprovador lê tudo" on public.simulados;
create policy "simulados: aprovador lê tudo"
  on public.simulados for select using (public.sou_aprovador());


-- ----------------------------------------------------------------------------
-- 5. Estado derivado
--
-- Documenta em SQL a regra de derivação: o estado de um cartão é o evento mais
-- recente daquela questão.
--
-- ATENÇÃO ao `security_invoker = true`: sem isso, uma view roda com as
-- permissões de quem a criou (postgres) e IGNORA a RLS da tabela de baixo —
-- ou seja, vazaria o progresso de todo mundo para qualquer pessoa logada.
-- Não remover. Com ele, esta view respeita a RLS de eventos_resposta (seção
-- 3) automaticamente — inclusive a policy "eventos: aprovador lê tudo": um
-- aprovador que consultar estado_cartao já recebe o de qualquer conta, sem
-- a view precisar saber nada sobre papel nenhum.
-- ----------------------------------------------------------------------------
create or replace view public.estado_cartao
with (security_invoker = true) as
select distinct on (usuario_id, questao_id)
  usuario_id,
  questao_id,
  resultado,
  caixa_depois as caixa,
  prox,
  ts
from public.eventos_resposta
order by usuario_id, questao_id, ts desc, id desc;


-- ----------------------------------------------------------------------------
-- 5.1 Resumo agregado por conta — Painel de desempenho
--
-- Acurácia geral e última atividade dependem do histórico INTEIRO (meses ou
-- anos de eventos), não só de uma janela recente — somar isso no cliente
-- puxando cada evento pra sempre seria pesado à toa quando o Postgres já
-- faz a soma na consulta. `hoje`/`últimos 7 dias`, ao contrário, são janela
-- pequena e não entram aqui: pintarPainel() (index.html) busca eventos
-- recentes direto e agrega no cliente, sem precisar de view pra isso.
--
-- security_invoker = true, mesmo motivo de estado_cartao: herda a RLS de
-- eventos_resposta sem repetir a regra de quem pode ver o quê — aprovador
-- lê a linha de qualquer conta, conta comum só a própria.
--
-- O join com perfis aplica o corte de progresso_zerado_em (seção 2.3): o
-- agregado ignora tudo que veio antes do último zerar() daquela conta. É o
-- único lugar onde esse corte PRECISA ser feito em SQL — o painel filtra os
-- outros números no cliente (tem o `ts` de cada linha em mãos), mas uma
-- soma agregada já chega pronta, sem como descontar depois.
-- ----------------------------------------------------------------------------
create or replace view public.resumo_desempenho
with (security_invoker = true) as
select
  e.usuario_id,
  count(*) as respostas_total,
  count(*) filter (where e.resultado = 'sabia') as acertos_total,
  max(e.criado_em) as ultima_atividade
from public.eventos_resposta e
join public.perfis p on p.id = e.usuario_id
where p.progresso_zerado_em is null or e.ts > p.progresso_zerado_em
group by e.usuario_id;


-- ----------------------------------------------------------------------------
-- 7. Revisores — Fase 4
--
-- Quem pode ver e aprovar propostas de questão de qualquer pessoa. Mesma
-- lógica da allowlist de convidados: RLS ligada, zero policies, ninguém lê
-- pela API — nem mesmo as policies de `propostas`, que por isso consultam
-- esta tabela através de sou_revisor() (seção 7.1), não direto.
-- ----------------------------------------------------------------------------
create table if not exists public.revisores (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  criado_em  timestamptz not null default now()
);

alter table public.revisores enable row level security;
revoke all on public.revisores from anon, authenticated;


-- ----------------------------------------------------------------------------
-- 7.1 "Sou revisor?"
--
-- `revisores` nega toda leitura pela API (revoke all, logo acima) — de
-- propósito, pra lista de quem revisa não ficar enumerável. Mas então
-- precisa de um jeito de perguntar "eu, especificamente, sou revisor?" sem
-- poder listar quem mais é. Uma function security definer que só devolve
-- true/false resolve: ela lê a tabela com privilégio elevado, e o único dado
-- que sai dela é o booleano.
--
-- Precisa vir ANTES das policies de `propostas`, duas seções abaixo: elas
-- chamam esta function, e o Postgres exige que ela já exista na hora de
-- criar a policy. Também é por isso que ela existe: uma policy de RLS roda
-- com o privilégio de quem está consultando, não do dono da tabela — uma
-- policy que fizesse `exists (select ... from revisores ...)` direto bateria
-- no mesmo "permission denied" que motivou o revoke all, e travaria a
-- leitura de `propostas` pra QUALQUER pessoa, revisor ou não (o Postgres
-- avalia todas as policies de uma tabela, mesmo as que não se aplicam).
-- ----------------------------------------------------------------------------
create or replace function public.sou_revisor()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (select 1 from public.revisores where user_id = auth.uid());
$$;

grant execute on function public.sou_revisor() to authenticated;


-- ----------------------------------------------------------------------------
-- 8. Propostas de questão — Fase 4
--
-- O banco de questões continua estático, versionado em banco/*.json e
-- validado por validar.py — isso NÃO muda. Esta tabela é só a caixa de
-- entrada: alguém propõe, um revisor aprova ou rejeita, e só DEPOIS uma
-- pessoa com a chave secreta roda incorporar-propostas.ps1 localmente para
-- transformar o aprovado num arquivo de matéria de verdade, pelo mesmo
-- caminho — commit, validar.py — que qualquer outra questão sempre seguiu.
-- Aprovar aqui nunca escreve direto no banco que o app lê.
--
-- `id` é gerado no cliente, igual a eventos_resposta: mesmo motivo (reenvio
-- depois de queda de rede não duplica, colide na chave primária).
-- ----------------------------------------------------------------------------
create table if not exists public.propostas (
  id             uuid primary key,
  autor_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  materia        text not null,   -- conferida por formato na seção 8.2, não por lista fixa
  topico         text not null,
  subtopico      text,
  enunciado      text not null,
  alternativas   jsonb not null check (jsonb_array_length(alternativas) = 5),
  correta        smallint not null check (correta between 0 and 4),
  explicacao     text not null,
  fonte          text not null,
  status         text not null default 'pendente' check (status in ('pendente','aprovada','rejeitada')),
  motivo_rejeicao text,
  revisado_por   uuid references auth.users(id),
  revisado_em    timestamptz,
  criado_em      timestamptz not null default now()
);

create index if not exists propostas_por_status on public.propostas (status, criado_em);

alter table public.propostas enable row level security;

drop policy if exists "autor: propor"          on public.propostas;
drop policy if exists "autor: ver as próprias" on public.propostas;
drop policy if exists "revisor: ver todas"     on public.propostas;
drop policy if exists "revisor: decidir"       on public.propostas;

-- autor só cria como pendente — não dá pra já nascer aprovada.
-- conta_aprovada(): quem ainda não foi liberado não propõe questão.
create policy "autor: propor"
  on public.propostas for insert
  with check (autor_id = auth.uid() and status = 'pendente' and public.conta_aprovada());

-- autor vê o que propôs, em qualquer status (pra acompanhar se foi aceito)
create policy "autor: ver as próprias"
  on public.propostas for select
  using (autor_id = auth.uid() and public.conta_aprovada());

-- revisor vê tudo (as políticas de SELECT se combinam com OR: quem for
-- autor E revisor ao mesmo tempo continua vendo tudo normalmente).
-- sou_revisor(), não a subquery direta em revisores — ver o comentário na
-- seção 7.1 do porquê isso não é só estilo, é o que faz a policy funcionar.
create policy "revisor: ver todas"
  on public.propostas for select
  using (public.sou_revisor());

-- só revisor muda status — o autor não pode auto-aprovar a própria proposta
create policy "revisor: decidir"
  on public.propostas for update
  using (public.sou_revisor())
  with check (public.sou_revisor());

-- sem policy de delete: rejeitada fica registrada, não some


-- ----------------------------------------------------------------------------
-- 8.1 Quem decidiu e quando — Fase 4b
--
-- `revisado_por`/`revisado_em` não têm DEFAULT porque DEFAULT só se aplica em
-- INSERT, e essas colunas só fazem sentido preenchidas num UPDATE (quando a
-- decisão acontece). Um gatilho resolve, e tem uma vantagem sobre confiar no
-- cliente pra mandar esses campos: quem decidiu vem de auth.uid() no servidor,
-- não do que o app disser — não dá pra um revisor assinar a decisão de outro.
-- ----------------------------------------------------------------------------
create or replace function public.marcar_revisor()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status = 'pendente' and new.status <> 'pendente' then
    new.revisado_por := auth.uid();
    new.revisado_em := now();
  end if;
  return new;
end;
$$;

drop trigger if exists marcar_revisor on public.propostas;
create trigger marcar_revisor
  before update on public.propostas
  for each row execute function public.marcar_revisor();


-- ----------------------------------------------------------------------------
-- 8.2 Matéria da proposta: formato, não lista fixa
--
-- Esta coluna nasceu com `check (materia in ('portugues','sus','enfermagem'))`,
-- as três matérias que existiam na época. O app passou a ter dez, a tela
-- Propor oferece TODAS elas (ORDEM_MATERIAS, lida de banco/materias.json), e
-- o check silenciosamente recusava sete: propor questão de Matemática, Inglês,
-- Manutenção Mecânica, Biologia Celular, Psicologia, Enfermagem do Trabalho ou
-- Marítimo estourava com erro cru do Postgres na cara de quem propôs.
--
-- Lista fixa aqui é o desenho errado: matéria nova é uma linha em
-- banco/materias.json (CLAUDE.md: "Novo concurso é editar concursos.json — não
-- exige mexer no código"), e exigir migração de schema junto quebra isso. Quem
-- confere a matéria de verdade é incorporar-propostas.ps1, que casa contra
-- materias.json e recusa a inexistente ANTES de gravar no banco — a caixa de
-- entrada não precisa saber a lista, só recusar lixo evidente.
--
-- Fica o formato de slug, que é o que todo id de matéria segue.
--
-- ALTER explícito porque `create table if not exists` não mexe em constraint
-- de banco já publicado — mesma situação da seção 3.1, e roda de novo sem erro.
-- ----------------------------------------------------------------------------
alter table public.propostas
  drop constraint if exists propostas_materia_check;
alter table public.propostas
  add constraint propostas_materia_check check (materia ~ '^[a-z][a-z0-9-]{1,40}$');


-- ----------------------------------------------------------------------------
-- 8.3 Marca de incorporada — Fase 4c
--
-- `status = 'aprovada'` diz que um revisor decidiu aceitar; não diz se
-- `incorporar-propostas.ps1` já transformou isso numa questão de verdade em
-- banco/<matéria>.json. Sem esta coluna o script não teria como saber o que
-- já processou e reincorporaria a mesma proposta a cada execução.
--
-- Preenchida pelo próprio script (com a chave secreta, que ignora RLS — não
-- precisa de policy de update aqui). Fica nula enquanto pendente ou recusada.
-- ----------------------------------------------------------------------------
alter table public.propostas add column if not exists incorporada_em timestamptz;


-- ----------------------------------------------------------------------------
-- 8.4 Reportar problema em questão
--
-- Canal simples pra quem estuda avisar "isso aqui está errado" — enunciado,
-- alternativa, explicação ou fonte. Não vira uma fila de revisão paralela:
-- usa os mesmos revisores de `propostas` (`sou_revisor()`), porque julgar se
-- uma questão está certa é o mesmo tipo de trabalho que aprovar uma nova.
--
-- `id` gerado no cliente, mesmo motivo de sempre (reenvio depois de queda de
-- rede não duplica, colide na chave primária).
-- ----------------------------------------------------------------------------
create table if not exists public.reportes (
  id            uuid primary key,
  autor_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  questao_id    text not null check (questao_id ~ '^[0-9a-f]{10}$'),  -- regra 5 do CLAUDE.md
  motivo        text not null,
  status        text not null default 'pendente' check (status in ('pendente','resolvido','descartado')),
  resolvido_por uuid references auth.users(id),
  resolvido_em  timestamptz,
  criado_em     timestamptz not null default now()
);

create index if not exists reportes_por_status on public.reportes (status, criado_em);

alter table public.reportes enable row level security;

drop policy if exists "autor: reportar"        on public.reportes;
drop policy if exists "autor: ver os próprios" on public.reportes;
drop policy if exists "revisor: ver todos"     on public.reportes;
drop policy if exists "revisor: decidir"       on public.reportes;

-- conta_aprovada() (seção 2.1): quem ainda não foi liberado não reporta nada
create policy "autor: reportar"
  on public.reportes for insert
  with check (autor_id = auth.uid() and status = 'pendente' and public.conta_aprovada());

create policy "autor: ver os próprios"
  on public.reportes for select
  using (autor_id = auth.uid() and public.conta_aprovada());

-- sou_revisor(), não subquery direta em revisores — mesmo motivo do
-- comentário na seção 7.1: uma subquery direta rodaria com o privilégio de
-- quem consulta e bateria no revoke all de `revisores`.
create policy "revisor: ver todos"
  on public.reportes for select
  using (public.sou_revisor());

create policy "revisor: decidir"
  on public.reportes for update
  using (public.sou_revisor())
  with check (public.sou_revisor());

-- sem policy de delete: reporte descartado fica registrado, não some

-- resolvido_por/resolvido_em vêm do servidor, nunca do cliente — mesmo
-- desenho de marcar_revisor() (seção 8.1) pra propostas.
create or replace function public.marcar_revisor_reporte()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status = 'pendente' and new.status <> 'pendente' then
    new.resolvido_por := auth.uid();
    new.resolvido_em := now();
  end if;
  return new;
end;
$$;

drop trigger if exists marcar_revisor_reporte on public.reportes;
create trigger marcar_revisor_reporte
  before update on public.reportes
  for each row execute function public.marcar_revisor_reporte();


-- ----------------------------------------------------------------------------
-- 8.5 Correções de questão — caixa de entrada do editor
--
-- Irmã de `propostas` (seção 8), e pelo mesmo motivo: o banco continua
-- ESTÁTICO e versionado (regra 9 do CLAUDE.md). Propor é questão NOVA; aqui é
-- CORRIGIR uma que já existe. Nos dois casos o app só alimenta uma fila —
-- quem escreve em banco/*.json é script local, depois de validar.py passar.
--
-- `patch` é o mesmo formato que explicar-alternativas.ps1 já consome:
-- {o, c, e, eo, t, s, n, f}, só com o que MUDOU. Campo ausente preserva o que
-- o cartão tem. O enunciado (`q`) nunca entra: ele define o id (regra 5) e só
-- reescrever-questoes.ps1 pode mudá-lo com segurança.
--
-- `antes` é o que impede a correção de reverter trabalho alheio em silêncio.
-- Guarda o valor ATUAL dos mesmos campos, no instante da edição. O banco muda
-- por commit, e uma correção proposta hoje pode ser incorporada semana que
-- vem, sobre um cartão que outra pessoa já corrigiu no meio — aplicar por
-- cima desfaria aquilo sem aparecer em lugar nenhum. Na incorporação os dois
-- são comparados: divergiu, a correção é recusada e listada, nunca aplicada.
-- Guardar os valores (e não um hash) tem uma segunda serventia: a tela de
-- revisão mostra antes→depois de verdade, campo a campo.
--
-- `reporte_id` liga a correção ao reporte que a motivou, quando veio de um —
-- `on delete set null` porque reporte descartado não pode levar a correção
-- junto. Sem policy de delete aqui, igual às outras: correção rejeitada fica
-- registrada.
-- ----------------------------------------------------------------------------
create table if not exists public.correcoes (
  id              uuid primary key,
  autor_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  questao_id      text not null check (questao_id ~ '^[0-9a-f]{10}$'),  -- regra 5
  reporte_id      uuid references public.reportes(id) on delete set null,
  patch           jsonb not null,
  antes           jsonb not null,
  status          text not null default 'pendente' check (status in ('pendente','aprovada','rejeitada')),
  motivo_rejeicao text,
  revisado_por    uuid references auth.users(id),
  revisado_em     timestamptz,
  incorporada_em  timestamptz,
  criado_em       timestamptz not null default now()
);

create index if not exists correcoes_por_status on public.correcoes (status, criado_em);

alter table public.correcoes enable row level security;

drop policy if exists "autor: corrigir"          on public.correcoes;
drop policy if exists "autor: ver as próprias"   on public.correcoes;
drop policy if exists "revisor: ver todas"       on public.correcoes;
drop policy if exists "revisor: decidir"         on public.correcoes;

-- autor só cria como pendente, e conta ainda não liberada não corrige nada
create policy "autor: corrigir"
  on public.correcoes for insert
  with check (autor_id = auth.uid() and status = 'pendente' and public.conta_aprovada());

create policy "autor: ver as próprias"
  on public.correcoes for select
  using (autor_id = auth.uid() and public.conta_aprovada());

-- sou_revisor(), não subquery direta em revisores — ver seção 7.1
create policy "revisor: ver todas"
  on public.correcoes for select
  using (public.sou_revisor());

create policy "revisor: decidir"
  on public.correcoes for update
  using (public.sou_revisor())
  with check (public.sou_revisor());

-- quem decidiu vem do servidor, nunca do cliente — mesmo desenho da seção 8.1
drop trigger if exists marcar_revisor_correcao on public.correcoes;
create trigger marcar_revisor_correcao
  before update on public.correcoes
  for each row execute function public.marcar_revisor();

-- ----------------------------------------------------------------------------
-- 8.9 Chaves estrangeiras adiáveis — só para permitir a conferência
--
-- Por padrão, uma chave estrangeira é checada no exato momento do INSERT/
-- UPDATE. "Adiável" (DEFERRABLE) permite pedir pra checagem só rodar no
-- COMMIT — e como conferir.sql sempre termina em ROLLBACK, a checagem nunca
-- chega a rodar para o dado de teste que ele insere (Ana, Bruno, autor,
-- revisor... UUIDs fictícios, sem conta de verdade em auth.users).
--
-- Não muda o comportamento normal do app: sem pedir explicitamente (é isso
-- que conferir.sql faz, com SET CONSTRAINTS ALL DEFERRED), continua checando
-- na hora, exatamente como antes. A alternativa que tentei primeiro —
-- desligar o gatilho que aplica a FK — esbarra numa proteção do Postgres:
-- só superusuário de verdade pode desligar esse gatilho específico, e o
-- papel do SQL Editor do Supabase não é superusuário de verdade.
--
-- Descobre as FKs sozinho em vez de nomear cada uma na mão — mas só encontra
-- as que JÁ EXISTEM no momento em que este bloco roda. Por isso esta seção
-- **precisa ficar depois de toda CREATE TABLE deste arquivo** — é o próprio
-- bug que aconteceu com `reportes` (seção 8.4): a tabela nasceu depois deste
-- bloco rodar antes, na posição antiga, e a FK dela nunca foi marcada
-- adiável, quebrando `conferir.sql` com "violates foreign key constraint".
-- Ao acrescentar tabela nova que referencia auth.users, ou este bloco
-- continua sendo a ÚLTIMA coisa do arquivo (exceto os inserts comentados,
-- que não rodam sozinhos), ou a tabela nova quebra do mesmo jeito.
-- ----------------------------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select conname, conrelid::regclass as tabela
    from pg_constraint
    where contype = 'f'
      and confrelid = 'auth.users'::regclass
      and connamespace = 'public'::regnamespace
  loop
    execute format('alter table %s alter constraint %I deferrable initially immediate', r.tabela, r.conname);
  end loop;
end $$;


-- ----------------------------------------------------------------------------
-- 9. Convidados — a lista, para o caso de voltar ao cadastro fechado
--
-- Por que a tabela continua de pé, sem uso: ver seção 1. Aqui é só o
-- template de como popular a lista, se um dia o gatilho voltar.
-- ----------------------------------------------------------------------------
-- insert into public.convidados (email, nome) values
--   ('franciscometzker@gmail.com', 'Francisco'),
--   ('esposa@exemplo.com',         'Esposa')
-- on conflict (email) do nothing;


-- ----------------------------------------------------------------------------
-- 10. Vire revisor de questões
--
-- Rode depois de já ter feito login pelo menos uma vez pelo app (a conta
-- precisa existir em auth.users primeiro). Busca pelo e-mail — não precisa
-- copiar UUID de Authentication → Users na mão.
-- ----------------------------------------------------------------------------
-- insert into public.revisores (user_id)
-- select id from auth.users where email = 'franciscometzker@gmail.com'
-- on conflict (user_id) do nothing;


-- ----------------------------------------------------------------------------
-- 11. Vire aprovador de contas
--
-- OBRIGATÓRIO rodar pelo menos uma vez, para pelo menos uma pessoa: sem
-- nenhum aprovador cadastrado, ninguém consegue liberar ninguém, e toda conta
-- nova fica presa em 'pendente' para sempre.
-- ----------------------------------------------------------------------------
-- insert into public.aprovadores (user_id)
-- select id from auth.users where email = 'franciscometzker@gmail.com'
-- on conflict (user_id) do nothing;
