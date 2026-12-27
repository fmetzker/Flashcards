# Padrão dos cartões — como escrever, revisar e aposentar

Este documento define o padrão do banco. Ele existe porque a qualidade do
estudo é decidida na hora de **escrever** a questão, não na hora de estudá-la:
um cartão mal feito é decorado sem ser entendido, e o Leitner só faz repetir
esse erro em intervalos cada vez maiores.

Vale para questão nova e para reescrita de questão antiga. O `validar.py`
confere a parte mecânica (formato, id, fonte, viés de comprimento); o que está
aqui é o que ele **não** consegue medir sozinho.

---

## 1. Os quatro princípios

### 1.1 Recordação ativa, não reconhecimento

O cartão precisa forçar a pessoa a **produzir** a resposta antes de ver as
alternativas. Se dá para acertar só reconhecendo a alternativa familiar, o
cartão está medindo memória de leitura, não conhecimento.

Na prática: o enunciado sozinho, sem as alternativas, tem que fazer sentido
como pergunta.

- ✅ "Qual é o intervalo mínimo entre a 1ª e a 2ª dose da vacina contra
  hepatite B em adultos?" — dá para responder de cabeça.
- ❌ "Sobre a vacina contra hepatite B, assinale a alternativa correta." — não
  é pergunta nenhuma; a tarefa real só aparece nas alternativas.

### 1.2 Um fato por cartão

Um cartão testa **uma** coisa. Quando ele testa cinco, errar não diz qual das
cinco a pessoa não sabia — e o Leitner devolve o cartão inteiro para a caixa 1,
fazendo repetir os quatro fatos que ela já dominava.

Assunto grande vira **vários cartões pequenos**, não um cartão grande.

- ❌ Um cartão sobre "calendário vacinal da criança".
- ✅ Um cartão por vacina/idade/intervalo que importa.

### 1.3 Distratores plausíveis

O distrator precisa ser uma resposta que alguém daria **por engano de
verdade** — a conduta errada que se vê na prática, o valor parecido, a
confusão clássica entre dois conceitos.

Distrator absurdo não ensina nada e ainda entrega a resposta por eliminação.

- ✅ Para "intervalo entre doses", distratores com outros intervalos reais que
  existem em outras vacinas (é exatamente a confusão que a prova cobra).
- ❌ "Apenas quando o paciente solicitar", "Nunca", "Somente aos domingos".

**Regra prática que já vale no projeto:** ao corrigir uma questão enviesada,
reescreva os *distratores*, nunca encurte a correta. Em boa parte dos casos,
escreva pelo menos um distrator **mais longo** que a alternativa certa.

### 1.3.1 Nem a forma nem o formato podem apontar a resposta

Quem estuda aprende a reconhecer a alternativa pelo jeito dela, e aí revisa o
desenho do cartão em vez do fato. Três regras:

- **Marca que só a correta tem é pista.** Travessão, parênteses, dois-pontos ou
  exemplo ("como em...") numa alternativa só. Entre os cartões em que só uma
  alternativa tem a marca, ela deveria ser a correta em cerca de 20% das vezes.
  Ou a marca sai da correta (trocar a pontuação é a única mudança que o
  validador aceita nela), ou um distrator ganha a mesma marca.
- **Palavra absoluta só no distrator é pista invertida.** "Apenas", "somente",
  "exclusivamente", "nunca" e "sempre" viram atalho para eliminar alternativa,
  igual à frase curta da seção de viés do `CLAUDE.md`. Só na correta é o mesmo
  atalho ao contrário: se a correta precisa da palavra, um distrator também a leva.
- **Definições do mesmo grupo concorrem entre si.** Quando um subtópico define
  tipos irmãos com o mesmo enunciado (divisões da gramática, tipos de advérbio,
  valores da preposição), o distrator é a definição correta do vizinho, com as
  mesmas palavras, e a nota diz de quem ela é. Só acerta quem sabe qual definição
  é de qual nome. Se a moldura do enunciado muda, ajuste só o verbo.

  Não se aplica a cartão de "assinale a frase correta", em que as alternativas
  são frases, nem a exercício.

- ✅ `A lexicologia estuda:`, com as definições de morfologia, semântica, sintaxe
  e fonologia nos distratores.
- ❌ A mesma pergunta com "apenas a acentuação gráfica das palavras" como
  distrator: elimina-se sem saber o que é lexicologia.

O `validar` avisa, por matéria, a marca e a palavra absoluta que estão fora do
acaso. É aviso, não erro: um cartão sozinho com parênteses é normal. Também não
pede correção a marca que aparece só num distrator por ser sigla ou expressão
matemática, como "(FGTS)" ou "f(0)".

### 1.4 A explicação ensina, não repete

A explicação existe para o momento em que a pessoa **errou**. Ela precisa dizer
*por que* a correta está certa — e, quando o erro é previsível, por que o
distrator mais tentador está errado.

- ✅ "Metonímia: o continente (enfermaria) aparece no lugar do conteúdo (as
  pessoas que estavam nela)."
- ❌ "A alternativa correta é a letra B."

### 1.4.1 Explicação por alternativa — campo `eo`, decisão obrigatória

O campo `e` é a explicação da questão como um todo, sempre obrigatório. O
app também aceita um campo, `eo`, que é uma explicação **por alternativa**:
um array com o mesmo tamanho de `o`, cada posição dizendo por que aquela
alternativa específica está certa ou errada. Ao responder, o app mostra essa
nota junto da própria alternativa, destacando uma a uma — não só embaixo da
questão como o `e` já faz.

**O conteúdo de cada posição continua "sempre que possível" (ver critério
abaixo) — o que passou a ser obrigatório é DECIDIR.** Todo cartão novo
precisa trazer o campo `eo`, mesmo que seja um array de posições vazias
(`["", "", "", "", ""]`) para o caso em que nenhum distrator merece nota —
o que o `validar --rascunho` passou a exigir é a prova de que quem escreveu
o cartão *considerou* cada alternativa, não que escreveu nota em todas. Um
cartão sem o campo `eo` de jeito nenhum é reprovado; um cartão com `eo`
todo vazio passa (a checagem de "vazio em todas as posições" continua
existindo, mas é aviso, não erro — ver abaixo).

```json
"o": ["Rifampicina", "Isoniazida", "Etambutol", "Pirazinamida", "Estreptomicina"],
"c": 0,
"eo": [
  "Correta: é a droga usada tanto na profilaxia da meningocócica quanto no esquema da TB — mesmo fármaco, indicações diferentes.",
  "Também trata TB, mas não é a profilaxia padrão para contato de meningocócica.",
  "",
  "",
  ""
]
```

Posição vazia (`""`) é válida e significa "sem nota para esta alternativa"
— não precisa justificar a que é obviamente absurda. O `validar` reprova
array de tamanho diferente de `o` (falta posição pra alguma alternativa);
array presente mas vazio em **todas** as posições só gera aviso (pode ser
decisão consciente — nenhuma alternativa merece nota, caso da tabuada
abaixo —, não precisa ser descuido).

**O conteúdo de cada posição continua "sempre que possível", não
obrigatório — só decidir é.** Vale o esforço quando o
distrator representa um erro conceitual real (a pessoa que errou vai querer
saber por que pensou certo e escolheu errado) — é o mesmo critério de
plausibilidade da seção 1.3. Não vale a pena para "Apenas quando o paciente
solicitar" ou outro distrator óbvio: aí o `e` sozinho já basta, e forçar uma
nota por posição só encheria o cartão de texto sem ensinar nada a mais.

**Dois casos concretos de "não vale a pena", vindos de uma calibração de 20
cartões (7 Enfermagem, 7 SUS, 6 Matemática):**

- **Fato de memorização pura, sem raciocínio a explicar.** Tabuada
  (`banco/matematica.json`) tem 56 cartões do tipo "quanto é 3×7?", com
  distratores que são só outros números — não há erro conceitual por trás
  de "24" estar errado para "3×7", é só um número diferente de 21. `eo` ali
  vira enchimento repetitivo. Vale para qualquer cartão do mesmo padrão:
  se o distrator não representa um jeito específico de errar o raciocínio,
  não escreva nota nenhuma.
- **Distrator que já narra o próprio erro no texto.** Parte do banco de
  Matemática (ex.: `"36, multiplicando 12 pela soma dos termos da razão"`)
  já inclui a explicação do erro dentro da própria alternativa. `eo`
  duplicaria o que a pessoa já lê ao errar — só vale a pena em alternativas
  "cruas", com números ou termos soltos, sem a razão do erro embutida.

Exemplo real do que vale a pena — vacina BCG (`banco/enfermagem.json`,
id `7d3eda0f1d`), onde cada distrator é a via/local de OUTRA vacina real,
uma confusão que quem estuda comete de verdade:

```json
"o": ["Intramuscular profunda, no músculo vasto lateral da coxa",
      "Subcutânea, no deltoide",
      "Intradérmica, na inserção inferior do deltoide direito",
      "Intradérmica, no antebraço esquerdo",
      "Oral, em duas gotas"],
"c": 2,
"eo": [
  "Errada: essa é a via de outras vacinas do calendário infantil (ex.: pentavalente, hepatite B), não da BCG.",
  "Errada: via subcutânea é usada por outras vacinas (ex.: tríplice viral), não pela BCG, que é intradérmica.",
  "Correta: BCG é intradérmica, na inserção inferior do deltoide direito.",
  "Errada: a via está certa, mas o local está errado — é no deltoide DIREITO, não no antebraço esquerdo.",
  "Errada: essa é a via da vacina de rotavírus, não da BCG."
]
```

Note que cada nota é verificável contra a fonte do próprio cartão — nenhuma
inventa um fato novo, só nomeia de qual outra vacina/situação real vem a
confusão. Quando não dá pra verificar de onde vem um número errado (um
cartão de juros compostos da calibração foi descartado por esse motivo),
**não escreva a nota** — explicação plausível mas não confirmada é pior que
nenhuma (mesmo princípio da regra 11 do `CLAUDE.md`).

As questões já escritas sem `eo` não precisam ser retrofitadas de uma vez —
regra 9 do `CLAUDE.md` proíbe script de gravação em lote no banco, e
preencher `eo` retroativamente é trabalho de conteúdo, revisado um cartão
de cada vez, não de automação. Mas existe uma campanha em andamento,
matéria por matéria, priorizada pela cobertura mais baixa medida em
agosto/2026 (`com eo / total`): SUS (64%) e Inglês (70%),
Enfermagem do Trabalho (74%), Português e Matemática (73-74%), até
Manutenção Mecânica e Enfermagem (90%, já bem cobertas). `eo` retroativo
segue o mesmo critério de "vale a pena" desta seção — não é preencher tudo
às cegas, é revisar cartão por cartão se o distrator representa erro
conceitual real.

### 1.5 Um fato, um cartão — e só um cartão

O complemento necessário do princípio 1.2. Ali a regra é não juntar cinco
fatos num cartão; aqui é não espalhar **o mesmo fato** por dois. Vale cheia
para **cartão de definição** (`n=1` — "o que é X", "qual é a regra"). Para
**cartão de exercício** (`n≥2` — aplicar uma regra já definida a um caso
novo), existe uma exceção deliberada: ver 1.5.2.

Dois cartões de definição que cobram o mesmo fato não dobram o
aprendizado — competem entre si. É **interferência**: em vez de fixar o
fato, a pessoa passa a decorar a diferença superficial entre as duas
versões ("aquele que começa com 'Segundo a lei...'"), que não vale nada na
prova. E o Leitner agenda os dois, gastando duas revisões para consolidar
uma informação só.

- ✅ "Conduta na dengue grupo A" e "conduta na dengue grupo D" — enunciado
  quase idêntico, fatos diferentes, respostas diferentes. São dois cartões.
- ✅ "Regência do verbo assistir", "de visar", "de aspirar" — a fórmula do
  enunciado se repete de propósito; cada um cobra uma regência distinta.
- ❌ O mesmo intervalo entre doses perguntado uma vez de forma direta e
  outra "segundo o manual do MS". Mesma resposta, mesmo fato: é um cartão.
- ❌ Duas versões do MESMO exercício com os números idênticos e só o rótulo
  trocado (trocar "maçãs" por "laranjas" sem mudar nenhum valor do
  problema). Isso não é uma aplicação nova — é cosmético, e continua
  proibido mesmo em `n≥2` (ver 1.5.2).

Note que **enunciado parecido não é o problema** — fórmula repetida de
enunciado costuma ser bom sinal, não ruim: mantém o formato previsível e
deixa a diferença de conteúdo em evidência. O problema é fato repetido.

### 1.5.1 Por que não existe atalho mecânico aqui

A primeira versão desta seção afirmava um teste rápido: *"se a resposta certa
dos dois cartões é a mesma frase, provavelmente sobra um"*. **Isso está
errado, e a medição no banco mostrou.** Dos 946 cartões, 10 pares dividem a
resposta certa dentro do mesmo tópico — e os 10 são legítimos:

| Par | Resposta comum | Por que são dois cartões |
|---|---|---|
| `sen(30°)` e `cos(60°)` | 1/2 | ângulos complementares, fatos distintos |
| antídoto do organofosforado e droga da bradicardia | Atropina | mesma droga, indicações diferentes |
| profilaxia da meningocócica e efeito adverso na TB | Rifampicina | mesma droga, contextos diferentes |
| área do triângulo e área do trapézio | 30 cm² | coincidência dos números do enunciado |

Resposta igual, portanto, é ruído puro como regra automática. E enunciado
parecido sozinho também não serve, pelo motivo do quadro acima. O que
realmente indica redundância é a **combinação** — enunciado quase idêntico
*somado a* mesma resposta — e ela hoje não acontece nenhuma vez no banco.

É por isso que o `validar` trata redundância como **aviso, nunca erro**:
decidir se dois cartões cobram o mesmo fato é julgamento, e nenhum limiar
substitui a leitura dos dois. O aviso serve para trazer o par até seus olhos,
não para decidir por você.

### 1.5.2 Exercício não é definição

A 1.5 barra repetir **o mesmo fato**. Mas "aplicar uma regra de novo, com
dado diferente" não é repetir o fato — é treinar a aplicação dele, que é
uma habilidade própria, separada de saber a regra. Cartão de definição
("o que é MMC?") e cartão de exercício ("ache o MMC de 18 e 24") medem
coisas diferentes, e quem já sabe a definição pode, ainda assim, errar a
conta.

Por isso, a partir de agora, o teste 1.5 se aplica **cheio a cartão de
definição** (`n=1`, ou o tópico ainda sem nenhum cartão de nível 2+) e **de
forma mais frouxa a cartão de exercício** (`n≥2`): dois exercícios do mesmo
método, com números ou cenário genuinamente diferentes, são dois cartões
legítimos — cada resolução é uma repetição de verdade, não uma decoreba de
qual pergunta é qual.

- ✅ Dois cartões de regra de três direta, um sobre litros de tinta por m²
  de casco pintado, outro sobre horas-homem por container carregado —
  método igual, dado e contexto diferentes. São dois cartões de exercício.
- ✅ Três cartões de comparação de fração (encontrar a maior entre quatro),
  cada um com um conjunto de frações diferente. Mesma habilidade, três
  treinos.
- ❌ Um cartão de definição de MMC e outro perguntando "o que é MMC?" de
  novo com sinônimos. Isso ainda é o 1.5 cheio — dois cartões de definição
  do mesmo fato continuam proibidos.
- ❌ Encher um tópico de exercício até ele passar muito do peso do edital
  (3.2) só porque "ainda cabe mais um". Exercício tem teto — é a saturação
  da seção 3.5, calibrada agora para contar prática como valor real, não
  só fato novo.

Na prática, isso muda o corolário da 3.5 (ver lá) e libera exatamente o
padrão que antes o 1.5 barrava: "o mesmo cálculo com os números trocados"
deixa de ser automaticamente descarte — é descarte quando o tópico já tem
exercício suficiente pro peso que carrega na prova, não porque o método se
repete.

### 1.6 Adaptar questão demorada, não herdar a demora

Cartão de repetição espaçada é revisado dezenas de vezes ao longo de meses —
o formato só compensa se cada revisão for rápida. Questão de prova de
verdade não tem esse compromisso: pode gastar cinco linhas de conta ou um
texto inteiro antes de perguntar, porque na prova ela aparece **uma vez**.
Ao adaptar uma questão real (de prova antiga ou qualquer outra fonte) para
cartão, a demora do original não pode virar demora do cartão — isso vale
tanto pra cartão de definição quanto de exercício (1.5.2).

Dois jeitos comuns de a demora aparecer, e o que fazer em cada um:

- **Cálculo longo** (várias contas em sequência, números grandes, álgebra de
  muitas linhas): manter o método, trocar os números por outros que cheguem
  na resposta em menos passos. O que se testa é reconhecer e aplicar a
  técnica, não a resistência a fazer conta grande. Se o método pede
  intrinsecamente várias etapas (regra de três seguida de porcentagem, por
  exemplo), tudo bem — o que se corta é o tamanho dos números dentro de cada
  etapa, não as etapas em si.
- **Texto longo** (crônica, notícia, poema inteiro antes da pergunta): não
  copiar o texto pro cartão (e reproduzir um texto protegido por direito
  autoral no banco é problema à parte). Reduzir a um trecho — uma frase, duas
  no máximo — que sozinho sustente a pergunta, ou reescrever a situação de
  forma compacta e autocontida. Ninguém deveria reler um texto de 300
  palavras a cada revisão espaçada só pra responder uma questão de crase.

O critério prático: **o enunciado adaptado precisa ser respondível em
segundos por quem já domina o fato ou o método** — o mesmo padrão de
recordação ativa da 1.1, agora aplicado à duração, não só ao formato da
pergunta.

- ✅ Prova original: comparar quatro cabos de aço em polegadas com
  denominadores grandes (12, 16, 24...). Cartão: os mesmos quatro tipos de
  fração, com denominadores pequenos (4, 6, 8, 12) — o método de comparação
  é idêntico, a conta é rápida.
- ✅ Prova original: texto jornalístico de 4 parágrafos, questão sobre o
  emprego de uma vírgula no 2º parágrafo. Cartão: só a frase com a vírgula,
  reescrita como frase autocontida — a regra de pontuação testada é a mesma.
- ❌ Copiar pro cartão um problema de geometria espacial com três sólidos
  inscritos em sequência, exigindo lembrar quatro fórmulas em cadeia. Se o
  método não dá pra encurtar sem descaracterizar o que a prova realmente
  cobra, ele não vira cartão de revisão diária — é material de simulado
  (que já existe no app e não passa por este padrão).

**Isso não é o mesmo que simplificar o conteúdo.** A dificuldade conceitual
do fato ou método continua a mesma; só a execução mecânica em torno dele
encolhe. Um cartão de regra de três inversa continua testando
proporcionalidade inversa — só não obriga a dividir 8.472 por 132 pra provar
que a pessoa entendeu a proporção.

### 1.7 Enunciado de no máximo 300 caracteres

O 1.6 diz para não herdar a demora de uma questão adaptada. Este põe o
número, e vale para **todo** cartão, de qualquer matéria — adaptado ou escrito
do zero:

**O campo `q` tem no máximo 300 caracteres.** São cerca de 50 palavras: espaço
de sobra para uma pergunta direta. O limite mede o enunciado, não as
alternativas (essas têm a regra de viés de comprimento, 1.3) nem a explicação
(que só aparece depois da resposta, uma vez, e pode ensinar com calma).

**Quando o enunciado carrega dados, e não texto.** Em Português o que estoura
o limite é texto *transcrito* — a crônica, o comunicado inteiro copiado da
prova. Em Matemática é outra coisa: o enunciado carrega os números de que a
resposta depende, e aí o limite parece que vai cortar conteúdo. Não corta,
porque o que ocupa o espaço quase nunca são os dados:

- **Comprima a notação, não os dados.** "I) quadrada, lado 11 cm, R$ 0,45/cm²"
  vira "I) 11×11 cm, R$ 0,45/cm²" — cinco opções assim economizam 80
  caracteres sem perder um número.
- **Se ainda não couber, o problema não é o limite — é o cartão.** Um
  enunciado que só se sustenta com mais de 300 caracteres de dados é o caso
  que o 1.6 já descreve: adapte os números, divida em cartões menores, ou
  aceite que aquilo é material de simulado, não de revisão diária.

**Onde o limite aperta primeiro:** caso clínico em Enfermagem, que precisa de
idade, sinais vitais e exames antes de perguntar. Hoje o maior deles tem 264
caracteres — cabe, com pouca folga. Se um caso novo não couber, a saída é a
mesma de cima: só os dados que a resposta usa entram; os outros são cenário.

**E o texto é o mais simples que sustente a pergunta.** Jargão que É o objeto
do cartão fica — "cianose", "avaria no eixo propulsor", "metonímia" são o
conteúdo. O que sai é o cenário técnico decorativo em volta dele: o cartão não
fica mais rigoroso por ambientar uma regra de três num convés de 80 × 30
metros da Marinha Mercante.

O que cortar, em ordem:

1. **Cenário decorativo** — quem é a pessoa, onde trabalha, por que precisa da
   conta, se o valor está em conformidade com a norma tal.
2. **A repetição da pergunta no fim** ("Com base nas informações acima, a
   quantidade de tinta necessária, em litros, para pintar a área correspondente
   a 30% do convés superior será:" → "quantos litros são necessários?").
3. **Texto transcrito inteiro** — o parágrafo (ou os quatro) copiado da prova
   quando a pergunta se sustenta em uma frase. Ver 1.6.

O que **não** cortar: as etapas do método, os dados de que a resposta depende,
nem o fato testado.

- ✅ "Um convés retangular de 80 m × 30 m será pintado em 30% da área. Se 1
  litro de tinta cobre 3 m², quantos litros são necessários?" (139 chars — as
  mesmas três etapas do original de 508.)
- ❌ O mesmo problema abrindo com "Em um navio da Marinha Mercante, o convés
  superior, que é a área de circulação, tem o formato de um retângulo, com...".

**Se não couber em 300 sem descaracterizar o que se testa, o caminho não é
espremer — é trocar o texto-base** por outro, mais simples, que teste o mesmo
fato (regra 11: o substituto também precisa de fonte real no `f`). Enunciado
espremido até virar charada mede leitura, não conteúdo — é o oposto do que o
limite existe para conseguir.

### 1.8 Cartão com imagem

Alguns fatos **são** uma figura: o ângulo entre paralelas e transversal, o
gráfico de uma função, a vista de uma peça, um traçado de ECG. Descrever a
figura em texto vira charada (fere 1.7) ou entrega a resposta. Para esses,
o cartão leva uma imagem **no enunciado** — nunca nas alternativas, que
continuam texto (é o que a checagem de viés de comprimento e de alternativa
repetida sabem medir).

```json
{"m":"matematica","t":"Geometria","s":"Ângulos","n":2,
 "q":"Na figura, as retas r e s são paralelas e t é uma transversal. Qual é a medida do ângulo x?",
 "img":"img/matematica/paralelas-colaterais-internos.svg",
 "alt":"Duas retas paralelas horizontais, r em cima e s embaixo, cortadas por uma transversal t…",
 "o":["110°","70°","20°","290°","35°"],"c":0, "e":"…","f":"…","eo":[…]}
```

**Quando usar.** Só quando a figura é o fato, ou o dado sem o qual a pergunta
não existe. Imagem decorativa (a foto do navio, o logotipo do SUS) não entra:
ocupa a tela, pesa no cache de todo aparelho e não ensina nada. Se o
enunciado se sustenta sem a figura, ele não leva figura.

**O arquivo.**

- Mora em `banco/img/<matéria>/<nome>.svg` (ou `.png`/`.webp`); `img` guarda
  o caminho **relativo a `banco/`**. Nome em minúsculas, com hífen, sem
  acento — descreve o conteúdo, não o número da questão.
- **SVG é o preferido**: leve, nítido em qualquer tela, e dá para revisar no
  diff. PNG/WebP só para o que não é desenho (foto, traçado escaneado).
- **No máximo 150 KB.** Toda figura vai para o cache de todo aparelho e é
  embutida no `offline.html`.
- **Autossuficiente**: SVG sem `<script>`, sem evento, sem fonte ou imagem
  externa — sem rede ela não carregaria. Fundo branco: a tela a mostra sobre
  um cartão branco.
- **Desenhada por nós, não recortada da prova.** A figura redesenhada segue a
  mesma regra do enunciado adaptado (1.6): testa o mesmo fato, com o `f`
  dizendo de onde o fato vem.
- **Coerente com os números.** Se a figura marca 70°, o ângulo desenhado
  parece 70°. Figura "fora de escala" só quando o próprio enunciado avisa.

**Diagrama elétrico não se desenha à mão.** Os circuitos de comando e de
força vivem em `figuras/*.py`, desenhados uma vez com os símbolos de
`desenho.py`; a figura de cada cartão é uma linha `vista()` sobre um deles.
Antes de desenhar um circuito novo, veja se a pergunta cabe numa vista de um
que já existe — destacar outro elemento, recortar um pedaço, mostrar os
contatos acionados, marcar pontos de medição. É o que mantém símbolo,
numeração e cor iguais em todos os cartões, e o custo de cada figura em uma
linha. A regra 11 vale para o desenho: circuito-padrão da técnica,
redesenhado, com a nomenclatura da fonte do cartão — nunca recorte de livro.

**As outras matérias seguem o mesmo caminho: figura é código.** Cada uma tem
o seu `figuras/<matéria>.py`, e o que se repete vira função com parâmetro.
Exemplos: um `_paquimetro(leitura, resolução)` que calcula o traço
coincidente, um `_grafico(f)` sobre a grade cartesiana, um `_ecg(ritmo)`
sobre o papel milimetrado e um `_relogio(h, m)`. Assim, a próxima leitura de
instrumento, gráfico ou traçado custa uma linha, e a geometria sai em escala
a partir dos dados do enunciado, nunca "a olho".

**O `alt` é obrigatório.** Descreve a figura em texto — o que o leitor de
tela lê e o que aparece no lugar dela se não carregar. Descreve o que está
desenhado (o que está marcado, onde), **nunca a resposta**: "o ângulo x",
não "o ângulo x, colateral interno de 70°, que mede 110°".

**O `id` continua sendo o SHA-1 do `q`** (regra 5). Consequências:

- **O enunciado precisa ser único mesmo com figura diferente.** Dois cartões
  "Qual é a medida do ângulo x?" com figuras diferentes colidem no `id` — o
  validador barra. Diga no `q` o que distingue ("…paralelas e transversal…").
- **Trocar a figura não mexe no `id`** e mantém o progresso — é correção
  livre, como trocar distrator (via `explicar-alternativas.ps1`, campos `img`
  e `alt`). Por isso mesmo: trocar a figura por outra que mude a resposta é
  trocar o cartão, e isso se faz com cartão novo, não com patch.

**O que o `validar` confere:** arquivo existe, caminho no formato certo e na
pasta da própria matéria, tamanho, `alt` presente, SVG sem script nem
referência externa. Imagem em `banco/img/` que nenhum cartão usa vira aviso.


### 1.9 O cartão não cobra o que ainda não ensinou

Saiu de uma revisão feita por quem estuda: dez cartões fotografados no app,
em três matérias diferentes, com o mesmo tipo de queixa — "não entendi o
conceito", "quero saber o porquê disso". Nenhum dos dez tinha erro que o
`validar` pegasse. O defeito era de ordem: o cartão dependia de algo que
nenhum cartão anterior tinha ensinado. As regras abaixo valem para todas as
matérias.

#### 1.9.1 Conceito antes do porquê

Cartão de "por que X?" cuja resposta usa um termo técnico só funciona se o
termo já foi definido antes — no mesmo subtópico com `n` menor, ou num
subtópico anterior da fila. "O entreferro é pequeno para reduzir a corrente
em vazio" não ensina nada a quem não sabe o que é corrente em vazio; vira
frase decorada.

Ao escrever um cartão de porquê, liste os termos da correta e do `e` e
confira se cada um tem cartão de definição antes. Se não tiver, escreva a
definição primeiro (`n=1`) e deixe o porquê em `n=2`. Termo de um tópico que
só abre muito depois na fila (fator de potência dentro de Constituição do
motor) não ganha cartão fora do lugar: a explicação o define em meia frase.

O `auditar-banco` lista, em Matemática, o cartão que usa um conceito que a fila só ensina depois (raiz, potência, porcentagem, fração, logaritmo...).
É lista para ler: a marca pode ser de passagem.

#### 1.9.2 Fórmula vem com a origem de cada fator

Fórmula cobrada só como "qual é a fórmula" é decorada e esquecida. Quando a
fonte permite derivar, cada fator ganha um cartão de definição (`n=1`): por
que ele multiplica ou divide, de onde sai a constante. Os cartões de
aplicação (`n=2`) vêm depois.

- ✅ Ns = 120·f/p: uma volta por ciclo com 2 polos; 60 voltas/s viram 3600
  rpm; mais pares de polos, mais devagar; 120 = 60 s/min × 2 polos por par —
  com a armadilha dos 120° entre fases como distrator.
- ❌ Inventar derivação que a fonte não sustenta. Constante empírica fica
  como é, e o cartão diz que é empírica.

#### 1.9.3 A nota por alternativa diz o que aquela alternativa É

O `eo` existe para quem errou entender por que pensou errado. "Errada: não é
o motivo.", "Errada: também invertida." e a mesma frase repetida em quatro
posições não explicam nada — são piores que posição vazia, porque ocupam o
lugar da explicação.

A nota boa nomeia a coisa real de onde o distrator vem: a outra peça (o
número 5 da figura é a barra do rotor), o outro passo da sequência
(impedir a religação é o bloqueio, o 2º passo), o outro tipo (polos lisos e
salientes são do motor síncrono), o significado da palavra (congêneres =
do mesmo gênero). Sem nada a dizer, deixe `""` (§1.4.1).

O `validar --rascunho` reprova cartão novo com a mesma nota em duas
alternativas; o `auditar-banco` mede, no banco antigo, frase genérica ("não
é o motivo", "não confere"), nota com menos de 20 caracteres e a mesma nota em
três ou mais alternativas. Nota curta que nomeia a coisa ("Errada: isso é
megômetro.") é boa e passa.

#### 1.9.4 Pergunta sobre procedimento diz em que ponto dele estamos

"O que se faz ANTES de religar?" numa sequência de cinco passos tem quatro
respostas certas. O enunciado diz o que já foi feito ("depois de retirar as
ferramentas e as pessoas, o que falta antes de religar?") e pergunta pelo
passo seguinte. Vale para toda sequência: desenergização, partida de motor,
conduta de enfermagem, passos de um cálculo.

#### 1.9.5 O enunciado não cita o material didático

"Segundo a apostila", "pelo Franchi": quem diz de onde vem o fato é o `f`.
No enunciado, o nome do livro vira parte do que se decora e não vale nada
fora do curso — a prova e o serviço não perguntam o que a apostila diz.

- **Fato de norma cita a norma**, que é o que vale fora da sala: "Por que a
  NR-10 proíbe adornos...", com o item no `f`.
- **Recomendação só do livro**, sem norma atrás: pergunte pela prática ("Com
  que valor se ajusta o relé térmico?"), e o `f` diz de quem é.
- **Caso ilustrativo do livro**: descreva a situação ("Um compressor não
  ganhava velocidade...") sem dizer de onde ela saiu.

O `validar --rascunho` reprova "apostila", "Franchi" e "SENAI" no enunciado
de cartão novo; o `auditar-banco` mede o banco antigo.

#### 1.9.6 A dificuldade é a do assunto do cartão

Um cartão de substantivo × adjetivo que se erra por não saber o que é
"congêneres" mede vocabulário, não classe de palavras — e, sendo `n=1` no
primeiro subtópico da fila, derruba logo no começo quem ainda está
aprendendo a base. Duas saídas: trocar as palavras por outras comuns, ou
subir o `n` para que o cartão chegue depois da base, com o significado de
cada palavra no `eo`. O vocabulário vira cartão próprio, em Semântica.

#### 1.9.7 Assunto que atravessa classes entra no subtópico de cada uma

Locução existe em quase toda classe de palavras. Um subtópico "Locuções"
abriria tudo de uma vez, antes das classes; espalhar cada tipo no subtópico
da classe dele (verbal em Verbo, prepositiva em Preposição...) faz cada um
abrir na ordem da fila. O cartão de contraste entre dois tipos fica no
subtópico do que abre por último — só ali as duas bases já foram vistas.

#### 1.9.8 Cobrir o que a fonte e a prova cobram, não tudo o que existe

O pedido de "mais sobre X" é atendido até onde a fonte e as provas vão.
Locução pronominal e interjetiva não entraram porque as provas da CFAQ não
as cobram; a lista de vocabulário saiu de palavras que aparecem nos textos
das provas de MOC/MOM, não de uma lista de "palavras difíceis". O objetivo de
quem estuda é passar na prova e trabalhar bem — conhecimento acumulado sem
uso é tempo tirado do que cai.

#### 1.9.9 A explicação do exercício mostra o caminho, não só o resultado

Quem errou um exercício precisa ver como se resolve, na ordem em que se
resolve. "45 = 3² × 5; falta um 5" é a resposta de quem já sabe; quem errou
precisa de "fatore; quadrado perfeito tem todo expoente par; confira primo
por primo; o 5 está com expoente 1". Na explicação de exercício:

1. **O método primeiro, em uma frase** — qual regra resolve e como se
   reconhece que é ela: "mais operários terminam o mesmo serviço em menos
   dias → proporção inversa, produto fixo"; "retirada sem ordem → combinação".
2. **Os passos com os números do próprio cartão**, um por vez.
3. **O porquê da regra, quando cabe numa linha**: a⁰ = 1 porque aⁿ ÷ aⁿ = 1;
   o MMC pega o maior expoente porque o múltiplo precisa conter os dois
   números; a combinação divide o arranjo por p! porque cada grupo aparece
   p! vezes. Regra sem porquê é decorada e esquecida (1.9.2).
4. **A resposta, e a conferência quando é rápida** (15 + 51 = 66 = 11 × 6).

Fica de fora o cartão de pura memória (a tabuada, §1.4.1): ali não há
caminho a mostrar. E a nota por alternativa segue o §1.9.3 — quando não dá
para dizer de onde vem um número errado, a posição fica vazia; "não
corresponde ao cálculo correto" ocupa o lugar de uma nota sem ensinar nada.

O `auditar-banco` lista como `conta-ausente` o exercício de Matemática com
resposta numérica e nenhum sinal de operação na explicação. É lista para
ler: moda e mediana, por exemplo, se explicam sem conta.

#### 1.9.10 O enunciado traz o trecho de que a resposta depende

Cartão tirado de prova com texto não leva o texto junto. "Qual destes termos
é advérbio?" sem a frase em que o "apenas" aparece, ou "o núcleo do sujeito
no primeiro parágrafo" sem o parágrafo, viram adivinhação — fora da prova o
texto não existe.

- **Traga a frase para o enunciado**, dentro dos 300 caracteres (1.7). Quando
  as alternativas são palavras soltas, prefira palavras da própria frase:
  "Em 'Inscrições em seleções custam apenas R$ 8', qual palavra é
  advérbio?", com inscrições, apenas, seleções, custam e em.
- **Termo que se classifica sozinho dispensa a frase** — "adaptação" é
  substantivo em qualquer contexto. Precisa da frase o que muda de classe ou
  de sentido conforme o uso ("apenas", "custa", "cerca").
- **Interpretação do texto inteiro não vira cartão.** Se a pergunta só se
  responde lendo a crônica toda, não há trecho de duas frases que a sustente
  — e copiar mais que isso de um texto protegido é problema à parte (1.6).
  O caminho é trocar por uma pergunta que se sustente num trecho, ou deixar
  a questão para o simulado.

Corrigir o enunciado de um cartão existente é sempre pelo
`reescrever-questoes.ps1` (5.2). O `auditar-banco` lista como
`texto-ausente` o enunciado que se refere a "destes termos", "texto sobre" ou
a um parágrafo numerado sem que ele ou as alternativas citem trecho nenhum.

---

#### 1.9.11 O enunciado não traz a definição que o cartão cobra

Se a pergunta é "qual destas palavras é um epiceno?", a definição não entra no
enunciado: com ela ali, basta aplicar o que está escrito, sem lembrar o que o
termo significa. Quem ainda não sabe a definição aprende no cartão dela, que vem
antes na escada.

- ✅ "Qual destas palavras é um substantivo epiceno?", com a definição em outro
  cartão de nível 1.
- ❌ "Substantivo epiceno é o que tem uma única forma para macho e fêmea (...).
  Qual destas palavras é um epiceno?"
- ❌ "Prejuízo de 16% (ou seja, vendeu por 84% do valor original)": o parêntese
  entrega o passo que o exercício treina.

Pode ficar o termo que o cartão não cobra e sem o qual a pergunta não se entende,
como "cubo perfeito (isto é, P(x) = A(x + k)³)" num exercício de comparar
coeficientes.

### 1.10 Como escrever uma norma, e sigla sempre por extenso

Pedido do Francisco (19/12): "Padronize a forma como escreve a lei". Na
**primeira** menção no enunciado ou na explicação, a norma vem completa: tipo, esfera, nº, número/ano e o nome
entre parênteses. Depois, na mesma questão, basta "Lei 13.022/2014" ou o nome.

- ✅ "Lei federal nº 13.022/2014 (Estatuto Geral das Guardas Municipais)"
- ✅ "Lei municipal nº 2.872/2012 de Angra dos Reis (lei da GCMAR)"
- ✅ "Portaria federal nº 855/2025 do MJSP (Ministério da Justiça e Segurança Pública)"
- ✅ "Estatuto do Desarmamento (Lei federal nº 10.826/2003)": com o nome antes, não repete
- ✅ "Emenda Constitucional nº 19/1998 (Reforma Administrativa)": emenda não leva esfera
- ❌ "Lei 13.022", "Lei nº 13.022/14", "a Lei do Estatuto"

Nas alternativas, a norma fica na mesma forma curta em todas ("Lei
13.022/2014"): escrever só uma por extenso a deixaria diferente das outras e
apontaria a resposta (1.3.1). Pelo mesmo motivo o glossário nunca mexe nas
alternativas, e não põe o nome quando ele entregaria a resposta ("Qual é o
objeto da Lei 4.118/1962?").

Sigla: na primeira vez, "CPP (Código de Processo Penal)", ou o nome antes e a
sigla entre parênteses. Código citado sem número ("Código Penal, art. 121")
fica como está.

**Toda norma e toda sigla citada entra em `banco/glossario.json`**, com esfera,
ano e nome conferidos no texto oficial (Planalto, Câmara ou a lei municipal).
É o glossário que completa na tela as questões antigas, escritas antes da
regra, sem mudar o enunciado nem o id; o validador avisa norma sem entrada e
o aumento de menções fora do padrão. Nunca reescreva um enunciado antigo só
para pôr a norma no padrão: o glossário já resolve na tela, e a reescrita
trocaria o id.

### 1.11 Todo cartão novo sai em dois padrões: múltipla escolha e certo e errado

Pedido do Francisco (25/12): "Quero que coloque como regra que todo cartão
criado a partir de agora seja feito em dois padrões. O atual e o de certo e
errado." O app deixa cada pessoa escolher o padrão no cadastro ou nos Ajustes
(múltipla escolha é o predefinido). Por isso **todo cartão novo traz o campo
`ce`**, e `validar.py --rascunho` reprova o que vier sem ele.

O `ce` são **duas afirmativas sobre o mesmo fato do cartão**, uma certa e uma
errada, cada uma com a sua explicação:

```json
"ce":[{"a":"As guardas municipais são instituições de caráter civil.","v":true,
       "e":"Certo: o art. 2º do Estatuto diz caráter civil, uniformizadas e armadas conforme a lei."},
      {"a":"As guardas municipais são forças auxiliares e reserva do Exército.","v":false,
       "e":"Errado: forças auxiliares e reserva do Exército são as PM e os bombeiros militares (CF, art. 144, § 6º)."}]
```

- **Mesmo cartão, mesmo progresso.** O `ce` não muda o `id` nem o `q`; acertar
  no certo e errado move a mesma caixa do Leitner que acertar na múltipla
  escolha. Cada vez que o cartão aparece no padrão certo e errado, o app
  sorteia uma das duas afirmativas, para a pessoa julgar o fato e não decorar
  "esta é certo".
- **Mesmo fato, mesma fonte.** A afirmativa certa é a resposta do cartão dita
  como frase; a errada sai do distrator mais plausível (o erro que alguém
  cometeria de verdade, 1.3). Nada de fato novo: o `f` do cartão vale para as
  duas.
- **A afirmativa se lê sozinha.** Ela aparece no lugar do enunciado, sem as
  alternativas: precisa trazer o contexto que o `q` trazia (de que lei, de que
  situação), em até 300 caracteres (1.7), e ser frase que se julga, não
  pergunta.
- **A explicação começa com "Certo:" ou "Errado:"** e diz por quê, como o
  `eo` (1.9.3). No certo e errado ela é a única explicação que aparece. O
  validador confere que o começo bate com o `v`.
- **A errada é errada por um ponto só**, o do fato do cartão. Trocar duas
  coisas de uma vez, ou errar por detalhe que o cartão não cobra (um número de
  artigo, uma vírgula), mede pegadinha, não preparo (seção 2).
- **Sem palavra absoluta só na errada** ("sempre", "nunca", "exclusivamente"):
  é a pista de forma do 1.3.1, que no certo e errado entrega a resposta.

**Não retroage.** O banco anterior a 25/12 segue em múltipla escolha mesmo para
quem escolheu certo e errado, até um cartão ganhar o `ce` por patch
(`explicar-alternativas.ps1`, campo `ce`). Gerar o `ce` do banco antigo é
decisão do Francisco, não limpeza por iniciativa de quem mantém o banco. O
simulado segue o formato da prova e é sempre múltipla escolha.

### 1.12 O cartão é do tópico; a matéria é do edital

Regra de 27/12/2026 (pedido do Francisco: "Crie regras para aplicar sempre
esse modelo"; detalhes em `CLAUDE.md`, "Matérias do curso"):

- Todo cartão tem tópico (`t`), e subtópico (`s`) quando o tópico tem. O nome
  do tópico não se repete em outro arquivo do banco.
- O cartão entra no arquivo do assunto, não do curso. A matéria de cada curso
  é a lista ordenada de tópicos que o edital dele pede, em
  `concursos[].materias`, com o nome do edital.
- Curso novo reaproveita o tópico que já existe: não copia o cartão (o id
  seria outro, e o progresso também) nem cita direto o arquivo próprio de
  outro curso (`exclusivaDe`).
- Cartão que só um curso cobra entra no tópico desse assunto; se o assunto é
  novo, ganha tópico novo, com nome próprio.
- O id não muda para o cartão trocar de matéria: muda a lista do curso.

## 2. O que não fazer

| Padrão | Por quê |
|---|---|
| "Todas as anteriores" / "Nenhuma das anteriores" | Testa lógica de prova, não conteúdo. E quebra o embaralhamento de alternativas do app. |
| "Assinale a INCORRETA" sem necessidade | Dobra a carga cognitiva sem medir mais conhecimento. Use só quando a própria prova cobra assim. |
| Alternativas do tipo "Apenas I e III" | Vira quebra-cabeça de combinação. Se o assunto tem 4 afirmativas, são 4 cartões. |
| Enunciado que cita formatação ("o trecho **destacado**") | O app mostra texto puro — o `validar.py` já barra isso. |
| Alternativa certa visivelmente mais longa | Deixa acertar sem saber. Já resolvido no banco; não reintroduzir. |
| Pegadinha de leitura ("não é incorreto afirmar que não...") | Mede desatenção, não preparo. |
| Enunciado acima de 300 caracteres, ou jargão e cenário que o cartão não testa | O cartão é relido dezenas de vezes; o texto da prova, uma. Ver 1.7. |
| Dois cartões de definição com a mesma resposta certa para o mesmo fato | Interferência: gasta duas revisões para fixar uma informação. Ver 1.5. (Exercício aplicando o mesmo método a dado novo é exceção — ver 1.5.2.) |

---

## 3. Prioridade: quantos cartões cada assunto merece

### 3.1 O que temos, e o que não temos

O ideal seria **incidência real**: contar quantas vezes cada assunto caiu nas
provas anteriores da banca e distribuir os cartões proporcionalmente.

**Esse dado não existe neste projeto.** O banco foi escrito a partir de fontes
primárias (manuais do MS, leis, resoluções COFEN, diretrizes AHA), não de
provas passadas. Enquanto ninguém juntar as provas anteriores da FEVRE e do
CIAGA, qualquer número de "incidência" que este documento afirmasse seria
inventado — e pior que não ter prioridade nenhuma, porque pareceria fundamentado.

Então usamos dois sinais **honestos**, que existem hoje:

### 3.2 Sinal 1 — o peso do próprio edital

A composição da prova é dado público e está em `concursos.json`. Para o
concurso de Enfermeiro (003/2026-SMA):

| Bloco | Questões na prova | % da prova | Cartões hoje | % do banco |
|---|--:|--:|--:|--:|
| Conhecimentos Específicos | 50 | 71% | 677 | 72% |
| Língua Portuguesa | 10 | 14% | 127 | 13% |
| Legislação do SUS | 10 | 14% | 103 | 11% |

Português e Matemática (a matéria exclusiva do CAAQ-CDM) ganharam reforço
depois da tabela acima ter sido escrita: Matemática saiu de 24 para 39
cartões (densidade de 2,4 para 3,9 cartões por questão da prova — ainda a
mais rala do banco, mas menos do que antes) e Português, de 99 para 127,
em duas rodadas — a primeira levou de 1 para 2 cartões os tópicos
Ambiguidade, Coerência, Sintaxe, Tipologia textual, Pronomes, Coordenação,
Coordenação e subordinação e Intertextualidade; a segunda levou os mesmos
oito de 2 para 4, mais 1 cartão cada em Colocação pronominal e Reescrita.
SUS ganhou 4 cartões em Controle social (de 1 para 5), o tópico mais raro
do banco até então.

A distribuição atual já está **próxima do peso do edital**. Não há
desequilíbrio grave a corrigir aqui — o que existe são lacunas pontuais
(seção 3.3).

### 3.3 Sinal 2 — cobertura do conteúdo programático

Todo item do conteúdo programático precisa ter pelo menos alguns cartões.
Item do edital com zero cartão é o pior caso possível: a pessoa estuda com
sensação de cobertura completa e chega na prova sem ter visto o assunto.

Conferido contra o edital 003/2026-SMA: nenhum item do conteúdo
programático de Conhecimentos Específicos está mais com zero cartões. As
duas lacunas encontradas na primeira conferência (3.6 Saúde do Homem; 3.18
Feridas, Estomias e Reabilitação) já foram fechadas, 10 e 13 cartões
respectivamente. Ao acrescentar concurso novo, repetir esta conferência —
comparar o Anexo do edital com os tópicos de `banco/<matéria>.json`.

### 3.4 Sinal 3 — onde a pessoa erra

Este o app já calcula: a tela **Estatísticas** ranqueia do assunto mais fraco
para o mais forte, pelo nível mais fino de cada questão. Assunto com acurácia
baixa e poucos cartões merece mais cartões — a pessoa está errando e não tem
material suficiente para consertar.

Este sinal é individual, não serve para decidir o banco inteiro, mas serve
para decidir **o que escrever a seguir** quando o tempo é limitado.

### 3.5 Quando parar: a regra de saturação

Os três sinais acima dizem *onde* escrever. Falta o critério de parada — sem
ele, "faça mais cartões" não tem fim e o banco cresce torto, engordando o
assunto que é fácil de escrever em vez do que precisa.

Um tópico está **saturado** quando todos os fatos que o edital cobra já têm
cartão. Não é número: é cobertura. Na prática, três perguntas resolvem:

1. **Sobrou fato sem cartão?** Se sim, escreva — é o sinal mais forte,
   independente de quantos cartões o tópico já tenha.
2. **O cartão novo passaria no teste 1.5** (fato próprio se for definição;
   dado/cenário genuinamente novo se for exercício — ver 1.5.2)? Se não, o
   tópico está saturado: o que parece lacuna é repetição.
3. **A densidade está muito fora do peso do edital** (seção 3.2)? Se o
   tópico já está acima do peso e os dois testes acima não pediram cartão
   novo, escreva em outro lugar.

Corolário prático: **para definição, é melhor um tópico com 4 cartões
cobrindo 4 fatos do que um com 10 cobrindo os mesmos 4** — quantidade só
conta quando cada unidade carrega fato novo. **Para exercício, quantidade
conta como prática de verdade**, mas ainda tem teto: o peso do edital
(3.2) decide quantos treinos daquele método cabem, não "sobrou mais um
fato pra cobrir".

### 3.6 Sinal 4 — o que o erro coletivo revela sobre o cartão

Os sinais 1 a 3 dizem o que escrever. Este diz o que **consertar**, e é
diferente dos outros porque não fala do assunto: fala do cartão.

Cartão que quase todo mundo erra costuma estar **mal escrito**, não difícil.
Suspeite quando a taxa de erro é muito alta e persiste depois de várias
revisões — as causas de longe mais comuns são:

- **Distrator igualmente defensável.** Existe mais de uma resposta certa, ou
  a "errada" só está errada num detalhe que o enunciado não cobrou.
- **Enunciado ambíguo.** A pessoa entende outra pergunta e responde certo
  para a pergunta errada.
- **Fato desatualizado.** A fonte mudou (protocolo revisado, lei alterada) e
  o cartão ficou para trás — este é o pior caso, porque ensina errado.

A distinção prática: assunto difícil dá erro alto **e disperso** entre vários
cartões do tópico; cartão defeituoso dá erro alto **concentrado** em um só,
enquanto os vizinhos vão bem. O primeiro caso pede mais cartões (seção 3.4);
o segundo pede conserto (seção 5).

---

## 4. Metodologia de revisão

A repetição espaçada já está implementada (Leitner de 8 caixas, intervalos 1,
3, 7, 14, 30, 60 e 120 dias). O que este documento acrescenta é **como
escolher a ordem** dentro do que está vencido.

### 4.1 O que já vale

- **Três respostas, não duas.** "Sabia", "Chutei" e "Errei". O botão "Chutei"
  é o que faz o sistema funcionar: acerto por sorte volta para a caixa 1, como
  erro. Marcar "Sabia" no que se chutou é a forma mais rápida de chegar na
  prova achando que domina o que não domina.
- **O intervalo depende só da caixa.** A prova chegando perto não o encurta:
  já houve teto dinâmico e ele foi removido, porque na reta final o gargalo é
  a capacidade do dia, e re-mostrar o que já se sabe sai de cartão nunca visto
  (CLAUDE.md, "Motor de repetição espaçada").
- **Cota por área.** A sessão diária respeita a composição da prova (ver
  `progressoDoDia`/`iniciarSessao`): não adianta fechar a meta só na matéria
  preferida.

### 4.2 O que muda agora

Dentro do que está vencido, a ordem é (cada item só desempata o anterior):

1. **Caixa 1 primeiro** — o que a pessoa errou ou chutou na última vez.
2. **Depois, da caixa mais alta para a mais baixa** — protege o que já
   levou meses para firmar.
3. **A base antes** — degrau mais baixo do recorte, tópico e subtópico mais
   cedo na fila de estudo.
4. **Taxa de erro da questão**, depois **peso do bloco na prova**.

O objetivo é que, sobrando pouco tempo, ele vá para o que se errou e para o
que mais se perde esquecendo, com a base na frente — sem quebrar a lógica do
espaçamento (nada é adiantado além do que já venceu). Detalhes e motivos no
`CLAUDE.md`, "A ordem dentro do que já venceu".

---

## 5. Manter o que já existe

Escrever cartão novo é metade do trabalho. A outra metade é cuidar dos 900 e
tantos que já estão lá — e ela tem uma restrição técnica que mudar a conduta:
**o `id` é o SHA-1 do enunciado**, e é o que amarra o progresso salvo ao
cartão. Isso divide a manutenção em três casos bem diferentes.

### 5.1 Corrigir sem mexer no enunciado — livre

Alternativa, explicação, fonte, tópico e subtópico podem ser editados à mão,
direto no `banco/<matéria>.json`. O id não muda, o histórico de todo mundo
fica intacto. É o caso mais comum: distrator ruim, explicação que não
ensina, fonte imprecisa.

**Faça isso sempre que der.** Boa parte do que a seção 3.6 aponta como
"cartão defeituoso" se resolve aqui, sem tocar no enunciado.

### 5.2 Corrigir o enunciado — só pela ferramenta

Editar o enunciado à mão **zera o histórico daquele cartão para todo mundo**:
o id passa a ser outro, e o progresso salvo fica órfão, apontando para uma
questão que não existe mais.

Use `reescrever-questoes.ps1`. Ele recalcula o id, grava o par antigo→novo em
`banco/reescritas.json` (que o app aplica no boot, transportando o progresso)
e ainda acerta o `indice-legado.json`. Ver regra 5 do `CLAUDE.md`.

### 5.3 Aposentar — o caso que quase nunca é o certo

Apagar um cartão apaga o histórico dele. Como o banco é versionado e o custo
de manter é quase zero, aposentar só se justifica quando o cartão **ensina
errado e não dá para consertar**:

- Fato que deixou de existir (protocolo revogado, artigo de lei suprimido) e
  não há equivalente atual para o qual reescrever.
- Cartão redundante encontrado depois (teste 1.5): aqui, prefira **fundir** —
  reescrever o que tem mais histórico para cobrir o fato melhor, e aposentar
  o outro.

**Fundir não apaga histórico.** É pelo `reescrever-questoes.ps1`, na tabela
`$FUNDIR` (id que sai → id que fica): o cartão que sai deixa o banco, e o par
entra em `reescritas.json`, então quem estudou o que saiu segue com o
histórico no que fica — se a conta respondeu os dois, vale o mais recente.
Fica o cartão de enunciado mais claro; o que ele tiver de pior (nota por
alternativa, nível) se corrige depois pelo caminho de sempre (5.1).

Na dúvida, **reescreva em vez de apagar**: 5.2 preserva o histórico, e um
cartão corrigido vale mais que um buraco.

---

## 6. Como escrever um lote, na prática

O fluxo abaixo existe porque o anterior — escrever um script por lote, gravar
no banco, rodar o validador e desfazer o que ele reprovasse — falhou de quatro
maneiras diferentes numa sessão só: encoding corrompido (`.ps1` sem BOM),
regra do validador que o script não conhecia, viés descoberto tarde, e uma
checagem caseira **mais fraca** que a de verdade (passava, enquanto o contador
"correta é a mais longa" subia de 228 para 245 no banco inteiro).

A correção não foi checar melhor: foi **parar de gravar antes de validar**.

### 6.1 O ciclo

```
1. escreve em rascunho.json          (só conteúdo: m, t, q, o, c, e, f — sem id)
2. validar.ps1 -Rascunho rascunho.json    (regras REAIS, nada gravado)
3. corrige o que apontar, volta ao 2
4. incorporar-rascunho.ps1           (grava só se o passo 2 passar limpo)
5. validar.ps1 · gerar-offline.ps1 · VERSAO no sw.js · commit
```

O passo 2 é o ponto todo: são as regras do `validar`, não uma cópia delas.
Nunca reimplementar checagem num script de lote — foi exatamente isso que
deixou o viés crescer sem ninguém ver.

### 6.2 Escreva os distratores primeiro

O viés de comprimento não é acidente de digitação: é consequência da ordem.
Escrevendo a correta primeiro, ela sai cuidadosa e longa; os distratores vêm
depois, apressados e curtos — e a resposta certa fica entregue pelo tamanho.

Invertendo, o problema não chega a existir: escreva **os quatro distratores
primeiro**, como condutas que alguém adotaria por engano de verdade, e só
então a correta. Ela nasce do tamanho do grupo em vez de destoar dele.

**Alongar não é anexar a razão da rejeição dentro do distrator.** Descoberto
tarde, numa leva inteira de Inglês: para alongar sem enviesar, cada distrator
ganhou um rótulo da categoria certa e uma cláusula dizendo por que não serve
— "is checking, Present Continuous — usado para ação em curso, não hábito"
para uma pergunta que já dizia "no Simple Present" no enunciado. Some isso a
qualquer rótulo que apareça em outro distrator do mesmo cartão, e dá pra
acertar só por eliminação de palavra-chave, sem ler a frase em inglês nem
saber a regra — o oposto exato do que a recordação ativa (1.1) exige. É a
mesma violação da regra 1.1, só que por um caminho novo, criado tentando
consertar outro problema.

Teste antes de aceitar um distrator alongado: **cobrindo o resto do
cartão, dá pra eliminar essa alternativa só lendo ela?** Se sim — porque
ela nomeia a categoria certa, ou nega com as mesmas palavras do enunciado —
o alongamento vazou a resposta. Alongar é tornar o distrator uma alternativa
completa e plausível por si só (outra lei real, outro valor real, outra
frase que também poderia ser dita), nunca um rótulo seguido do motivo da
rejeição.

### 6.3 Um lote, uma fonte

Prefira "extrair os fatos do art. 1º da Lei 8.142" a "escrever 4 cartões de
Controle social". Partindo da fonte primária, três coisas saem de graça:

- a `fonte` fica correta e igual no lote inteiro;
- "um fato por cartão" (1.2) vira consequência da leitura, não uma regra a
  lembrar;
- a **saturação** (3.5) fica visível: acabaram os fatos do artigo, acabou o
  lote.

### 6.4 Quando o pedido é só "adicione cartões"

Sem tópico indicado, a escolha é automática, não uma pergunta de volta —
perguntar de novo a cada pedido é o próprio desperdício que essa seção existe
para evitar:

1. **Matéria**: a de menor contagem no banco, entre as que algum concurso
   ativo usa e que têm fonte real para consultar (`banco/topicos.json` ou
   conteúdo já estabelecido). Duas exclusões, e as duas são inelegibilidade,
   não fraqueza: matéria **sem fonte** — caso de cargo pré-edital sem
   conteúdo programático publicado — fica fora pela regra 11 do `CLAUDE.md`; matéria **sem
   concurso ativo** fica fora pela regra 12, porque ninguém consegue estudá-la
   hoje. A segunda o `validar` reprova sozinho, no rascunho, antes de gravar;
   a primeira depende de julgamento, porque "não existe fonte" é coisa que
   nenhum script sabe conferir. Nenhuma das duas é definitiva: cadastrar o
   concurso em `concursos.json`, ou sair o edital, devolve a matéria à fila. Empate se desfaz por menor cobertura
   proporcional (tópicos com cartão ÷ tópicos totais) — quem tem mais chão
   pela frente vence —, e a matéria escolhida na rodada anterior não se
   repete enquanto houver outra tabela.
2. **Tópico**: dentro dela, o de menor contagem — prioridade para os que
   `topicos.json` já lista com 0 cartão (Sinal 2, cobertura).
3. **Uma fonte só por tópico**, igual à 6.3, e escreve-se até saturar (3.5):
   o tamanho de CADA tópico é o que a fonte sustenta, não um número decidido
   antes de ler.
4. **Um tópico de cada vez — sem misturar dois no meio —, mas não um só por
   pedido.** Depois de saturar um tópico, passa para o próximo mais fraco da
   MESMA matéria (sem pular para outra) e repete, até a leva somar uma
   quantidade que valha o pedido (a referência são uns 20 a 50 cartões,
   variando com o que cada fonte realmente sustenta — nunca um número fixo
   perseguido à custa de encher tópico saturado). "Um de cada vez" limita a
   troca de assunto **dentro** da escrita de um cartão, não o número de
   tópicos que uma leva cobre.

---

## 7. Checklist para escrever um cartão

Antes de dar o cartão por pronto:

- [ ] O enunciado é uma pergunta respondível **sem** ler as alternativas?
- [ ] O enunciado cabe em **300 caracteres**, sem cenário nem jargão que o
      cartão não testa? Ver 1.7.
- [ ] Testa **um** fato só?
- [ ] **Já existe cartão cobrando este mesmo fato?** (Se a resposta certa
      repete a de outro cartão do tópico, provavelmente sim — ver 1.5. Para
      exercício de nível 2+, a pergunta certa é outra: o dado/cenário é
      genuinamente novo, ou só o rótulo mudou? Ver 1.5.2.)
- [ ] Os 4 distratores são erros que alguém cometeria de verdade?
- [ ] Nenhuma marca (travessão, parênteses, exemplo) só na correta, nenhum
      "apenas" só nos distratores, e definições irmãs nos distratores? Ver 1.3.1.
- [ ] Nenhum "todas as anteriores" / "apenas I e III"?
- [ ] A alternativa certa **não** é a mais longa?
- [ ] A explicação diz *por que*, não *qual*?
- [ ] Tem fonte verificável (lei e artigo, ou manual e capítulo)?
- [ ] O tópico e o subtópico já existem no banco (em vez de rótulo novo)?
- [ ] O tópico ainda **pede** este cartão, ou já está saturado (ver 3.5)?
- [ ] Se tem figura: ela é o fato (não decoração), tem `alt` que descreve
      sem entregar a resposta, e o `q` é único sem ela? Ver 1.8.
- [ ] Se adaptado de uma questão real: dá pra responder em **segundos**
      por quem domina o fato/método, ou ainda carrega a demora do
      original (conta longa, texto longo)? Ver 1.6.
- [ ] Todo termo técnico da correta e do `e` já foi definido antes, na fila?
      Ver 1.9.1.
- [ ] Cada nota do `eo` diz o que aquela alternativa é de verdade, sem
      frase repetida nem "não é o motivo"? Ver 1.9.3.
- [ ] Se pergunta sobre um procedimento, o enunciado diz em que passo
      estamos, para ter uma resposta só? Ver 1.9.4.
- [ ] O enunciado não nomeia apostila nem livro (fato de norma cita a
      norma)? Ver 1.9.5.
- [ ] A dificuldade é a do assunto do cartão, e não de vocabulário ou de
      outro tópico? Ver 1.9.6.
- [ ] Se é exercício, a explicação diz o método e mostra os passos com os
      números do cartão? Ver 1.9.9.
- [ ] Se veio de prova com texto, o enunciado traz o trecho de que a
      resposta depende? Ver 1.9.10.
- [ ] O enunciado não traz a definição nem o passo que o cartão cobra? Ver
      1.9.11.
- [ ] Tem o `ce`: uma afirmativa certa e uma errada sobre o mesmo fato, cada
      uma lida sozinha, com explicação que começa com "Certo:" ou "Errado:"?
      Ver 1.11.
