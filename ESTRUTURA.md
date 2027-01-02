# Estrutura — o mapa do app e do cartão

**Para que serve:** achar as coisas sem grepar. Este arquivo é o *onde*.
O *porquê* e as regras invioláveis ficam no `CLAUDE.md`; o padrão de escrita
dos cartões, no `PADRAO-DOS-CARTOES.md`.

**Regra de coesão deste arquivo:** nada aqui repete regra que já está no
`CLAUDE.md`. Se um fato aparecer nos dois, um dos dois vai envelhecer errado
— quando houver conflito, o `CLAUDE.md` manda e este arquivo é que está
desatualizado.

> Números de linha são pista, não endereço: mudam a cada commit. O endereço
> estável é o **nome da função** — `grep -na "^function nome" index.html`.

---

## 1. O cartão, campo a campo

```json
{"id":"a1b2c3d4e5","m":"portugues","t":"Regência","s":null,"n":2,
 "q":"enunciado","o":["A","B","C","D","E"],"c":1,
 "e":"explicação","f":"fonte","eo":["…","…","…","…","…"]}
```

| Campo | Obrigatório | O que é | Entra no `id`? |
|---|---|---|---|
| `id` | sim | SHA-1 do enunciado, 10 hex | é o próprio |
| `m` | sim | matéria; existe em `banco/materias.json` e bate com o arquivo | não |
| `t` | sim | tópico | não |
| `s` | não | subtópico; não pode repetir o `t` | não |
| `n` | não | nível do cartão dentro do tópico (1=definição). Ausente vale 1 | não |
| `q` | sim | enunciado — **muda o `id`** | **sim** |
| `img` | não | figura do enunciado, caminho relativo a `banco/` (`img/<matéria>/<nome>.svg`). Ver `PADRAO-DOS-CARTOES.md` §1.8 | não |
| `alt` | com `img` | descrição da figura em texto (leitor de tela e reserva se não carregar) | não |
| `o` | sim | exatamente 5 alternativas, sem repetir | não |
| `c` | sim | índice da correta, 0 a 4 | não |
| `e` | sim | explicação da questão inteira | não |
| `f` | sim | fonte: lei e artigo, ou manual e capítulo | não |
| `eo` | não | explicação por alternativa; tamanho igual ao de `o` | não |
| `ce` | em cartão novo | versão certo e errado: duas afirmativas `{a, v, e}` sobre o mesmo fato, uma `v: true` e uma `v: false`. Ver `PADRAO-DOS-CARTOES.md` §1.11 | não |

Só `q` entra no `id`. Por isso corrigir `o`, `e`, `f`, `n`, `eo`, `img`, `ce` é barato, e
corrigir `q` exige `reescrever-questoes.ps1` (regra 5 do `CLAUDE.md`).

### Os três eixos de organização

| Eixo | Onde | Efeito |
|---|---|---|
| `t` / `s` | no cartão | agrupa por assunto; `s` também é o item da fila em `requisitos_subtopicos`, e o alvo `{t,s}` de `requisitos_conceituais` |
| `requisitos` | `banco/requisitos.json` | a FILA de tópicos (corrente linear): **trava** cada tópico até a base do ANTERIOR da fila estar dominada — abre um por vez |
| `requisitos_subtopicos` | `banco/requisitos.json` | a mesma fila um nível mais fundo, dentro de um tópico grande: **trava** cada subtópico (sempre `{t,s}`) até a base do anterior estar dominada |
| `requisitos_conceituais` (+`_subtopicos`) | `banco/requisitos.json` | **não trava nada** — o grafo de dependência real, contra o qual `validar.py` prova que a fila não contraria o conteúdo |
| `trava_externa` | `banco/requisitos.json` | **trava** a matéria inteira até a base de um tópico de outra matéria estar dominada |
| `n` | no cartão | **trava** degrau dentro do tópico |
| `concursos[].materias` | `concursos.json` | **matéria do curso**: lista ordenada de tópicos (`"Tópico"` ou `"Tópico\|Subtópico"`) de arquivos do banco, com o nome do edital; a ordem é a fila dela. A questão é do tópico, não do curso (`CLAUDE.md`, "Matérias do curso") |

---

## 2. Os arquivos

| Arquivo | Papel |
|---|---|
| `index.html` | Telas: HTML, CSS, e o JS de tela/conta/sincronismo. O banco **não** vive aqui |
| `motor.js` | Motor de estudo: Leitner, pré-requisito, nível, meta, sessão, datas. **Não toca DOM nem rede** (regra 13) |
| `concursos.json` | Receitas de prova: data, composição, regra de aprovação, e as matérias de cada curso montadas com tópicos do banco (`materias`) |
| `banco/materias.json` | Lista de matérias, na ordem de exibição |
| `banco/<matéria>.json` | Questões daquela matéria, uma por linha |
| `banco/topicos.json` | Árvore oficial do edital — mostra tópico que a prova cobra e o banco não cobre |
| `banco/requisitos.json` | A fila de estudo (tópico e subtópico) — **trava** cartão novo até a base do anterior da fila; mais o grafo conceitual que a justifica |
| `banco/resumos/<matéria>.json` | Resumos de estudo, um por tópico ou subtópico, um por linha: `t`, `s` (opcional), `texto` (lista de linhas: `- ` é item, `**x**` é negrito) e `fontes`. Opcional por matéria. Escrito à mão, conferido pelo `validar.py` (trecho existe no banco, fonte obrigatória, até 450 palavras) |
| `banco/img/<matéria>/*` | Figuras de enunciado (campo `img`). Nenhuma lista à mão: o app, o `gerar-offline.ps1` e o `validar.py` as acham pelos próprios cartões |
| `desenho.py` + `figuras/*.py` → `desenhar-figuras.py` | Figuras dos cartões geradas por código, um arquivo por matéria. Diagramas elétricos: cada circuito desenhado uma vez (`@circuito`), cada figura de cartão uma linha `vista()` — destaque, recorte, acionados, energizado, pontos de medição, falha. Nas demais matérias, `simbolo()` com geradores paramétricos: instrumentos de medição, válvulas ISO 1219, geometria em escala, gráficos, traçados de ECG e esquemas de célula. `--alt` sugere o texto alternativo; `--conferir` roda dentro do `validar.py`. SVG gerado **não se edita à mão** |
| `banco/indice-legado.json` | Ids na ordem antiga do array — migra progresso pré-id estável |
| `banco/reescritas.json` | Mapa id antigo→novo de enunciados corrigidos — preserva progresso |
| `banco/versao.json` | Impressão de cada arquivo de dados, gerada pelo `validar.py`; o app compara e avisa quando chegam questões novas |
| `sw.js` | Service worker, rede-primeiro. `VERSAO` sobe a cada mudança no app |
| `manifest.json`, `icone-*.png`, `apple-touch-icon.png` | PWA |
| `validar.py` | Integridade do banco **e** conduta do motor (roda o `testar.js`). `--rascunho` valida candidato, `--patches` valida `eo`/`n`/`o`/`s`/`c`/`e`/`t`/`f`/`img`/`alt`, nenhum dos dois grava |
| `validar.ps1` | Invólucro: só chama o `validar.py` com os mesmos argumentos. Não valida nada por conta própria |
| `testar.js` + `testes/*.js` | Conduta do **motor** (Leitner, pré-requisito, nível, meta, fuso). `node testar.js [filtro]`; o `validar.py` roda sozinho. `testes/concursos-fixture.json` soma ao catálogo, só no teste, concurso que saiu de `concursos.json` mas segue de cenário |
| `auditar-banco.py` | Mede contra o `PADRAO-DOS-CARTOES.md`. Mede, não reprova |
| `auditar-banco.ps1` | Invólucro: só chama o `auditar-banco.py`, como o `validar.ps1` |
| `rascunho.json` | Cartões em elaboração, sem `id`. Vazio quando não há trabalho |
| `explicacoes.json` | Patches por `id`: `eo`, `n`, `o`, `s`, `c`, `e`, `t`, `f`, `img`, `alt` e/ou `ce`. Vazio quando não há trabalho |
| `servidor.ps1` | Servidor local, `http://localhost:8080` |
| `gerar-offline.ps1` → `offline.html` | App inteiro num arquivo. **Gerado — não editar** |
| `supabase/schema.sql` | Tabelas, RLS, triggers |
| `supabase/conferir.sql` | Confere o que a RLS **nega**; rodar sempre depois do schema |
| `supabase/limpar-colunas-mortas.sql` | Remove colunas de `perfis` que o app não usa. **Manual, irreversível** — separado do schema de propósito |
| `supabase.json` | URL e chave pública |
| `CLAUDE.md` | Regras invioláveis e os porquês |
| `HISTORICO.md` | Bug que custou caro, decisão revista, coisa removida. Memória, não regra |
| `PADRAO-DOS-CARTOES.md` | Como escrever cartão |
| `TUTORIAL.md` | Publicar e instalar |

## 3. Quem escreve em `banco/*.json`

Três scripts, e só eles (regra 9). Todos rodam o validador de verdade antes e
falham fechado.

| Script | Entrada | Escreve | Uso |
|---|---|---|---|
| `incorporar-rascunho.ps1` | `rascunho.json` | cartão novo inteiro | cartão escrito à mão |
| `explicar-alternativas.ps1` | `explicacoes.json`, ou `-DoSupabase` (caixa `correcoes`) | `eo`, `n`, `o`, `s`, `c`, `e`, `t`, `f`, `img`, `alt` e/ou `ce` por `id` | campo em cartão que já existe |
| `incorporar-propostas.ps1` | Supabase | cartão novo inteiro | caixa de entrada colaborativa |
| `reescrever-questoes.ps1` | — | `q` + `banco/reescritas.json`; tira o cartão fundido | único jeito de mudar enunciado e de fundir dois cartões repetidos (`$FUNDIR`) |

Campo ausente no patch é **preservado**: mandar só `n` não apaga o `eo`.

Os três scripts que **regravam** a linha inteira (`incorporar-rascunho`,
`explicar-alternativas`, `reescrever-questoes`) montam o objeto campo a
campo — campo que eles não listam some. `validar.py` confere que os três
listam `img`/`alt` e `ce`; campo novo no cartão precisa entrar nos três.

`publicar-correcoes.ps1` não está nesta tabela porque **não escreve**: ele
revisa as correções pendentes do app, chama o `explicar-alternativas.ps1`,
valida, regenera o `offline.html`, commita e pergunta antes do push. Recusa
rodar com mudança fora de `banco/`.

---

## 4. Anatomia do app

Dois arquivos de JS, carregados nesta ordem:

- **`motor.js`** (~790 linhas) — a lógica pura: §4.3 e §4.4 abaixo.
- **`index.html`** (~4.040 linhas) — CSS, HTML, e o resto do JS: carga,
  conta/sincronismo, navegação e as telas.

Os globais (`E`, `BANCO`, `porId`, `BLOCOS_META`, `REQUISITOS`...) são
declarados no `index.html` e enxergados pelo motor: `let`/`const` de topo
vivem no ambiente léxico global, compartilhado entre `<script>` clássicos.

### 4.1 Carga e configuração

| Função | Papel |
|---|---|
| `pega` | lê JSON; em `offline.html` lê de `window.DADOS` |
| `carregarConfig` | concursos, matérias, `topicos.json`, `requisitos.json` |
| `indexarRequisitos` | achata `requisitos.json` em `REQUISITOS` (tópico) e `REQUISITOS_SUB` (subtópico) |
| `carregarBanco` | carrega só as matérias inscritas |
| `blocosDaMeta` / `blocosDoFoco` / `aplicarFoco` | monta `BLOCOS_META` e a meta do dia; com prova em foco, o resto vira bloco só de revisão |
| `provaMaisProxima` | define `CONCURSO` quando não há escopo |

### 4.2 Conta, sessão e sincronismo

`lerSessao`, `capturarSessaoDoHash`, `idDoToken`, `entrar`, `criarConta`,
`sair`, `renovarSessao`, `verificarSituacao`, `verificarRevisor`,
`verificarAprovador` · fila de saída: `empurrarFila`/`empurrarLote`
(em lote, não item a item), `puxarPaginado` (genérico, usado por
`puxarEventos`/`puxarSimulados`), `sincronizar`, `aplicarEventoRemoto`.

Migrações que rodam no boot: `migrarSessaoDoPerfil`, `migrarEstadoDoPerfil`,
`migrarParaIds`, `migrarReescritas`.

### 4.3 Datas — tudo no fuso de Brasília

`FUSO_BRASILIA`, `fmtDiaBrasilia`, `hoje`, `diaUTC`, `somarDias`, `diasAte`,
`diasAteMaisProxima`. Nenhum cálculo de data usa `new Date()` puro.

### 4.4 Motor de estudo — o coração

| Função | Papel |
|---|---|
| `proximaData` | Leitner: caixas 1–8, intervalos 1/3/7/14/30/60/120, teto por proximidade da prova |
| `caixaDepois` | caixa resultante de uma resposta: `sabia` sobe um degrau, `chutei`/`errei` voltam à 1 — usada por `registrar()` **e** pela previsão do botão |
| `previsaoRevisao` | `{caixa, data, dias}` se a resposta for X — alimenta o rótulo "volta em N dias" de cada botão (`textoPrevisao`, no `index.html`) |
| `ordenarRevisoes` | ordena **vencidas**, nos três lugares que montam revisão: caixa 1 primeiro → retenção da caixa alta para a baixa → degrau relativo → posição do tópico na fila (fração) → do subtópico → `prioridade` → `cmpId` |
| `prioridade` | 6º critério de `ordenarRevisoes`: desconto por taxa de erro e peso do bloco |
| `cmpId` | desempate final em toda fila — ordenar pelo `id` (SHA-1 do enunciado) É embaralhar, sem sorteio |
| `grauDe` | nível do cartão; ausente = 1 |
| `grauLiberado` | até que degrau abriu (caixa ≥ 2 em todos do degrau); aceita `s` opcional — escopa a SUBTÓPICO quando passado, a TÓPICO inteiro quando não |
| `requisitosPendentes` / `topicoAberto` | pré-requisitos entre tópicos |
| `requisitosPendentesSub` / `subtopicoAberto` | pré-requisitos entre subtópicos — exige `topicoAberto` primeiro |
| `grauAberto` | tópico aberto **e** subtópico aberto (se houver requisito) **e** degrau alcançado — degrau é sempre medido no recorte mais fino que o cartão tem (subtópico, se tiver) |
| `resumoPendencias` | o que o botão da tela inicial anuncia: `vencidas` (a mesma `fila().revisar`), `atrasadas` (de dias anteriores) e `errouUltima` (caixa 1) |
| `fila` | separa `revisar` (por `ordenarRevisoes`) de `novas` (filtradas por `grauAberto`, ordenadas por `cmpId`) |
| `intercalar` | entrelaça revisão e novas na sessão, proporcional ao tamanho de cada lista |
| `iniciarSessao` | modos `normal`, `filtro`, `erros` |
| `registrar` | grava resposta, atualiza caixa, alimenta a fila de sync |

**O invariante que nada pode quebrar:** a trava do estado atual age **só sobre
`novas`**. `revisar` só perde a revisão de trecho que a conta nunca abriu
(`revisaoEmEspera()`, marca em `E.escada`, que nunca desce).

### 4.5 Telas

`ir` roteia. `pintarInicio`, `pintarMaterias`, `pintarStats`, `pintarGraficos`,
`pintarConta`, `pintarLogin`, `pintarEspera`, `pintarConcursos`,
`pintarEscolherConcurso`, `pintarAjustes`, `pintarPropor`, `pintarRevisar`,
`pintarReportes`, `pintarAprovar`, `pintarPainel` (aprovador; desempenho de
todo mundo, via `eventos_resposta`/`simulados`/`resumo_desempenho`).

Auxiliares da tela Matérias: `resumoDoBanco` (agrega por matéria/tópico/
subtópico **e por degrau**, este último dos dois: `dt.graus` por tópico,
`ds.graus` por subtópico), `porDesbloqueio`/`profundidadeTopico` e
`porDesbloqueioSub`/`profundidadeSubtopico` (ordem de EXIBIÇÃO — sempre
pela profundidade na fila de pré-requisitos, nunca por tamanho/alfabeto,
ver CLAUDE.md), `travaDoTopico`/`travaDoSubtopico`, `linhaNivel`,
`miniBarra`.

Simulado: `pintarSimuladoInicio`, `sorteia`, `iniciarSimulado`, `mostrarSim`,
`finalizarSimulado`. **Ignora `n` e requisitos de propósito** — imita a prova.

### 4.6 Portões do boot

`falhaBoot`, `exigeLogin`, `exigeAprovacao`, `exigeEscolherConcurso`.

---

## 5. Listas que precisam andar juntas

Arquivo novo em `banco/` tem de entrar nos **quatro** lugares abaixo. Já
falhou duas vezes: o app instalado fica sem o arquivo, ou o validador acusa
matéria órfã.

| Onde | O quê |
|---|---|
| `sw.js` → lista dentro de `install()` (cache `CACHE_BANCO`) | cache do PWA |
| `gerar-offline.ps1` → `$arquivos` | embutir no `offline.html` |
| `validar.py` → lista em `carrega_banco` | exceção de "matéria órfã" |

Uma lista a menos desde agosto/2026: o `validar.ps1` tinha uma cópia desta
e precisava andar junto. Hoje ele é só invólucro do `validar.py`, então
existe um validador só — e um lugar só para manter em dia.

---

## 6. Dois fluxos, do início ao fim

**Cartão novo:** escrever em `rascunho.json` (sem `id`) → `validar.py
--rascunho` → `incorporar-rascunho.ps1` → `validar` → `VERSAO` no `sw.js` →
`gerar-offline.ps1` → commit.

**Campo em cartão existente:** montar `explicacoes.json` com `{id, n}`,
`{id, eo}`, `{id, o}`, `{id, s}`, `{id, c, e}` e/ou `{id, t}` →
`validar.py --patches` → `explicar-alternativas.ps1` → mesma cauda. Patch de
`o` **sem** `c` só pode mexer em **distrator** (corrige viés de comprimento):
os dois validadores reprovam se a correta mudar de texto ou de posição sem
`c` avisando disso. Mandando `o`, mande `eo` junto — `eo[i]` explica `o[i]`.
Patch de `c` (resposta marcada estava errada de fato, achado de auditoria)
exige `e` no mesmo patch — os dois validadores reprovam `c` sem `e`, porque a
explicação antiga não serve para a resposta nova.

**Um dia de estudo:** `fila()` separa vencidas de novas → novas passam por
`grauAberto`, sem reordenação → `iniciarSessao("normal")`
distribui pelas cotas de `BLOCOS_META` → `registrar` grava e enfileira sync.

---

## 7. Diagnósticos que evitam grep

```bash
# contagem por tópico e nível de uma matéria
python -c "import json,collections,sys; sys.stdout.reconfigure(encoding='utf-8',errors='replace'); qs=json.load(open('banco/portugues.json',encoding='utf-8')); [print(t, dict(sorted(collections.Counter(q.get('n',1) for q in qs if q['t']==t).items()))) for t in sorted({q['t'] for q in qs})]"
```

```bash
# o que o /decidir mede: prazo, peso, densidade, dívida de cobertura
# (o script inteiro vive em .claude/commands/decidir.md, passo 1)
python validar.py 2>&1 | tail -20
```

### Rodar o app

```bash
powershell -ExecutionPolicy Bypass -File servidor.ps1        # http://localhost:8080
powershell -ExecutionPolicy Bypass -File gerar-offline.ps1   # gera offline.html
```

`servidor.ps1` reflete o app publicado (service worker, PWA, arquivos
separados) — é o de desenvolver. `offline.html` é arquivo único, dispensa
servidor **e login**, e é onde dá para verificar mudança de JS sem Supabase.
Abrir `index.html` direto do disco não funciona: o banco é lido por `fetch`,
bloqueado em `file://`.

### Testar o motor

```bash
node testar.js
```

```bash
node testar.js requisito    # só os testes cujo nome casa com o filtro
```

`testar.js` lê o **próprio `index.html`**, extrai o bloco `<script>` e roda
dentro de um `vm` do node com o mínimo de browser fingido — não existe cópia
do motor que possa divergir do que vai pro ar. O banco entra por
`window.DADOS`, o mesmo gancho do `offline.html`, então os testes correm
contra `banco/*.json` de verdade. Um teste por invariante do `CLAUDE.md`, com
o nome dizendo qual; os casos vivem em `testes/*.js`, um arquivo por assunto
(datas, leitner, requisitos, meta, sessão).

`validar.py` roda isso sozinho e **reprova o commit** se a conduta mudar.

---

## 8. Onde cada coisa está documentada

| Pergunta | Arquivo |
|---|---|
| Posso mexer nisso? Por quê é assim? | `CLAUDE.md` (regras invioláveis) |
| Como escrever um bom cartão? | `PADRAO-DOS-CARTOES.md` |
| Onde fica a função X? | este arquivo |
| O motor pode se comportar assim? | `testes/*.js` — a regra em forma executável |
| Por que ficou assim? Que bug motivou? | `HISTORICO.md` |
| O que fazer agora? | `.claude/commands/decidir.md` |
| Como publicar? | `TUTORIAL.md` |
