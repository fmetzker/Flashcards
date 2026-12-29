# Histórico — por que as coisas ficaram assim

**Para que serve:** guardar a narrativa que não cabe no código. Bug que custou
caro para achar, decisão que foi revista, coisa que existiu e foi removida. É
o *como chegamos aqui*.

**Não é regra.** Regra viva mora no `CLAUDE.md`, e é lá que se procura o que
não pode ser quebrado. Aqui é memória: serve para entender por que uma regra
existe, e para não repetir um erro já pago. Se um fato aparecer nos dois, o
`CLAUDE.md` manda.

**Critério do que vem parar aqui.** No código fica o comentário que explica a
linha PRESENTE — "não remova isto, senão vaza RLS", "este número é o mesmo de
`proximaData()`". Vem para cá o que narra o PASSADO — "antes era assim",
"existiu e foi removido porque", "descoberto em setembro". O que só repetia o
que o código já diz não vem: some.

---

## A tela mostra as novas do dia inteiro (29/12, v379)

Pedido do Francisco: "Tem algo errado com a quantidade de questões novas de
hoje. Estão muito poucas". No modo uma matéria por vez, no começo de Direito
Administrativo, a tela mostrava 3 num dia de 31: desde a v372 o número contava
só o que a trava dos tópicos já tinha aberto. A sessão já se reabastecia
conforme ele acertava (3, 12, 16); só o número enganava. Agora ele é a parte
do dia inteira.

---

## Redação e Modelo de redação saem do app (28/12, v378)

Pedido do Francisco: "Exclua as matérias de redação e modelo de redação. Não
está ajudando em nada". Em vez de apagar os arquivos (regra 12: excluir de vez
é decisão dele, e ele pode querer voltar), as duas ganharam `"guardada": true`
em materias.json, um flag novo que tira a matéria do app inteiro. Saíram com
elas o bloco discursivo `red` do GCM (a prova de redação do edital continua,
só não é estudada aqui). A Redação oficial (24 questões), que morava no
arquivo `redacao` mas é item de Português no edital da GCM e no programa da
PRF, ele preferiu manter ("Manter Redação oficial"): foi para `portugues` com
os mesmos ids, no fim da fila. Para não entrar em edital que não a cita, VR,
CAAQ e ASON, que usavam Português inteiro, passaram a listar os 32 tópicos que
o arquivo tinha. O cenário de teste da Transpetro citava ainda o tópico antigo
"Interpretação de texto", que só aparecia como erro quando nenhum curso abria
Português inteiro; saiu da lista. Sem o bloco `red`, a média de
pontos do GCM cai de 18,3 para 16, e as matérias "de mais peso" do
cronograma continuam as mesmas (Específicos e os dois Direitos). Ninguém
tinha acesso por matéria a elas na tabela `acessos`, então o banco não mudou.
No ranking, as questões guardadas deixam de contar: o Francisco perde cerca
de 84 pontos (de 1.787); ninguém mais tinha ponto nelas.

## Ordem das matérias em página própria e setas no ranking (27/12, v377)

Quatro pedidos do Francisco num recado: a ordem do modo uma matéria por vez
saiu do card Forma de estudar e virou a página "Ordem das matérias", aberta
por um botão que só aparece nesse modo; o ranking vira o dia à meia-noite de
Brasília; setas verdes e vermelhas mostram quanto pontos e posição mudaram
desde a virada; e o apelido deixou de ser editável em Ajustes, ficando só com
ele em Pessoas. Para a virada não se usou agendador (pg_cron): os pontos que
cada conta tinha à meia-noite saem do próprio perfil, gravados pelo gatilho no
primeiro update do dia. Conferido no banco, antes de aplicar, que a função
nova devolve as mesmas posições, apelidos, pontos e dias sem estudar da
antiga. No dia da publicação as setas contam a partir da hora em que a
migração rodou.

## Nomes das matérias iguais aos do edital da GCM (27/12, v376)

Pedido do Francisco: "Deixe o nome das matérias iguais. Pode deixar os
direitos separados" e "O especifico pode manter como está". Para quem segue a
GCM, Matemática passa a se chamar Raciocínio Lógico-Matemático, Informática
vira Noções de Informática e os direitos viram Noções de Direito
Administrativo e Noções de Direito Constitucional (o edital junta os dois numa
disciplina; ele pediu para seguirem separados). Língua Portuguesa e Redação já
tinham o nome do edital; os Específicos ficam "Guarda Civil Municipal de Angra
dos Reis". A troca é só de nome (`concursos[].nomes`): nenhum id, progresso ou
ordem mudou, e quem não segue a GCM continua vendo o nome do banco.
Conferido com contas simuladas contra a v375: tudo igual além dos nomes.

## Matérias do curso montadas por tópicos (27/12, v375)

- A PRF usava a matéria da GCM (`guarda-municipal`, "Guarda Civil Municipal
  de Angra dos Reis") num bloco só, "Trânsito, Penal, Processo Penal e
  Direitos Humanos", porque cartão era de uma matéria só e uma matéria não
  pode estar em dois blocos. Francisco (27/12): "Não usa a matéria, crie as
  matérias cobradas no edital da prf e pode aproveitar os tópicos que
  coincidam" e "Não deixa quem já estuda perder o progresso".
- Primeiro foi montada uma divisão do arquivo (os tópicos da PRF saindo de
  `guarda-municipal` para cinco arquivos, mesmo id). Não foi publicada: ela
  partia a matéria da GCM em seis nos Conhecimentos Específicos. Francisco
  perguntou então: "Não tem como deixar uma questão vinculada a um tópico e a
  matéria ser apenas o conjunto de tópicos ordenados?" e, comparando tópico e
  subtópico, ficou o tópico com subtópico opcional ("Pode ser agora. Faça com
  muito cuidado"; "Crie regras para aplicar sempre esse modelo").
- Ficou assim: os arquivos do banco não mudaram (nenhum cartão mudou de lugar
  nem de id). A PRF declara em `concursos.json` Legislação de Trânsito, Direito
  Penal, Direito Processual Penal, Legislação Especial e Direitos Humanos e
  Cidadania, montadas com 22 tópicos de `guarda-municipal`, e os blocos dela
  cobram os mesmos 243 cartões de antes. A GCM não mudou.
- Subtópico só como regra foi descartado: 2.796 das 6.084 questões não têm
  subtópico, a GCM inteira entre elas.

## Cronograma: uma matéria por vez (27/12, v371)

- Francisco (27/12): "Seria bom se desse para escolher a forma convencional
  ou focar em uma matéria por vez. E depois seguir com as revisões e fazer a
  segunda e assim por diante. Assim quem tem dificuldade, consegue focar toda
  a atenção em aprender uma matéria e depois só fica revisando".
- Decisões dele: "o usuário tem que poder decidir a ordem"; "todos os
  cartões vistos. Não é bem aprendida, mas matéria vista"; escolher "na hora
  que começa a estudar para um curso e também poder modificar nos ajustes do
  cronograma", e ajustar quando entra avulsa ou curso; "Sempre que aparecer
  mais questões de uma matéria. Ela tem que voltar a ser a prioridade caso
  seja prioridade"; "Teria que escolher apenas um modo, mas a pessoa organiza
  as matérias como quiser no modo por matéria".
- Em 19/12 ele tinha recusado uma "segunda volta" e pedido para não mexer na
  divisão do estudo extra; este modo é opcional e o padrão segue o de antes.
- A proposta era escolher por curso (o cronograma já agrupa por data de
  prova); ele preferiu um modo só com ordem única. Consequência: uma ordem
  que põe matéria de prova mais distante antes de uma de prova mais perto
  pode não fechar, e o app avisa em vez de reordenar sozinho.

- Mesmo dia (v372): "Está aparecendo questões novas de redação antes de
  concluir guarda municipal". Na v371, quando a trava dos tópicos segurava a
  matéria atual (degrau seguinte só abre com todos os cartões do degrau na
  caixa 2+), o que faltava do total do dia vinha da próxima da ordem, como na
  proposta. Ele quer foco de verdade: agora a sessão só dá cartão novo da
  matéria atual, e o dia para nas revisões até a trava abrir.
- Mesmo dia (v374): na imagem do aviso apareceu o card com "3 novas
  questões" e o botão com "Estudar 33 novas questões". O botão ainda usava o
  total do dia (cr.resta); passou a usar novasQueFaltamHoje(), a mesma conta
  do card.
- Mesmo dia (v373): "Deixe um aviso quando visualizar uma matéria toda" →
  toast "Você viu todas as questões de X! Agora ela vem só nas revisões.",
  com "Próxima matéria: Y." no modo uma por vez.
- Mesmo dia, depois da v371: "Deixe o modelo de redação como uma matéria
  normal. Quero poder selecionar quando aprender ele" → saiu o
  `metaPorFora` do Modelo de redação em materias.json. Ele deixa de somar
  por cima (escolha de 19/12) e entra no rateio e na ordem como as outras.

## Questões repetidas depois de dias sem estudar (26/12, v370)

- Francisco (26/12): "Cheque no app se existe algum erro para aparecer
  questões repetidas. Principalmente quando fica mais de um dia sem estudar".
- O histórico dele de 14 a 26/12 (cerca de 1.950 respostas) não mostrou
  cartão voltando antes da data: toda questão repetida no mesmo dia era uma
  errada voltando 5 a 10 cartões depois (agendarRepeticao, de propósito).
  Exceção única: 19/12, um cartão reescrito no meio de uma publicação. Uma
  simulação de 11 dias de estudo, pausa e mais 4 dias deu o mesmo.
- O que parecia repetição: enunciados quase iguais do mesmo tópico saindo
  colados (as duas leis que mudaram o art. 22 da Maria da Penha; penas de
  posse e de porte de arma). ordenarRevisoes() junta mesma caixa e mesmo
  tópico, e gêmeos andam juntos pelas caixas. espalharParecidas() afasta os
  parecidos em 3+ cartões, sem atravessar o grupo.
- Dois riscos de código fechados junto, sem caso visto nos dados:
  carregarBancoParcial() concatenava de novo matéria já carregada (cada
  cartão duas vezes na fila) se Ajustes ou o editor pedissem matéria durante
  o boot; e migrarReescritas() só rodava com o banco inteiro, então a versão
  nova de uma questão reescrita aparecia como nunca vista para quem abria
  Estudar cedo. Agora roda também antes de o banco começar a chegar.
- Mesmo dia, pedido dele ("Procure questões repetidas no banco"), varredura do
  banco inteiro: no recorte da GCM, só f4f4645059 ("Uma oração é chamada
  subordinada quando:") repetia 90f3f853ec, com a mesma resposta. Fundido
  ($FUNDIR, reescritas.json), sem progresso a perder. A de estacionar a mais
  de 1 m da guia (grave, CTB 181, III) não repete a de parar (média, 182, III).

## Certo e errado em todos os cartões da PRF (25/12)

- Francisco (25/12): "Crie um plano para adaptar todas as questões da prf para
  esse padrão. Isso envolve mudar as perguntas também" e, depois do plano,
  "Tem que ser uma pergunta que seja respondida com certo ou errado". Decisões
  dele: começar já, tema por tema e matéria por matéria; o padrão segue único
  nos Ajustes, para todos os cursos; publicar cada matéria direto; todos os
  cartões, Inglês e RLM incluídos.
- O `ce` entra por patch nos 1.788 cartões do recorte da PRF, sem mudar `q`
  nem o id: nenhum deles é só da PRF (980 também estão na GCM), e reescrever
  `q` trocaria a pergunta de todos os concursos.
- Ordem pelo peso do caderno de 2021 (Cebraspe): Legislação (235), Português
  e Redação oficial (649), Direito (140), Informática e Física (63), Inglês
  (173) e RLM (528).
- Resultado (25/12): 1.785 de 1.788 cartões ganharam `ce`. Ficaram sem ele três
  cartões com conteúdo a revisar: aef07ce7d1 (complemento nominal x adjunto
  adnominal com exemplos trocados), b3ffe6a35b ("modern" com três sílabas) e
  ae0aa0c105 (conjuntos: com o 0 em ℕ, nenhuma alternativa está certa).
  A pedido dele, o flagrante presumido passou de "horas depois" a "logo
  depois" (92e3d82b0d -> 81d6994057).

## Certo e errado nos cartões (v369, 25/12)

- Francisco (25/12): "Quero que coloque como regra que todo cartão criado a
  partir de agora seja feito em dois padrões. O atual e o de certo e errado. É
  possível escolher o padrão ao criar conta (deixe o de multipla escolha como
  predefinido) ou configurar os ajustes."
- Virou o campo `ce` no mesmo cartão, e não um cartão novo: com cartão à parte,
  o mesmo fato teria duas caixas no Leitner e contaria duas vezes no domínio e
  no ranking. Duas afirmativas, uma certa e uma errada, sorteadas a cada vez:
  com uma só, a pessoa decoraria "esta é certo".
- A escolha mora em `user_metadata` da conta, e não numa coluna de `perfis`:
  é preferência de tela, a própria conta já pode gravar ali, e assim não houve
  migração no banco.
- O banco anterior não ganhou `ce` (o pedido foi "a partir de agora"): segue em
  múltipla escolha até alguém gerar a versão, cartão a cartão, por patch.

## Questões que você sempre erra: botão no Hoje (v367, 23/12)

- Francisco (23/12, depois da v362): "Coloque um botão para eu ter acesso as
  questões que sempre erro. É melhor que ter todas elas expostas. Talvez no
  hoje em vez de em estatísticas".
- O card saiu das Estatísticas. No Hoje, ao lado de Simulado, aparece o
  botão "Sempre erro · N" (só quando N > 0), que abre a tela própria com o
  botão de revisar em cima e a lista inteira, uma linha por questão. O
  recolhido "Ver as outras N" da v362 deixou de existir.

## Botão "Abrir a versão atual" esticado (v365, 23/12)

- Francisco (23/12, print do iPhone): "Arruma esse botão". Na tela
  "Atualizando o app…" o botão virou uma pílula ocupando quase a tela toda.
- Causa: a regra geral `button{flex:1}` vale também ali. `#atualizando` é
  flex em coluna, então `flex:1` fazia o botão crescer na altura para
  preencher o espaço que sobrava. O `width:auto` da v341 só cuidava da
  largura. Correção: `flex:none` (e `align-self:center`) no botão.

## Ranking (v364, 23/12)

- v366 (23/12, mesmo dia): a lista em porcentagem trocou para pontos.
  Francisco: "O ranking está em porcentagem. Gostaria que convertesse em
  pontos e desse o número. Pessoas cadastradas em cursos diferentes
  deveriam poder concorrer no ranking por quantidade de pontos. Oculte o
  curso que a pessoa estuda. É irrelevante". Cada questão vale caixa − 1,
  sem dividir pelo tamanho do curso; perfis.ranking_pct e ranking_curso
  saíram, entrou ranking_pontos.
- Ainda na v366, antes de publicar: "Mesmo que o curso saia da lista, se a
  questão continua ativa, os pontos se mantêm, respeitando a questão da
  revisão atrasada de 7 dias. Os pontos devem ser vinculados as questões,
  não ao curso" e "Só entra na classificação quem tem algum ponto, mesmo que
  inativo por estar em atraso". O filtro de "estudou nos últimos 7 dias"
  saiu; para a nota de quem parou não congelar, o aparelho manda também o
  dia em que cada ponto vence (ranking_vence) e o servidor desconta.
- v368: "É para aparecer quantos dias a pessoa está sem estudar, só quero
  que não apareça quem não tem nenhum ponto". A seção "Fora da
  classificação" saiu; cada linha mostra os dias sem estudar, e ranking()
  deixou de devolver quem tem zero pontos.
- Francisco (23/12): "Gostaria de criar um ranking no app. Me ajude a fazer
  de uma forma justa. Pensei em fazer pela quantidade de questões que
  estejam pelo menos em uma certa caixa". Propostas: dominadas em %,
  domínio das Estatísticas, ou semanal. Ele escolheu: "Gosto do domínio das
  estatísticas. Pode apertar sabia, mas com o tempo é certo que vai acabar
  errando e regredindo para a caixa 1". Depois: "As questões com atraso
  igual ou superior a 7 dias não contam no ranking".
- Contagem pura de dominadas foi descartada com os dados de 23/12: a conta
  de Enfermeiro VR, parada desde 29/11, teria 379 contra 166 do Francisco
  só porque o curso dela é maior (2301 questões no recorte contra 1381 da
  GCM). Por isso a nota é porcentagem do próprio curso.
- A nota é calculada no aparelho (notaRanking, motor.js), porque o recorte e
  o que cada um segue só existem lá; o servidor guarda apelido, curso e nota
  (perfis.ranking_*) e a função ranking() monta a lista.
- A primeira versão (não publicada) tinha aparecer opcional, botão no
  Início e revisão de assunto bloqueado sem perder ponto. Francisco mudou
  antes de publicar: "Todos aparecem, coloca apelido na criação da conta.
  Para quem já criou, copia do nome. Tem que aparecer no menu inferior.
  Entre estatísticas e ajustes. A revisão de um assunto ainda bloqueado
  perde ponto sim se vencer a revisão por mais de 7 dias".
- Quem parou de estudar continua na lista, mas sem posição nem nota: a nota
  é mandada pelo aparelho e congelaria no valor do último uso.
- Contas cujo nome é o começo do e-mail (cadastros antigos) não copiaram o
  nome como apelido, para o e-mail não aparecer no ranking.
- Ensaio do SQL no banco de verdade, desfeito no fim: anon não executa,
  nota 150 é recusada, conta parada há 24 dias vem sem posição.

---

## PRF com as matérias que o app já tem (v363, 23/12)

- Francisco (23/12): "Pode colocar as matérias que já tenho no curso da prf.
  Respeitando os temas pedidos. No futuro melhorarei o conteúdo" e "Não crie
  cartoes novos ainda".
- Recorte pelo conteúdo programático do Edital nº 1/2021 (item 24), sem
  cartão novo: Inglês (sem vocabulário de bordo), RLM (sem lógica
  proposicional, que o programa de 2021 não cobra), Informática (sem
  editor, hardware e LGPD), Física (só Dinâmica), um bloco guarda-municipal
  com Trânsito (só CTB), Penal, Processo Penal, Leis Especiais e Direitos
  Humanos, e Direito Administrativo e Constitucional. Ética e Cidadania e
  Geopolítica ficam sem matéria. A quantidade de questões de cada bloco vem
  do caderno de 2021.
- Uma matéria não pode estar em dois blocos, então o Bloco II (Trânsito) e a
  parte penal do Bloco III viraram um bloco só, o da matéria guarda-municipal.
- A Física tem `trava_externa` em Integrais (pelo ASON). Com a PRF, Integrais
  fica fora do recorte e a Física nunca abriria: a trava passou a não valer
  quando o tópico exigido está fora do recorte das provas seguidas.

## Questões que você sempre erra: lista compacta (v362, 23/12)

- Francisco (23/12): "Arrume a forma como é listada as questões que sempre
  erro. Deixou as estatísticas muito grande".
- Antes eram até 15 questões, cada uma com até 90 caracteres do enunciado
  (duas ou três linhas no iPhone) e mais uma linha de matéria e assunto.
- Agora cada questão ocupa uma linha só (o enunciado é cortado pelo CSS, com
  reticências), com "erros de respostas" à direita; aparecem as 3 mais
  erradas e o resto fica recolhido em "Ver as outras N" (todas, sem o teto
  de 15). Matéria e assunto saíram da tela. O texto de explicação ficou
  mais curto.

## Pessoas: uma pessoa por tela, com Salvar (v361, 23/12)

- Francisco (23/12): "Quando eu vou editar uma pessoa, continua aparecendo as
  outras, não tem opção de salvar, aparece editar nome sem eu pedir".
- Antes, "Editar" abria o editor dentro do cartão, no meio da lista, com o
  campo de nome já aberto, e cada caixa gravava sozinha ao tocar.
- Agora "Editar" abre a tela só da pessoa (título = nome, "‹ Pessoas"
  volta), nome como texto com "Mudar nome", caixas mudam um rascunho e
  "Salvar alterações" grava tudo de uma vez (nome, liberar em lote, tirar um
  a um). Sair com mudança pede confirmação, também pela barra de navegação.

## Português da PRF: resto dos 4 PDFs grandes (só banco, 23/12)

- Francisco (22/12): "Tente até conseguir esses pdfs grandes. Para fazer tudo
  e publicar junto" e, depois de ver só até a página 80, "Não pedi para fazer
  com os pdfs que faltavam?". O conector do Drive não passa disso (download
  recusa acima de 10 MB; leitura para na página 80); ele mandou os 4 PDFs no
  chat em 23/12 e foram lidos inteiros, da página 78 em diante.
- Saíram 31 cartões de Português (conectivos 8, pontuação 8, semântica e
  coesão 8, interpretação 7), só com pontos que as questões comentadas cobram
  e que nenhum cartão cobria (adversativa x concessiva, logo temporal, como
  causal, porquanto, enquanto = na condição de, não obstante, quando
  condicional, desde que temporal; vírgula antes de e, adverbial posposta,
  aspas, deslocamento, ponto antes de subordinada, ou seja, dois-pontos
  explicativos, vírgula de elipse; possessivo, elipse, este/aquele, lá,
  ordinais, hiperônimo em cadeia, cujo/onde, falsos antônimos; causa
  invertida, conceito vizinho, grau x totalidade, generalização, restritiva,
  hipótese x informação, reescrita que cria causa).
- Recorte da PRF: 594 cartões (570 de Português e 24 de redação oficial), 342
  deles já no estudo da GCM. Seguindo GCM e PRF juntos, o Português da GCM vai
  a cerca de 576 cartões até 31/01.
- Conferido com o Edital nº 1/2021 (último publicado; sem autorização nem
  banca nova até 9/12/2026): os 7 itens de Língua Portuguesa estão no
  recorte. Faltavam os termos da oração (item 5.2/5.3): Francisco, 23/12,
  "Incluir e publicar" → `Sintaxe` entrou inteira no bloco `lp` da PRF
  (+55). Recorte: 649 cartões (625 de Português e 24 de redação oficial).

## Português da PRF pré-edital (v360, 22/12)

- Francisco (22/12): "crie a matéria de português para prf", sem "uma
  quantidade absurda de cartões", e "Crie usando os pdfs 1 por 1". Os 11 PDFs
  dele (Português para PRF, Estratégia) foram abertos um por vez. Os de
  conectivos, pontuação, semântica e interpretação passam de 10 MB: o
  download do Drive recusa, e o texto veio pela leitura do Drive, que para na
  página 80 (desses quatro ficaram sem leitura as páginas 80 em diante, quase
  só questões comentadas e, em conectivos, concessivas e consecutivas).
  Saíram 91 cartões de Português e 7 de redação oficial, nos tópicos que já
  existiam.
- O curso `prf` ganhou o bloco `lp` (portugues + redacao). As 18 questões são as
  da prova de 2021 (itens 9 a 26: 13 de texto e gramática, 5 de redação oficial),
  não de edital novo; o programa é o do Edital nº 1/2021 (Cebraspe). Recorte:
  tópicos inteiros onde o Cebraspe mais cobra e, no resto, os cartões que a GCM
  já usa mais os novos. 563 cartões, 342 deles já no estudo da GCM.
- Sem `duracaoMin` nem regra de aprovação, o simulado segue desligado
  (pintarSimuladoInicio e o botão olham `duracaoMin`).
- Seguindo GCM e PRF juntos, o cronograma de Português da GCM passa de 331 para
  cerca de 545 cartões até 31/01, mesmo com foco na GCM (recorteDaFila une os recortes de
  todos os concursos seguidos). Por isso a recomendação é seguir a PRF só depois
  da prova da GCM.

## Curso da PRF cadastrado vazio (v358, 22/12)

- Francisco (22/12): "Crie um curso da Policia Rodoviária Federal pré
  edital. Mas pode deixar vazio por hora" e, para a data, "metade do ano que
  vem". Entrou em `concursos.json` como `prf`, com `blocos` vazio,
  `aprovacao` vazia, sem `duracaoMin` e data 30/06/2027 marcada como
  estimativa dele (regra 11: nada de edital inventado).
- Ninguém passa a segui-lo sozinho: o administrador marca em Ajustes, e a
  conta comum só vê se ele liberar em Pessoas. Com a GCM junto, o foco e o
  cronograma seguem na GCM (prova mais próxima).
- Seguindo só a PRF, a tela do simulado mostrava "0 questões · NaN horas" e
  "Aprovação undefined". Agora avisa que o simulado aparece quando sair o
  edital.

## Questão não vista com revisões pendentes no topo (v357, 21/12)

- Francisco (21/12, 04:43): "Eu não tinha nenhuma nova, mas apareceu uma". O
  topo dizia "Revisões 4 · Hoje: 162", sem novas, e veio o de55794d83 (CPP
  art. 303) como "Não vista".
- Causa (conferida em eventos_resposta): as 4 revisões eram questões novas
  erradas nos 4 cartões anteriores, esperando a repetição em S.pendentes (5 a
  10 cartões à frente). O lote acabou ali; montarLoteSessao() tirava as 4 por
  já estarem na sessão, a parte de hoje estava zerada, e o lote vazio abria o
  "continuar estudando", que traz questão não vista.
- Correção: o "continuar estudando" só abre quando não há revisão vencida
  dentro da sessão; com ela, o lote volta vazio e seguirSessao() serve a
  repetição. Se alguma revisão vencida ficar na sessão sem repetição marcada,
  ela volta antes da tela de fim.

---

## Novas questões no topo e degradê dos botões mais curto (v356, 20/12)

- Pedido do Francisco (20/12): "Gostaria que adicionasse também quantas
  questões novas faltam para fazer no topo. E diminua um pouco o degradê para
  não atrapalhar na visualização".
- O canto da tela de questão passou de "Revisões 2 · Hoje: 155" para
  "Revisões 2 · Novas 10 · Hoje: 155". "Novas" é a mesma conta do cartão
  "Cronograma de hoje" (novasQueFaltamHoje) e some quando zera, como as
  revisões. Cada pedaço fica inteiro; se não couber no iPhone, a linha quebra
  entre os pedaços.
- O único degradê do app é o da barra de botões de baixo (Próxima etc.): a
  faixa que desbota por cima do texto caiu de 28% para 12% da altura da barra.

## Direito, Informática, Raciocínio Lógico e Específicos na ordem da IDIB (20/12)

- Pedido do Francisco (20/12), depois da v355: "Faz nas outras, mas leve em
  conta as particularidades que tem em um concurso municipal".
- Contagem em 4 provas de guarda municipal da IDIB (Maxaranguape/RN 2026,
  Ipu/CE 2026, Ceará-Mirim/RN 2024 e Araguaína/TO 2020). O que só Angra cobra
  (lei da GCMAR, Regime Jurídico Único, usinas nucleares, Mata Atlântica e
  Zona Costeira) não tem como ser contado em provas de outros municípios:
  entrou pelo espaço que o Anexo II dá a cada item. Nenhuma das 4 provas cobrou
  a lei da guarda do próprio município; Ipu cobrou 5 questões de história
  local, que o edital de Angra não tem. Contas e razões no 'criterio' de cada
  matéria em banco/requisitos.json.
- Mudanças maiores: Trânsito (14 questões nas 4 provas) saiu do último lugar
  de Específicos para o segundo; Internet subiu para logo depois de Hardware
  em Informática; o setor nuclear e o meio ambiente subiram em Constitucional
  (particularidade de Angra); Lógica passou para antes de Análise
  combinatória em Matemática, e dentro dela sequências e associação abrem
  antes de proposições. Lógica não virou a raiz de Matemática: os concursos
  da Marinha começam pela aritmética e os testes do motor usam essa raiz.
- Só banco/requisitos.json mudou (sem VERSAO nova). Só a conta do Francisco
  estuda essas matérias (tabela acessos, 20/12).

---

## Português na ordem do que mais cai na IDIB, com interpretação em quatro níveis (20/12, v355)

- Pedidos do Francisco (20/12): "Interpretação de texto cai muito. Avalie a
  possibilidade de colocar no início da matéria, mesmo que tenha vários
  niveis que vão se desbloqueando conforme eu vá aprendendo outros
  tópicos. Gostaria que fizesse mais questões também" e, depois, "Avalie os
  tópicos que mais caem na idib e defina a ordem de aprendizagem baseado
  nisso. Para que eu aprenda primeiro o que mais cai, mas seguindo uma ordem
  que eu consiga aprender".
- Contagem: 128 questões de Português de 12 provas de nível médio da IDIB
  (2024 a 2026), pelos assuntos do QConcursos e, em três provas, pelo PDF. A
  conta e as provas estão no 'criterio' de Português em banco/requisitos.json.
  Antes, a fila seguia a progressão clássica (Gramática, Classes de palavras,
  Fonética, Acentuação, Ortografia, Semântica... e Interpretação de texto no
  fim, último dos 24 tópicos do recorte da GCM).
- O tópico único "Interpretação de texto" virou quatro (ideia central;
  inferências; pressupostos e subentendidos; tese e gênero). Os 45 cartões
  antigos foram redistribuídos (mesmos ids, só t e n mudaram; o subtópico
  "Inferência e coesão" saiu), entraram 30 cartões novos com textos curtos
  originais, todos no recorte da GCM, e o resumo de estudo virou quatro.
- Achado no caminho: grauAberto() media o degrau no tópico inteiro, mas o
  recorte de Português da GCM é por id. Cartão de nível 1 fora do recorte
  nunca aparece, e segurava para sempre o nível 2 do recorte: 74 das 331
  questões de Português da GCM ficavam presas para a conta dele. Desde a
  v355 o degrau é medido no recorte quando o trecho tem cartão nele, a mesma
  régua que topicoAberto() já usava (motor.js, degrauNoRecorte; também na
  escada e na tela Matérias).

---

## Porcentagem no gráfico das Estatísticas (20/12, v354)

- Pedidos do Francisco (20/12): "Em estatística, seria interessante ter
  porcentagem no gráfico" e "Troque os termos novas e travadas por não
  vistas e bloqueadas". A rosca do card "Questões estudadas" ganhou o % de
  cada fatia na legenda (arredondado pelo maior resto, soma 100%; fatia
  pequena com questão aparece "<1%") e o % em dia no meio do anel. Na
  legenda, "Novas" virou "Não vistas" e "Travadas" virou "Bloqueadas"; na
  tela Matérias, "nível N travado" virou "nível N bloqueado", e o selo da
  questão nunca respondida virou "Não vista" ("Troque e publique"). O
  "novas questões" do cronograma ficou (escolha dele, 19/12). O que
  é contado não mudou. As barras dos 7 dias ficaram sem %: o acerto por dia
  (E.diasCertas/diasTotal) soma todas as matérias, e as barras contam só as
  inscritas.

---

## Card do cronograma numa tela só (20/12, v353)

- Pedido do Francisco (20/12): "remover as matérias do painel do
  cronograma", "Já deixa as revisões e as novas programadas" e "Em vez de
  aparecer só as revisões e depois aparecer as novas". O card de 19/12 tinha
  duas fases (só revisões por matéria, depois novas por matéria). Agora
  mostra os dois totais juntos e nenhuma lista por matéria; a barra conta o
  que já saiu hoje contra o que falta. O aviso da trava dos tópicos ficou.
  A lógica do cronograma e a tela Ajustar não mudaram.

---

## Glossário de siglas e normas (19/12, v352)

- Pedidos do Francisco (19/12): "Sempre que tem uma sigla como “MJSP”,
  gostaria que colocasse entre parênteses por extenso. E sempre que tiver o
  número de uma lei, gostaria que falasse se é municipal, estadual ou federal
  e o nome dela", e depois "Padronize a forma como escreve a lei". Ele
  escolheu o glossário em vez de reescrever os cartões: 242 das 340 questões
  com norma a têm no enunciado, e reescrever trocaria 242 ids. Primeira
  leva: as 57 normas e 72 siglas das matérias do GCM; SUS, Saúde Pública,
  Enfermagem e Marítimo ficam para a segunda.

## Leva de 19/12: peso da prova, Direito separado e "Exercícios de Aprendizagem" (v351)

- Pedidos do Francisco (19/12), juntos num plano que ele aprovou ("Sim, com
  A e glossário"): novas questões de qualquer matéria contam para o dia;
  peso da matéria na prova; Direito Administrativo e Constitucional em duas
  matérias; painel com revisões por matéria e depois as novas; revisões que
  faltam ao lado de "Hoje"; "Limite máximo de questões por dia"; o app
  virou "Exercícios de Aprendizagem" e "novos" virou "novas questões".
- Modelo de redação sumia do cronograma: na v350 o rateio dividia as novas
  pelo que faltava em cada matéria, e 21 de 1.054 davam 0 no dia; o card
  escondia linha com 0. A escolha "Meta de 53" (somar por cima) tinha ficado
  de fora da v350. Voltou como grupo próprio no cronograma.
- Peso: duas formas simuladas com os números dele. Dividir cada dia pelo
  que falta × peso deixava Raciocínio com 20 novas por dia na última semana;
  ficou a de terminar antes as matérias de mais peso.
- Direito: `direito-adm-const` virou `direito-administrativo` (119) e
  `direito-constitucional` (117), pela divisão do Anexo II (nucleares, Livro
  Azul e Susp ficam em Constitucional). Mesmo id em cada cartão;
  `migrarDireitoSeparado()` renomeia escada, resumos e contagem por dia. As
  duas filas de tópicos andam em paralelo.
- Questões: 3ade9b787f (perseguição) virou 91e71e7a70, com a conduta no
  enunciado e o crime nas alternativas, sem o número do artigo ("só ajuda a
  decorar o numero do artigo e confunde a memória"). eeaa525910
  (desistência voluntária): a correta diz "sem tentativa de homicídio" e a
  explicação não afirma mais o crime de disparo, que a Lei 10.826 só pune em
  lugar habitado ou via pública e quando não é meio para outro crime.

## Cronograma no lugar da meta (dezembro/2026, v350)

- Pedido do Francisco (19/12): "Elabore um plano para modificação do app.
  Onde se remove a sequência de estudo, remove a meta e transforma em um
  cronograma (parecido com o do monster concurso) onde é possível ajustar a
  quantidade de questões para conseguir ver tudo até a data estipulada".
  Plano aprovado com as escolhas dele: corte por percentual + tópicos
  desligados, novos param 5 dias antes da prova, todas as matérias juntas,
  "quero que recalcule automaticamente. Caso eu estude mais uma que outra"
  e "manter o bloqueio dos topicos".
- Antes: meta fixa de 50 (53 com o Modelo de redação) rateada por peso do
  edital, revisão disputando a mesma capacidade do dia, card de dias
  seguidos batendo a meta, aviso por matéria batida. Números dele no dia:
  1.035 de 1.376 cartões do GCM por ver, 43 dias até a prova; ver tudo dava
  uns 28 novos e ~175 cartões por dia com revisão, contra ~120 que ele fazia.
- O "continuar estudando" deixou de trazer cartão novo fora do recorte do
  edital: com um concurso só, ele trazia, e esse cartão nunca voltava na
  revisão (corte da v338).

## Excluir conta, Administração num botão só e modelo de redação avulso (dezembro/2026, v349)

- Pedido do Francisco (19/12), logo depois da v348: "Quero que tenha a opção
  de excluir alguma conta. Com confirmação. Junte as opções de administrador
  para não ficar tão bagunçado. Quero que separe a redação de modelo de
  redação. Deixe modelo de redação como uma matéria avulsa."
- O início tinha até cinco botões de administração soltos (Revisar
  propostas, Reportes, Correções, Pessoas, Painel). Viraram um botão
  "Administração" com uma tela de lista.
- Excluir conta: function `excluir_conta()` no servidor; antes de apagar,
  solta as colunas que só assinam decisões da pessoa (aprovado_por,
  revisado_por, resolvido_por), que travariam o delete.
- Os 32 cartões do modelo (subtópicos "Modelo: texto fixo" e "Modelo:
  lacunas e curingas" de Redação) foram para `modelo-redacao`, com os tópicos
  "Texto fixo" e "Lacunas e curingas". Mesmo enunciado, mesmo id: o
  progresso ficou. O texto fixo passou de nível 2 para 1, porque no tópico
  novo ele é o primeiro degrau (antes o nível 1 era o resto do tópico).
- Como avulsa comum, o modelo tirava 1 cartão por dia de Português, Direito
  e Guarda Civil (meta fixa em 50 rateada). Ele escolheu "Meta de 53": o
  modelo soma por cima (`metaPorFora` em materias.json) e as outras matérias
  ficam como estavam (Port 8, Mat 4, Dir 15, Info 4, GCM 15, Red 4 + Modelo 3).

## Cadastro com nome e acesso liberado por pessoa (dezembro/2026, v348)

- Pedido do Francisco (19/12): cadastro com nome, e ele, como administrador,
  libera cursos e matérias avulsas para quem quiser, em vez de todo mundo ver
  tudo. Mostrados dois caminhos: corte só na tela (as questões seguem
  públicas em `banco/*.json`) ou bloqueio de verdade (questões servidas pelo
  Supabase com RLS por conta). Ele escolheu o primeiro ("Coloca o 1") e
  pediu também para poder mudar o nome das pessoas e tirar cursos e matérias.
- Antes, o nome do perfil era a parte do e-mail antes do @ (o cadastro só
  pedia e-mail e senha), e toda conta aprovada via todos os concursos.
- "Aprovar contas" virou "Pessoas": pendentes, contas e recusadas numa tela
  só, com editor de nome e caixas de liberar. Tabela nova `acessos`.
- Carga inicial: 2 contas ficaram com o que estudavam (um concurso; duas
  matérias avulsas); 3 contas aprovadas não seguiam nada e ficaram sem nada
  liberado, à espera dele.

## Releitura de resumos limitada a 5 por dia (dezembro/2026, v347)

- Pedido do Francisco (19/12): ler no máximo 5 resumos por dia; o resto
  espera os dias seguintes, em ordem. Corrigiu na hora: "Na verdade não como
  meta. Mas só mostre essa quantidade" — então não tem banner, meta nem
  contagem; o card "Resumos para reler" só mostra até 5.
- `resumosParaReler()` passou a devolver os 5 que venceram há mais tempo,
  menos os já relidos hoje (`E.releiturasDoDia = {dia, n}`). O que sobra
  continua vencido em `resumosVencidos()` e sobe na fila por ter a data mais
  antiga. Só a releitura mudou: cartões e a divisão do estudo ficaram iguais.

## Tema noite e letra maior (dezembro/2026, v346)

- Pedido do Francisco: dor de cabeça em sessões longas de estudo, que muitas
  vezes são de madrugada, embarcado. O app só tinha tema claro, com cartão em
  branco puro.
- Agora o app segue o modo escuro do iPhone (`prefers-color-scheme:dark`):
  fundo cinza-escuro #121517, cartão #1B1F22, texto #E4E8E6 (13:1) e
  secundário #A2AEB4 (7:1). Sem preto puro nem branco puro (Material Design),
  contraste dentro do que a Apple pede (mínimo 4,5:1, ideal 7:1). Não tem
  chave própria no app: a Apple recomenda respeitar a escolha do sistema. As
  cores que eram fixas no CSS (#fff, #E7ECE8 etc.) viraram variáveis para o
  tema trocar tudo num lugar.
- Letra: enunciado 18px/1.55, alternativa 17px/1.45, explicação 16px/1.55.
- Um lembrete de pausa a cada 20 min (regra 20-20-20) chegou a ser feito e
  mostrado; ele pediu para tirar, e não foi publicado.

## Domínio conta a matéria inteira (dezembro/2026, v345)

- Pedido do Francisco: o "Domínio por matéria" contava só cartões já vistos,
  ordenava pela caixa média, da menos para a mais dominada, e a barra era
  acurácia. Uma matéria com 10 cartões vistos e bem revisados aparecia como
  dominada mesmo com 250 ainda por ver, e não dava para saber onde focar.
- Agora é `dominioDe()` (motor.js): todos os cartões da matéria no recorte,
  vistos ou não; cada um vale (caixa − 1)/7, nunca visto e caixa 1 = 0, caixa
  8 = 100%; a matéria é a média. A fórmula foi proposta por ele (cartões
  divididos pelas caixas), com a caixa 1 valendo 0 porque é onde o erro joga
  o cartão. Barra em 3 partes (dominado = caixa 5+, em andamento, não visto)
  e ordem do maior para o menor, nas matérias e nos assuntos; assunto ainda
  travado aparece com 0%. A acurácia saiu desta seção.

## Estatísticas só do que a pessoa segue (dezembro/2026, v343)

- Pedido do Francisco: as Estatísticas mostravam o banco inteiro das matérias
  carregadas e tudo o que já tinha sido respondido. Seguindo só o GCM de
  Angra, "Questões no app" dava ~3.160 quando o recorte do edital tem ~1.320,
  e metade das "Já vistas" era Aritmética e Classes de palavras de antes do
  recorte.
- Agora a tela conta só cartão de matéria inscrita e, dentro dela, do recorte
  (`filtroInscricao()`, o mesmo corte da v338 na fila): totais, acurácia
  geral, caderno de erros, questões que sempre erra, em espera, gráfico de
  estado e domínio por matéria. O gráfico de 7 dias conta só matéria
  inscrita (o dia não guarda o tópico); "Acurácia hoje" segue o total do dia.
  Nada é apagado: a resposta antiga volta a contar se a prova voltar a ser
  seguida. O caderno de erros e a revisão das que sempre erra trazem o mesmo
  recorte, para o número da tela bater com o que a sessão entrega.

## Matéria some da sessão aberta ao bater a meta dela (dezembro/2026, v342)

- Relato de uso: depois de bater a meta diária de Guarda Municipal, a sessão
  aberta seguiu trazendo cartões dessa matéria; fechar e abrir o Estudar
  resolvia. Conferido no banco: no dia, as 7 respostas de Guarda Municipal
  além da cota eram todas revisão.
- Causa: o lote de abertura deixa a revisão de uma matéria ocupar o espaço
  que as outras ainda não usaram (revisão atravessa a fronteira do bloco,
  setembro/2026), e o lote só era remontado quando acabava. Reabrir monta o
  lote com a cota daquela matéria já fechada, por isso parava. Não veio da
  v340: com as rodadas de 10, o "Mais 10" também seguia o mesmo lote.
- Correção: `registrar()` remonta o resto do lote na resposta que fecha a
  cota de uma matéria (`cotaFechouAgora()`). A revisão dela que sobrar volta
  quando todas as metas do dia fecharem, ou no dia seguinte. Isso deixa de
  valer o "nenhum cartão novo enquanto houver revisão pendente de qualquer
  matéria" para a matéria que já bateu a meta: ele pediu a matéria parada.

## Cartões de 1 em 1, sem rodadas de 10 (dezembro/2026, v340)

- Desde a sessão contínua, o "Estudar" pausava a cada 10 respostas numa tela
  de rodada ("Rodada concluída", "Mais 10", "Parar") e o botão da tela
  inicial dizia "Estudar 10" ou "Revisar 10 de 34". Ele pediu para acabar
  com isso: os cartões vêm de 1 em 1 até a pessoa sair ou acabar o dia.
- No lugar do "3/10" no canto, a contagem do dia ("Feitas hoje: 22") ao lado
  de "Novo"/"Revisão", em todos os modos, inclusive no estudo de uma matéria
  ou assunto, onde antes só aparecia o número do cartão na sessão.
- v341: ele pediu a contagem de volta no canto, em cima do id ("Hoje: 22"),
  e um botão menor para "Abrir a versão atual" na tela de atualização.
- A tela da rodada virou só a tela final do "Estudar" ("Tudo feito por
  hoje"); "Atraso zerado" passou a ser um aviso na hora em que acontece. A
  ordem e o espaçamento dos cartões não mudaram.

## Atualizar ao abrir, Ajustes enxutos e Estatísticas por matéria (dezembro/2026, v339)

- **Atualização:** a versão nova era baixada com o app já aberto e, ao
  terminar, recarregava a página no meio do que a pessoa fazia; e cada versão
  rebaixava os 3+ MB do banco inteiro, lento na internet do navio. Agora a
  instalação baixa só o banco que falta, e ao abrir com versão nova aparece
  "Atualizando o app…" com o botão "Abrir a versão atual". Pulou ou estava
  numa sessão: aviso "Versão nova pronta" no topo, sem recarregar sozinho.
- **Ajustes:** três cartões (o que você estuda, conta, este aparelho) e
  "Apagar progresso" recolhido. As listas de concursos e matérias ficam
  fechadas, com o que a conta segue escrito no topo.
- **Estatísticas:** "Domínio por assunto" (uma lista longa de assuntos de
  todas as matérias misturados) virou "Domínio por matéria", e cada matéria
  abre os assuntos dela.

## Revisões fora do recorte paravam o contador (dezembro/2026, v338)

O botão "Revisar X de N" e a lista de revisões por dia contavam a revisão de
toda matéria seguida, mas a sessão só entrega a que está no recorte do
edital. Quem seguia só o GCM via ~150 revisões atrasadas (Aritmética fora dos
subtópicos do edital, Classes de palavras e Gramática fora dos 299 cartões de
Português, todas respondidas antes do recorte) que nunca apareciam, e o número
não descia. Agora fila() e revisoesPorDia() só contam revisão dentro de
recorteDaFila(); o cartão de fora fica guardado e volta se a pessoa seguir uma
prova que cobre o tópico.

## Cinco melhorias de dezembro/2026 (v337)

- **Questões que você sempre erra:** cartão com 4+ erros e 40%+ de erro ganha o
  selo "Você costuma errar" (sai com 3 acertos seguidos) e entra numa lista nas Estatísticas, com sessão
  própria (modo "teimosas"), separada do Leitner.
- **Bônus de revisão atrasada:** acertar um cartão vencido há dias conta metade
  do atraso como intervalo aguentado (estilo Anki), podendo pular caixas.
- **Armazenamento:** o app pede armazenamento permanente ao Safari e mostra um
  aviso fixo enquanto uma resposta não grava; antes era um toast que sumia.
- **Uma sincronização só:** saiu o botão "Sincronizar agora"; o app sincroniza ao
  abrir, a cada resposta, ao voltar para a tela, ao voltar a internet e a cada
  minuto enquanto houver resposta pendente. O backup por arquivo/texto (para
  e-mail) ficou só no offline.html, que não tem conta.
- **Resumo para reler:** o resumo lido vira cartão de releitura em 1, 3, 7… dias
  ("Lembrava bem" sobe de caixa; "Tinha esquecido" volta para 1 dia). Resumos
  já lidos entram 3 por dia. A agenda fica só no aparelho (não vai para a conta).

## Recorte do edital na fila (novembro/2026)

Apareceu ao cadastrar o GCM de Angra dos Reis, cujo Raciocínio Lógico recorta a
Matemática em Lógica, contagem, probabilidade e quatro subtópicos de Aritmética.
Simulando alguém que segue só essa prova e acerta tudo, nenhum cartão do recorte
abria: Lógica fica no fim da fila, atrás de Álgebra, Funções e do Cálculo do ASON,
e os subtópicos de Aritmética ficam atrás de outros que a prova não cobra. Como o
que está fora do recorte nunca entra na sessão, a base dele nunca era dominada.

O CFAQ já tinha o mesmo defeito sem ninguém notar: Juros, fora do recorte dele,
segurava o resto da Aritmética, e quem seguia só o CFAQ empacava ali, com 473 dos
976 cartões do recorte alcançáveis. A fila passou a tratar o trecho fora do
recorte como transparente.

O mesmo cadastro trouxe três matérias sem cartão nenhum, e a meta reservava 38 das
50 questões do dia para elas. Matéria vazia saiu do rateio, em vez de se repetir o
caminho do ASON, que só foi cadastrado depois de ter cartão.

## Base para CDM, ELT e ASON (novembro/2026)

A prova de ASON de 2026 mudou o desenho do preparatório. CDM e ELT cobram 3º ano
do médio, mas o ASON cobra Cálculo, Álgebra Linear e Física universitária, que o
banco não tinha. A primeira ideia era Cálculo como matéria separada; ficou no fim
da fila de Matemática, porque assim a própria fila segura o conteúdo até a base
estar dominada, sem código novo, e um recorte mantém CDM e ELT fora dele.

O ASON só foi cadastrado depois de existirem Cálculo e um primeiro lote de Física:
matéria sem cartão com cota na meta deixaria o dia impossível de fechar.

## Foco numa prova sem esquecer as outras (novembro/2026)

O pedido veio de um plano novo de estudo: montar base para CAAQ-CDM, CAAQ-ELT e
ASON ao mesmo tempo e, quando sair um edital, focar nas matérias daquela prova e
só revisar o resto. O escopo existente fazia a primeira metade: ao escolher uma
prova, a sessão montava apenas os blocos dela, e a revisão das outras matérias
sumia até a pessoa abrir cada uma na tela Matérias ou fechar a meta do dia.

Daí o bloco `soRevisao`. O primeiro desenho dava a ele a cota inteira do peso, e
isso deixaria a meta impossível de fechar nos dias com pouca revisão vencida; por
isso a cota para no que há para fazer. Dois filtros iniciais caíram porque os
testes de mutação mostraram que não mudavam nada: a saída antecipada para um
concurso só e um segundo filtro de bloco vazio.

## Revisão das explicações de Matemática (outubro/2026)

Em 25/10, a partir de quatro cartões fotografados no app, o pedido foi ter em
toda a Matemática "de forma bem didática a forma de resolver na explicação".
Três coisas saíram dessa revisão, além das explicações reescritas:

- **Potenciação não existia como subtópico**, embora o Anexo III do CFAQ a
  cite e a Radiciação já cobrasse expoente negativo e fracionário. Entrou na
  fila logo depois de Operações e expressões numéricas, com o porquê de cada
  regra contado em fatores. Fatoração em números primos, que não tinha
  nenhum cartão de nível 1, ganhou a base (quadrado perfeito, número de
  divisores).
- **Três cartões ensinavam errado.** `c88ee0a066` dava 17h45min30s para uma
  travessia de 12.930 s a partir das 14h20 — a explicação somava 10.800 +
  1.530, que é 12.330; o certo é 17h55min30s. `879ac4c175` tinha duas
  alternativas de mesmo valor, (4/3)π(16³ − 15³) e (2.884π)/3. O cartão do
  45 dizia, numa nota, que 45 × 15 dá quadrado perfeito (dá 3³ × 5²).
  Nenhum dos três era pegável pelo `validar`.
- **`validar --rascunho` não deixava criar subtópico novo com a fila dele.**
  O `testar.js` lia só o banco em disco: com a fila nova, ele acusava
  subtópico inexistente; com a fila velha, o validador acusava subtópico fora
  da fila. Desde então o rascunho chega ao motor por `TESTAR_RASCUNHO`.

A revisão também achou cartões de exercício repetidos com os mesmos números
e só o rótulo trocado — `987ac9721a` (torcedores, 23 + 23 + 15 − 6 − 5),
`9cabb3e314` (convés 8-5-5) e `161f7c8b41` ((x² − 4)/(x − 2)). Com o aval do
dono, foram fundidos em `83c9849b77`, `ba0f491a67` e `7d830969dd`. Não havia
caminho para isso: nenhum script tirava cartão do banco, e editar à mão fere
a regra 9. O `reescrever-questoes.ps1` ganhou a tabela `$FUNDIR`, que tira o
cartão e põe o par em `reescritas.json`, onde o `migrarReescritas` já sabia
levar o histórico para um id que existe. Na primeira versão, a linha tirada
virava linha em branco (no PowerShell, `$null` num vetor de texto vira
texto vazio); hoje ela sai pela posição.

Os três cartões de Português que dependiam do texto inteiro — duas questões
de interpretação da crônica de Rubem Braga e uma da reportagem da
'Ruaologia' — viraram perguntas sobre um trecho curto citado no enunciado,
pelo mesmo script.

## Saúde Pública criada, e os testes param de nomear matéria (outubro/2026)

Em 26/10 entrou a matéria avulsa `saude-publica`, de uma disciplina EAD de
faculdade: 153 cartões em 15 tópicos, tirados de cerca de 55 questões únicas
com gabarito comentado das quatro unidades (história das políticas de saúde,
processo saúde-doença, epidemiologia e vigilância, atenção primária e ESF).
Como na matéria anterior de curso próprio, o formato "I, II e III" virou um
cartão por afirmativa, e a fonte de cada fato foi a primária (CF/88, Leis
8.080 e 8.142, PNAB, Alma-Ata, Leavell e Clark, Lalonde), não só o gabarito.

Ficaram de fora os itens do gabarito que se contradizem ou contrariam a
fonte: "só a afirmativa I está correta" quando o próprio comentário diz que
a I é falsa; Laframboise com "biológico, físico e psíquico" (o comentário e
o modelo têm quatro campos); Leavell e Clark com quatro níveis de prevenção
(a quaternária é de Jamoulle, 1986); prevenção secundária como "eliminar
causas e fatores de risco" (isso é primária); duas respostas diferentes para
o papel da rede de serviços na vigilância; "concentração de renda" como
área de risco; "redução da desigualdade" aumentando a suscetibilidade; a
epidemia de "sarampo" do século XVII, que a historiografia registra como
varíola; e "educação em saúde" definida com a definição de educação
permanente. Os fatos que a matéria SUS já cobre (Lei 8.142, art. 196, PNAB)
entraram de novo, por decisão do dono, com enunciados próprios.

No mesmo pedido, a exigência de que excluir uma matéria não afete outra
levou a uma mudança nos testes: os que só precisavam de "uma avulsa
qualquer" tinham o nome escrito (Biologia Celular, depois Morfofuncional,
depois Enfermagem do Trabalho e as de Eletrotécnica), e cada exclusão os
quebrava e travava o commit. Agora pedem `APP.avulsasDeTeste()`, que escolhe
do `materias.json` na hora.

## Ciências Morfofuncionais excluída (outubro/2026)

Em 26/10 o dono do projeto pediu para excluir a matéria avulsa de curso
próprio (261 cartões, 13 figuras geradas por `figuras/morfofuncional.py`,
fila de 16 tópicos). Saíram arquivo, figuras, gerador, fila e entrada em
`materias.json`. Os testes do motor que a usavam como exemplo de matéria
avulsa — e de matéria sem grafo conceitual — passaram a usar Enfermagem do
Trabalho, que é avulsa e também não declara `requisitos_conceituais`. O
conteúdo continua no git, no commit 8198fda.

## Psicologia e Biologia Celular excluídas (outubro/2026)

Em 13/10 o dono do projeto pediu para excluir as duas matérias de vez, contra
o que a regra 12 previa até então (o banco fica mesmo sem concurso).
Psicologia estava vazia desde que o cargo da Transpetro saiu de
`concursos.json`; Biologia Celular tinha 144 cartões, 7 figuras e fila
própria, de um curso que deixou de ser estudado. Saíram arquivo, figuras,
fila e entrada em `materias.json`; os testes do motor que usavam Biologia
Celular como exemplo de matéria avulsa passaram a usar Ciências
Morfofuncionais. A regra 12 ganhou a ressalva de que excluir é decisão do
dono, e o conteúdo continua recuperável pelo git (commit anterior a esta
exclusão).

## O aprovador importava o progresso de todo mundo (outubro/2026)

O pull pessoal (`puxarPaginado()`, eventos e simulados) nunca filtrou por
conta: contava com a RLS para receber só as linhas da própria. Em 29/08 o
Painel de desempenho criou a policy "aprovador lê tudo" — e, a partir dali,
cada sincronização de um aprovador baixava as respostas de todas as contas e
as aplicava no próprio estado como se viessem de outro aparelho: caixa,
vencimento, acertos, contagem do dia, meta, sequência, simulados. Ninguém
percebeu por mais de um mês; apareceu como "Português 10/10 (+1)" num dia em
que o aprovador não tinha estudado Português — 11 respostas de outra conta.
O log do servidor do aprovador ficou limpo (o app só envia o que a conta
responde), o estrago foi só local. Correção: filtro de conta explícito na
URL, falhando fechado sem conta. A lição virou regra no `CLAUDE.md`: policy
diz o que se pode ler, não o que é seu.

O estado já contaminado foi desfeito na versão seguinte, refazendo-o pelo log
da própria conta uma vez por aparelho de aprovador. Duas perdas aceitas: o
dia do corte em que houve resposta pré-conta perde essa parte, e um cartão
pré-conta respondido de novo depois perde os acertos/erros de antes (o log só
tem os de depois). Subtrair só o alheio, em vez de refazer, não era possível:
caixa e vencimento foram sobrescritos pelo evento mais novo, e o valor
anterior não ficou guardado em lugar nenhum.

## Ordem da revisão: caixa 1, depois caixa alta, base primeiro (outubro/2026)

Até aqui `prioridade()` ordenava as vencidas num número só, `caixa − erro×0,6
− peso×0,3`: caixa crescente, e erro e peso desempatando dentro dela. Dois
problemas apareceram ao discutir a ordem. Um cartão de base na caixa 1
tranca de novo o degrau e o tópico que dependem dele, e podia ficar atrás de
um exercício avançado da mesma caixa só por ter menos erro ou bloco mais
leve — a escada travava mais tempo que o necessário. E a caixa crescente
deixava por último justamente o cartão de caixa alta, o que mais se perde
quando esquecido.

Três opções foram pesadas: (a) caixa 1 primeiro e depois retenção da caixa
alta para a baixa; (b) inverter tudo, caixa alta primeiro e caixa 1 por
último; (c) manter a caixa crescente e só acrescentar a base. Ficou a (a).
A (b) foi descartada porque deixava para o fim exatamente o que se errou —
quem para na primeira rodada de 10 revisaria só o que já sabia — e mantinha
fechado por mais tempo o que a base errada tranca.

Virou comparação em camadas (`ordenarRevisoes()`) em vez de mais pesos no
mesmo número, para nenhum critério precisar de calibração à mão para não
atravessar o outro. `prioridade()` ficou como 6º critério. Atraso em dias foi
considerado e deixado de fora até ver como esta ordem se comporta.

## Saem Psicologia e Manutenção Mecânica da Transpetro (outubro/2026)

Ninguém mais vai prestar as duas provas, e pela regra 12 os dois concursos
saíram de `concursos.json` com os bancos intactos. `manutencao-mecanica` e
`ingles` (que só o `transpetro-psi` usava) ficaram inativas; `psicologia`
já era avulsa. Os testes do motor usavam o `transpetro-mec` como cenário em
quase todo arquivo de `testes/` — bloco grande de matéria só dele, escopo
por tópico, fila de requisitos de Mecânica —, então ele foi guardado em
`testes/concursos-fixture.json`, que `testar.js` soma ao catálogo só dentro
do teste. Reescrever ~90 casos para outro concurso trocaria o cenário que
eles provam.

## Rodadas de 10 no "Estudar" (outubro/2026)

O botão da tela inicial dizia sempre "Estudar agora", com ou sem revisão
atrasada, e a sessão contínua mostrava "12/87", com o total crescendo a cada
reabastecimento — a sensação era de estudo sem fim. Virou rodada de 10 com
pausa, mantendo a sessão contínua por baixo: voltar à lista fechada de antes
perderia o reabastecimento e a repetição agendada no meio da sessão. Junto,
o botão passou a anunciar a revisão vencida (âmbar, "Revisar 10 de 34", com
quantas a pessoa errou da última vez), e o `alert()` de "estudou tudo hoje"
deu lugar à própria tela da rodada. Cogitado e descartado: estimar tempo da
sessão (o app não mede tempo por cartão) e mensagem de culpa ou ameaça de
perder a sequência (afasta justamente quem está atrás).

---

## Peso da matéria avulsa (outubro/2026)

A avulsa entrou na meta com peso fixo de 20 (`META_MATERIA_AVULSA`), pensado
para quem estudava só avulsa. Com prova seguida, esse número não conversava
com o edital: no Enfermeiro/VR (blocos 10, 10 e 50), duas avulsas levavam 9
questões por dia cada, mais que Português (5) e SUS (4), e Enfermagem caía de
36 para 23. A média dos blocos não resolvia (o bloco grande puxa a média
para cima); o menor bloco resolve, e não muda nada onde os blocos já são
iguais, como no CFAQ. Também se cogitou trocar a meta por 10 fixos por
matéria, e foi descartado: perde o peso do edital e faz a meta voltar a
crescer a cada matéria seguida, que é o que a meta fixa de 50 tinha corrigido.

---

## Escopo por subtópico (outubro/2026)

O escopo de bloco (`blocos[].topicos`) nasceu só por tópico, com o
`transpetro-mec`, e isso bastava porque o Anexo IV de nível médio cortava
tópicos inteiros (regência, colocação, lógica). O CFAQ-MOC/MOM quebrou isso:
o edital é de 9º ano, mas os tópicos de Matemática do banco foram crescendo
com cartão de nível superior (CAAQ) dentro dos mesmos rótulos — Álgebra
passou a ter logaritmo, Lógica a ter tabela-verdade, Funções a ter inversa e
paridade. Recortar por tópico deixaria entrar cerca de 107 cartões que a
prova não cobra; recortar a menos tiraria Conjuntos, que é item do edital e
mora em Lógica. Daí a forma `"Tópico|Subtópico"` e a função `noEscopo()`,
que passou a ser a régua única: antes a mesma comparação
(`topicos.includes(q.t)`) estava repetida em oito lugares dos testes.

---

## Painel de desempenho

**Três números errados, um de cada vez, todos por confundir perguntas
parecidas.** O painel nasceu em agosto/2026 e os três primeiros bugs foram do
mesmo tipo: dois números certos respondendo a perguntas diferentes, sem nada
dizendo qual valia.

- **336 "cartões estudados" para uma conta com 69 cartões.** A primeira versão
  usou `respostas_total` de `resumo_desempenho`, que conta toda REVISÃO
  repetida do mesmo cartão. "Quantos cartões diferentes" é `estado_cartao`,
  que já é `DISTINCT ON (usuario_id, questao_id)`.
- **95 revisões atrasadas para uma conta cuja tela Estatísticas mostrava 0.**
  `eventos_resposta` é *append-only* e nunca esquece matéria abandonada: um
  cartão de matéria que a conta seguiu há meses ficava "atrasado" para sempre.
  Resolvido com `perfis.materias_ativas`, sincronizado pelo cliente. Conta que
  nunca sincronizou passou a mostrar "–", não 0 — 0 diria "está em dia" quando
  a verdade é "não sei".
- **74 atrasadas numa conta que tinha acabado de zerar o progresso.** O
  `zerar()` limpa o `E` local, mas não tem como apagar o log no servidor. Daí
  `progresso_zerado_em`: o reset virou um MARCO no tempo, e tudo antes dele
  deixa de contar. O log continua inteiro — é corte, não delete.
- **8 atrasadas no painel contra 3 na tela Estatísticas da mesma conta —
  o mesmo erro, um nível mais fino.** `zerarMateria()` (o "Apagar progresso
  desta matéria") nasceu só local, de propósito: eu tinha levantado a lacuna
  ao construí-lo e ela foi aceita como risco. O relato de uso veio depois, e
  era exatamente ela. Consertado do mesmo jeito que o reset geral, com
  `materias_zeradas` (`{matéria: instante}`) — a diferença é que aqui o corte
  é por matéria, então evento posterior ao marco volta a contar e o número
  cresce de novo quando a pessoa recomeça aquela matéria.

  **Chegou a ser considerado publicar o número pronto** (o cliente já calcula
  em `revisoesPorDia()`; o painel só exibiria, e a concordância seria exata
  por construção). Descartado: "atrasadas" precisa CRESCER com o tempo mesmo
  sem a pessoa abrir o app — um número publicado congelaria na última
  sincronização e esconderia justamente quem está ficando para trás. Por isso
  o painel continua derivando do log, e o que se dá a ele é a informação que
  faltava, não o resultado.

**O PATCH que apagava o próprio marco.** A correção acima pareceu não
funcionar por um detalhe: `null` num PATCH do PostgREST não é "não mexe", é
**apaga**. Quem zerou antes da versão existir tinha `E.progressoZeradoEm`
vazio, e a sincronização derrubava o marco do servidor a cada chamada —
inclusive um marco posto à mão por SQL, segundos depois de criado. O campo
passou a só entrar no corpo quando há instante de verdade para gravar.

**Lista de matérias apagada por um PATCH com `[]`.** Mesma armadilha do
`progresso_zerado_em: null`, um campo ao lado: `materias_ativas: []` num PATCH
não é "não mexe", é **apaga**. Estado local vazio acontece de verdade — conta
recém-logada ainda na tela de escolher concurso, ou aparelho novo — e o
listener de `online` chama `sincronizar()` de qualquer tela, então bastava a
rede voltar naquele instante para a lista boa do servidor cair. O painel
passava a mostrar "–" em revisões atrasadas, que é como ele diz "não sei o que
essa conta estuda". Hoje lista vazia não é enviada.

**Um script de diagnóstico que mentiu com cara de dado.** Enquanto se
investigava as 95 atrasadas, um script leu `banco/*.json` linha a linha com
`json.loads` — mas os arquivos são ARRAY JSON — e engoliu o erro num
`except: continue`. Reportou "95 de 95 ids ausentes" quando os 95 existiam
todos. A defesa contra id órfão que nasceu daí é correta e ficou; a lição é
outra: script de diagnóstico com `except: continue` inventa resultado.
Confira o total encontrado contra o esperado antes de concluir qualquer coisa.

**PostgREST corta resposta sem avisar.** As consultas do painel não erram
quando passam do teto de linhas — devolvem menos do que existe, caladas.
Perigoso em `estado_cartao`/`eventos_resposta` sem filtro de conta, que somam
o log de todo mundo e crescem sozinhos. Daí `buscarTudo()`, que pagina até a
página vir menor que a pedida, sempre com `order=` explícito: sem ordem
declarada o Postgres não garante a mesma sequência entre duas páginas, e uma
linha some no meio.

---

## Cache e versão

**Um bump de VERSAO derrubava 3,6 MB de banco.** `CACHE` e `CACHE_BANCO`
viviam juntos num nome só, com versão. Como a regra 2 manda subir a `VERSAO` a
cada mudança no `index.html` (~3x/dia neste repositório), o banco inteiro era
rebaixado do zero a cada deploy de CÓDIGO, sem nenhuma questão ter mudado.

**E a separação quebrou dois lugares em silêncio.** Os dois caches começam com
`"prova-enf-"`, e o código que varria `caches.keys()` procurando "o cache do
app" passou a poder pegar o do banco por acaso, mostrando "banco" no lugar da
versão. Isso atrasou o diagnóstico de um bug real no painel, porque a tela não
dizia se o aparelho já tinha o código novo.

**Rede-primeiro, e o furo do "lento".** Até a v14 o service worker era
cache-primeiro, e trocar a `VERSAO` não bastava: o worker velho respondia
antes. Virou rede-primeiro — mas `fetch()` só cai no catch quando a rede
FALHA, nunca quando ela só está LENTA, e o app travava para sempre na tela de
carregando numa internet ruim. Daí o prazo: a rede corre contra um relógio e o
cache assume se ela demorar.

---

## Ordem de aprendizado

**Revisão em espera (novembro/2026).** Cartão movido para um trecho que a pessoa
nunca abriu continuava voltando como revisão, porque a trava só valia para cartão
novo. Travar pelo estado de agora não serve: a fila é uma corrente, e um erro na
tabuada fecharia a Matemática inteira. Por isso `E.escada` só sobe. A espera foi
ligada a pedido do dono do projeto, antes de medir o número no aparelho, e matéria
de prova a até 30 dias ficou de fora: havia prova a menos de um mês.

**O grafo abria em leque; virou fila.** Até agosto/2026 `requisitos` era o
próprio grafo de dependência de conceito, e "abrir um por vez" só valia entre
os tópicos-raiz — uma cadeia de ordem acrescentada pouco antes, que enfileirava
a largada e deixava o resto da árvore intacto. O relato que abriu o caso foi
"Português libera Classes de palavras e Flexão verbal ao concluir Gramática".
Era verdade, e medido no motor matéria por matéria o problema era maior do que
o relato: Classes de palavras destrava 9 tópicos de Português (5 no mesmo
instante), Anatomia e Fisiologia abria 7 de Enfermagem com 11 cartões
estudados, Aritmética abria 5 de Matemática. O piso era pior que o leque —
Flexão verbal, 51 cartões, dependia de `{Classes de palavras, Verbo}`, e esse
subtópico tem UM cartão de nível 1: um acerto e o tópico inteiro abria, um
cartão depois de Gramática.

A correção não foi no motor. `requisitos` virou uma corrente linear — cada
tópico exige exatamente o anterior — e o grafo de dependência real mudou de
casa para `requisitos_conceituais`, que ninguém lê em tempo de execução. Com
uma corrente, `profundidadeTopico()` devolve 0,1,2,3… e `porDesbloqueio()` já
pintava a tela Matérias na ordem certa: nenhuma linha de `motor.js` ou
`index.html` mudou. O máximo que abre ao mesmo tempo caiu de 7 para 1 nas nove
matérias com fila, e o menor elo do banco inteiro subiu de 1 para 10 cartões.

O grafo não foi apagado porque ele virou a PROVA: `validar.py` confere que a
fila nunca contraria a dependência declarada. Sem isso a fila seria uma lista
de opinião que ninguém consegue auditar depois; com isso, é uma ordem de
ensino que se pode conferir contra o que o próprio arquivo afirma sobre o
conteúdo. Duas matérias (`enfermagem-trabalho`, `maritimo-maquinas`) não têm
grafo nenhum — a fila delas sempre foi ordem de ensino pura, e já dizia isso
por escrito antes da mudança.

**As ondas de subtópico viraram fila junto.** Elas abriam vários irmãos ao
mesmo tempo (Classes de palavras soltava Substantivo, Verbo e Interjeição de
uma vez). Serializar não inventou pedagogia nova: conferido antes de mexer,
não havia no banco inteiro um só tópico com mais de um subtópico que já não
declarasse ordem — a fila só desempata dentro de cada onda, e as ondas
originais ficaram registradas em `requisitos_conceituais_subtopicos`.

**Camadas entre tópicos, removidas.** Existiram rótulos agrupando os tópicos
em "a palavra / a relação entre palavras / o texto". Eram decorativos e
contradiziam o motor: ao dominar Classes de palavras abriam ao mesmo tempo um
tópico de camada 1 e outro de camada 3, porque quem decide o que abre é o
grafo de pré-requisitos. A tela anunciava uma hierarquia que não existia.

**A escada que nunca destravava.** Quando a escada de subtópico nasceu
(agosto/2026), o nível `n` continuou sendo medido pelo TÓPICO inteiro. Isso
somava cartão de nível 1 de todo subtópico — inclusive os ainda fechados, que
são inacessíveis e portanto impossíveis de dominar. O nível 1 do tópico nunca
"vencia", e nível 2 de subtópico NENHUM abria, até a cadeia inteira ser
percorrida. Escalar por subtópico resolveu.

**Análise combinatória abrindo com 1 de 17 subtópicos vistos.** Ela exigia
`{Aritmética, Multiplicação}` — a raiz de uma escada de 8 ondas. Era razoável
quando Aritmética era pequena, e virou desproporcional quando a escada
cresceu. Daí o limite de 2 ondas puladas, hoje conferido pelo `validar.py`. O
limite não é arbitrário: é o maior valor que já existia entre os casos
considerados corretos.

**Multiplicação era um tópico separado.** Virou subtópico de Aritmética, e a
escada da matéria foi reorganizada em volta disso.

**Ordem de exibição por tamanho.** Os subtópicos saíam ordenados por
quantidade de cartões enquanto os tópicos já saíam por profundidade de
desbloqueio. A tela mostrava uma ordem e a escada seguia outra.

---

## Sessão de estudo

**A tabuada saía em ordem — e a revisão também.** Relatado em uso: "em
Multiplicação, a tabuada vem em ordem". Vinha mesmo — 3×2, 3×3, 3×4… —, e
estudar assim deixa responder somando o anterior em vez de lembrar, o oposto
da recordação ativa que o `PADRAO-DOS-CARTOES.md` pede. Cartão novo saía na
ordem do arquivo, e isso estava até documentado como decisão ("`novas` NÃO é
reordenada"). O que ninguém sabia é que a **revisão** saía igual:
`prioridade()` devolve exatamente o mesmo número para todo cartão de mesma
caixa, sem histórico de erro, do mesmo bloco — e `sort` estável devolvia a
ordem do arquivo de volta. A tabuada voltava em sequência nas duas filas.

A correção não precisou de gerador de aleatório: o `id` do cartão já é o
SHA-1 do enunciado truncado (regra 5), ou seja, um valor uniformemente
aleatório e sem relação nenhuma com o conteúdo ou com a posição no arquivo.
Ordenar por `id` É embaralhar, de graça e sem estado. Virou regra geral — *a
ordem do arquivo nunca decide nada* — aplicada nos quatro pontos em que uma
ordem acidental mandava: `novas` e o desempate de `revisar` em `fila()`, e os
modos `"filtro"` e `"erros"` de `montarLoteSessao()` (neste último a ordem
acidental era outra, a de inserção em `E.cartoes`).

Determinístico de propósito: `fila()` roda de novo a cada reabastecimento da
sessão, então `Math.random()` mudaria a ordem no meio dela e nenhum teste
conseguiria travar o comportamento. O simulado continua sorteando de verdade
(`sorteia()`), porque ali cada prova precisa ser diferente.

**A sessão fechava ao fim do lote.** Era uma lista fixa: acabou, voltou para o
Início. Virou contínua em agosto/2026 — reabastece com o mesmo motor e só
termina quando não há mais nada para estudar hoje.

**Revisão adiantada, criada e removida.** Existiu um preenchimento que puxava
cartão ainda não vencido quando a cota do bloco não fechava. Fazia sentido
enquanto a sessão tinha tamanho fixo; com a sessão contínua o problema que ela
resolvia deixou de existir, e estudar antes da hora só enfraquece o
espaçamento. Removida.

**Fila de revisão engolindo a sessão — e o retorno dela, de propósito.**
Antes de `intercalar()` (criada em 2026), revisão e novas eram concatenadas:
um backlog grande consumia a meta inteira e cartão novo não aparecia
enquanto o atrasado não zerasse. `intercalar()` resolveu espalhando as duas
listas proporcionalmente. Meses depois, voltou a ser pedido exatamente esse
efeito — foco em zerar revisão antes de avançar — e `intercalar()` foi
removida outra vez, desta vez como decisão consciente, não como bug: ver
"Meta e progresso do dia" no `CLAUDE.md`.

**E a primeira versão dessa reversão só valia DENTRO de cada matéria.** O
pedido era "conteúdo novo apenas se não tiver revisão pendente", global; a
implementação concatenava bloco a bloco (`[LP: rev,novo][SUS: rev,novo]…`),
então cartão novo da primeira matéria aparecia antes de revisão pendente da
segunda. A suposição "o corte é por matéria, não global" chegou a ser
escrita no plano e passou batida na aprovação — o relato de uso veio depois:
2 atrasadas, 34 revisões do dia, e cartão novo aparecendo mesmo assim.
Corrigido acumulando revisão e novo em listas separadas e concatenando só no
fim, com as revisões reordenadas por `prioridade()` entre as matérias. A
cota por bloco continua decidindo QUEM entra — mudou só a ordem.

**E essa correção ainda deixava a fronteira do BLOCO valer para revisão —
setembro/2026.** A ordem global (revisão antes de novo) já estava certa; o
defeito era em quem ENTRAVA: cada bloco só trazia revisão até a própria cota
(`falta`), e o excedente — revisão de UMA matéria além da cota dela — não
ficava atrás na fila, ficava de fora do lote inteiro, enquanto um bloco
vizinho com fila de revisão curta preenchia a cota dele com cartão novo à
vontade. Relatado em uso: cartão novo de Português (7/50, revisão
supostamente batida) enquanto ~40 revisões de Português continuavam
atrasadas — a pessoa via conteúdo inédito com a própria matéria em dia só na
aparência. `montarLoteSessao("normal")` passou a somar uma CAPACIDADE DO DIA
só (`Σ falta`, o mesmo número de sempre) e deixar revisão de qualquer bloco
competir por ela inteira antes de cartão novo de qualquer bloco — cartão
novo continua limitado à cota de cada bloco, descontado o que a revisão
daquele bloco específico já tomou. Ver CLAUDE.md, "Meta e progresso do dia".

De quebra, um bug real e independente achado no `reescrever-questoes.ps1`
nessa mesma sessão de trabalho: o rebuild do objeto ao reescrever um cartão
não levava o campo `n` (nível dentro do tópico) — qualquer cartão já
classificado que passasse por reescrita perdia a classificação em silêncio,
mesmo defeito que `eo` já teve um campo acima (regra 5 do CLAUDE.md). Achado
ao reescrever `d9b183b33d` → `afd023d7c0` (cartão que citava "a palavra"
sem trazê-la — formatação de destaque que existia na prova impressa e não
sobrevive à transcrição, mesma classe do `318e2b6619`).

**Cartela de 100 dias.** Havia uma grade 10×10 colorida por meta batida no
lugar da contagem de dias seguidos. Era cara de carregar e pintar e não dizia
nada que a contagem simples não dissesse.

**Acurácia em 7 e 30 dias.** Saiu da tela Estatísticas: diluía rápido demais
para servir de sinal — um mês de acerto quase não se move com um erro isolado.
No lugar entraram as revisões pendentes, que são contagem do que vem por aí,
não média do que passou.

**O teto dinâmico do Leitner — a aceleração de revisão perto da prova.**
Existiu até setembro/2026 e foi removido inteiro. A regra era: nenhum
intervalo passa de ⅓ dos dias restantes até a prova, e a partir de D-10 tudo
vira revisão diária. A ideia parecia óbvia — prova chegando, revisa mais.

O relato veio em 12/09/2026, a oito dias da prova do Enfermeiro/VR: "tem
muitas questões e não daria para estudar tudo". Estava certo, e era pior do
que parecia. Com `d = 8`, o teto era 1 dia **para toda caixa**: caixa 1
("errei ontem") e caixa 8 ("acertei sete vezes seguidas") recebiam a mesma
data. Como `montarLoteSessao()` enche a capacidade do dia com revisão antes de
qualquer cartão novo, e com teto 1 todo cartão já respondido vence todo dia,
bastava ter respondido **51 cartões distintos na vida** para `restante` zerar
e o app parar de mostrar cartão inédito até a prova. O banco do VR tem 1987
cartões; o que não tivesse sido visto até D-10 não seria visto.

O erro de projeto: a regra tratava "falta pouco tempo" como se a solução fosse
mais frequência, quando a restrição real da reta final é **capacidade** — 50
por dia × 8 dias = 400 exposições, e ponto. O teto gastava essas 400
preferencialmente no que a pessoa já sabia e cobrava isso em cartão nunca
visto, que na prova é questão perdida na certa. Comprimir revisão perto do
exame é técnica de quem tem capacidade sobrando; não era o caso.

Foram consideradas três alternativas mais brandas — teto por caixa (comprimir
proporcional ao domínio), reservar cota de cartão novo na reta final, e só
apagar a regra do D-10. A remoção total ganhou porque as três remendam o
sintoma: o que se perde sem teto nenhum é pequeno e dá pra medir. As caixas 1
a 4 (1, 3, 7 e 14 dias) devolvem o cartão dentro de qualquer reta final
sozinhas — quem errou recentemente continua vendo de novo. O que deixa de
voltar é caixa 5+, e para estar na caixa 5 são quatro acertos seguidos ao
longo de no mínimo 11 dias. Como efeito colateral, a alternativa de "reservar
cartão novo" deixou de ser necessária: sem o teto o volume de revisão despenca
sozinho, e a regra *revisão primeiro em TODA a sessão* ficou intacta.

Medido depois, simulando os 8 dias finais contra o banco real do VR (1987
cartões, meta 50/dia, respondendo "sabia" em tudo), em cartões DIFERENTES
alcançados no período:

| histórico ao entrar na reta final | com teto | sem teto |
|---|---|---|
| 800 cartões já estudados | 227 | 227 |
| 400 | 178 | 275 |
| 200 | 131 (0 inéditos) | 256 (57 inéditos) |

Com backlog grande o bastante (800), tanto faz — há fila de caixa baixa
sobrando nos dois casos, e `prioridade()` escolhe os mesmos cartões. A
diferença aparece quando a revisão NÃO satura o dia, que é a situação de
quem ainda não cobriu o edital: aí o teto inventa saturação, repetindo os
mesmos 131 cartões 400 vezes. Inédito foi **zero com teto nos três
cenários**.

Dois ganhos de tabela. O **aviso de backlog** voltou a ser sinal: com o teto,
o atrasado tendia ao total já estudado, então `atrasadas > meta × dias`
acendia por construção a partir de D-10 — um alerta que sempre acende não
avisa nada. E `diasAteMaisProxima()` deixou de ter papel no motor; sobrou
como insumo de tela (contagem regressiva e esse aviso), o que desfez o
acoplamento estranho em que **seguir mais um concurso mudava o ritmo de
revisão de todos os outros**.

O que ficou de dívida: o progresso já gravado tem cartão de caixa alta com
data curta, escrita sob a regra antiga. Não há migração, e não precisa — esses
cartões vencem uma vez mais cedo e daí em diante recebem o intervalo cheio.
É por isso que os baldes de `revisoesPorDia()` contam `prox` e não a caixa
nominal, e o teste que trava isso continua no `testes/motor.js`.

---

## Datas

**`hoje()` usava `toISOString()`**, que é sempre UTC — coincidência, não fuso
correto, e diferente tanto do horário local quanto do de Brasília. O app foi
pensado para funcionar num navio; o dia tem que virar à meia-noite de
Brasília, onde é a prova.

---

## Banco de questões

**Um script de gravação em lote corrompeu o banco.** Por encoding, e passando
por cima de regra que o validador reprova. É a origem da regra 9 do
`CLAUDE.md` — só três scripts escrevem em `banco/*.json`, e todos rodam o
validador de verdade antes.

**A pontuação entregava a resposta (novembro/2026).** Numa revisão pelas fotos
do app, um travessão só na alternativa correta chamou a atenção. Medido nas
matérias ativas, entre os cartões em que só uma alternativa tinha a marca, ela era
a correta em 86% das vezes no travessão (31 de 36), 72% nos parênteses, 76% no
exemplo e 62% nos dois-pontos, contra 20% do acaso. Palavra absoluta era o inverso:
só 2,5% das 1.585 alternativas com "apenas", "nunca" e afins eram a correta. O
travessão foi corrigido, os demais viraram aviso do `validar`, e todas as matérias
ativas passaram por uma rodada cartão a cartão, ficando dentro do acaso. A trava
que proibia mexer na correta passou a aceitar pontuação.

**Mapear o edital ao pé da letra cortou 67 de 127 questões de Português.** O
mapeamento item-do-edital → tópico-do-banco é interpretação, não transcrição:
os itens são categorias largas. Na dúvida, inclui.

**Perseguir o viés agregado estragou três matérias saudáveis.** Português
estava em 25%, Matemática em 20%, SUS em 12,5% — todas dentro do aceitável.
Uma correção mirando o número do banco inteiro zerou as três. 0% também é
viés: "a mais longa nunca é a correta" elimina uma alternativa de graça. O
alvo é o acaso, ~20%, não o zero.

**Cartão com figura (setembro/2026).** Até aqui o cartão era só texto. Entrou
`img` + `alt`, só no enunciado — imagem nas alternativas foi descartada porque
a checagem de viés de comprimento e de alternativa repetida mede texto. Ao
implementar, os três scripts que regravam a linha do cartão teriam descartado
a figura em silêncio, o mesmo bug que já tinha apagado `eo` e depois `n`
(cada script monta o objeto campo a campo). Desta vez a lista virou checagem
no `validar.py` em vez de lembrete.

**O número agregado mente.** Já esteve em 18% — dentro do acaso — com TODA
matéria ativa em 0% e as duas inativas em 59%. Quem estuda vê uma matéria, não
o banco.

**Dez fotos de quem estuda viraram o §1.9 do padrão (outubro/2026).** Cartões
que passavam em tudo o que o `validar` confere, e mesmo assim não ensinavam:
o porquê usava termo nunca definido (corrente em vazio, comutador), a
fórmula era decorada sem a origem dos fatores, o `eo` dizia "não é o motivo"
três vezes, "o que vem antes de religar" tinha quatro respostas certas, e
um cartão de Manutenção dizia que o aterramento temporário impede a
reenergização — quem impede é o bloqueio. O mesmo levantamento achou 82
enunciados citando "a apostila" ou "o Franchi". As regras foram escritas
para valer em toda matéria, e duas delas viraram checagem: o `validar
--rascunho` reprova material didático no enunciado e nota repetida no `eo`;
o `auditar-banco` mede as duas no banco antigo. O `auditar-banco.ps1`, que
era uma segunda implementação, virou invólucro do `.py` no mesmo passo — o
`validar.ps1` já tinha mostrado onde isso termina.

**Medir errado faz consertar o que não estava quebrado.** Na mesma rodada, três
critérios do `auditar-banco` marcavam centenas de cartões bons: "distrator
curto" pegava termo técnico certeiro ("Metonímia", "√3/2") — 98 de 106
apontamentos —, "explicação curta" pegava a tabuada que já mostra a conta, e
"nota curta" pegava "Errada: isso é megômetro.". Os três passaram a exigir o
sinal do defeito de verdade (a correta destoando pelo tamanho, explicação
sem conta, frase genérica). O que sobrou era real, e incluía um cartão com o
`c` na alternativa errada — o `validar` agora reprova `eo` e `c` que discordam.

---

## Contas e sincronização

**O link de confirmação de cadastro parecia não fazer nada.** O GoTrue não
abre página do Supabase: ele confere o token e redireciona de volta para o app
com a sessão pronta no fragmento da URL. O app ignorava o fragmento inteiro e
mostrava a tela de login comum.

**Ficar sem internet deslogava a conta.** `renovarSessao()` tratava
QUALQUER erro como "a credencial não presta" e apagava a sessão do aparelho —
inclusive falha de rede. Num PWA feito para funcionar offline, abrir o app sem
internet a menos de 5 minutos do token vencer bastava: a pessoa voltava à tela
de login sem entender por quê, e o papel de aprovador sumia junto. Descoberto
em agosto/2026 numa conta real, ao testar justamente o modo offline. Hoje só
4xx do GoTrue desloga; rede e 5xx mantêm a sessão e tentam de novo depois.

**"Sincronizado" mentindo.** O status olhava só se a fila de saída estava
vazia — e puxar eventos não enfileira nada, então uma tentativa que falhou de
ponta a ponta (sem internet) deixava a fila vazia do mesmo jeito e a tela
dizia "sincronizado".

**`materias_ativas` desatualizado por falta de retentativa.** Uma versão
chamava a sincronização à parte, tentava uma vez e desistia em silêncio. Foi o
que causou as 95 atrasadas fantasma. Passou a rodar dentro de `sincronizar()`,
reaproveitando a malha de retentativa que já existia.

**Meta do dia mostrando "224/50" no topo com cada matéria em "0/25" — de
verdade, não caixa registradora do usuário.** Reportado em setembro/2026 por
alguém que não abria o app fazia dois dias. `progressoDoDia()` tem um
fallback documentado — "cai no `E.dias` bruto quando `E.diasMateria[dia]` não
existe" — pensado só para dia LEGADO, anterior ao campo `diasMateria` existir.
O problema: `aplicarEventoRemoto()` e `registrar()` só criavam
`E.diasMateria[dia]` DENTRO do `if(qRemota)`/`if(q0)` — ou seja, só quando a
questão do evento batia com uma matéria carregada no momento. Um pull trazendo
histórico de uma matéria que a conta não segue mais (ex.: trocou de foco,
desseguiu um concurso) incrementava `E.dias[dia]` (correto — é o gráfico bruto
"quanto você estudou", de propósito sem filtro) mas NUNCA criava
`E.diasMateria[dia]`. Se TODOS os eventos de "hoje" fossem dessa matéria
descarregada, `E.diasMateria[hoje]` ficava inteiramente ausente e
`progressoDoDia()` não tinha como distinguir isso de "dia anterior ao recurso
existir" — caía no mesmo fallback, e a meta do topo virava o total bruto do
dia (que não respeita cota de bloco nenhuma), enquanto `progressoPorBloco()`
(usa `E.diasMateria[dia] || {}`, nunca cai em fallback nenhum) mostrava 0 em
cada matéria. Dois números de fontes com premissas diferentes para a mesma
pergunta — a mesma família de bug do painel-vs-estatísticas acima, um nível
mais alto. Correção: as duas funções agora criam `E.diasMateria[dia] = ... ||
{}` incondicionalmente, ANTES de checar se a matéria do evento foi
encontrada — o objeto (mesmo vazio) é o que marca "este dia já é rastreado
pelo sistema novo", e é isso que `progressoDoDia()` precisa para não
confundir "hoje, zero de matéria carregada" com "dia legado, sem o campo".

---

## Auditoria de código — agosto/2026

**Não havia teste nenhum da conduta do motor.** Leitner, pré-requisitos,
escada de nível, meta e fuso eram verificados à mão, no navegador, uma vez. A
rede de testes (`testar.js`) nasceu daí, e a mutação — quebrar o código de
propósito para ver se o teste acusa — encontrou dois furos nela mesma,
justamente nos dois bugs que mais custaram a achar.

**Dois validadores divergentes.** `validar.py` tinha 76 checagens e
`validar.ps1` 25, e o `.ps1` não conferia `requisitos.json` nem `topicos.json`
de jeito nenhum — enquanto os scripts de gravação gateavam justamente nele.
Virou invólucro.

**`propostas.materia` recusava 7 das 10 matérias.** A coluna nasceu com um
`check` de lista fixa com as três matérias da época; a tela passou a oferecer
todas as dez. Lista fixa em `check` obriga migração de schema para uma coisa
que devia ser só uma linha em `materias.json`.

**`salvar()` engolia falha de gravação.** Cair para memória significa que o
progresso parou de ser persistido — e ninguém ficava sabendo.

**Três colunas mortas em `perfis`.** `concurso` (de quando a conta seguia um
concurso só), `meta` (a meta deixou de ser configurável, e a coluna ainda
contradizia a regra) e `ultimo_backup` (do backup manual por arquivo).
