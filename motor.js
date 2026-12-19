/* Motor de estudo — a lógica pura do app.
 *
 * O que mora aqui: Leitner, grafo de pré-requisito, escada de nível, meta do
 * dia, montagem da sessão e datas no fuso de Brasília. Nada mais.
 *
 * A REGRA DESTE ARQUIVO, e o testar.js reprova quem quebrar: **nenhuma
 * função daqui pode tocar DOM, localStorage, rede ou `window`**. Motor
 * decide o que estudar; quem pinta tela e quem fala com o servidor é o
 * index.html. Foi o que permitiu testar tudo isto fora do navegador.
 *
 * ESTADO. As variáveis que o motor lê (E, BANCO, porId, BLOCOS_META,
 * REQUISITOS...) continuam declaradas no index.html, de propósito: `let` e
 * `const` de topo vivem no ambiente léxico GLOBAL, compartilhado entre
 * <script> clássicos, então as funções daqui as enxergam normalmente. A
 * resolução acontece na CHAMADA, não na definição — por isso a ordem das
 * tags no HTML (motor.js antes) não cria problema de inicialização.
 *
 * Carregado por <script src> no index.html e embutido no offline.html pelo
 * gerar-offline.ps1. Sem export, sem módulo, sem build (regra 4).
 */

/* peso da matéria avulsa quando não há prova nenhuma seguida — com prova,
   ela pesa o mesmo que o menor bloco dela (ver blocosDaMeta) */
const META_MATERIA_AVULSA = 20;

/* Blocos que valem para a META DIÁRIA — a união de TODOS os concursos
   inscritos, não só o que está em foco. Quem segue dois concursos precisa
   estudar os dois todo dia; antes a meta só enxergava o foco, e a matéria
   exclusiva do outro concurso não contava nada.

   Matéria repetida NÃO soma: Português cai nos cinco concursos cadastrados,
   e somar daria 50 questões/dia de Português. Fica valendo a MAIOR cota
   entre eles — estudar 10 de Português serve para as cinco provas ao mesmo
   tempo, não é trabalho multiplicado.

   O escopo de tópicos é UNIÃO, não "o do bloco que venceu". Os editais
   divergem de verdade: Português do Moço de Máquinas tem 8 itens e inclui
   gêneros textuais; o de nível superior tem 12 e inclui regência, colocação
   pronominal e coordenação/subordinação — mas NÃO cita gêneros. Nenhum é
   subconjunto do outro, então escolher "o maior" perderia conteúdo que cai
   numa das provas. Bloco sem `topicos` declarado significa matéria inteira,
   e nesse caso a união também é a matéria inteira. */
/* A meta diária é fixa — sempre META_DIARIA questões, não importa quantos
   concursos ou matérias avulsas a conta segue. Antes a meta era a SOMA das
   cotas do edital (podia ser 20, podia ser 90, crescia a cada concurso
   novo seguido); agora esse número vira só um PESO relativo, e
   blocosDaMeta() rateia META_DIARIA entre as matérias proporcionalmente a
   ele — ver apportion() logo abaixo. Substitui SESSAO_SEM_CONCURSO (não
   existe mais "tamanho de sessão menor por não ter prova nenhuma atrás":
   a meta é sempre esta, com ou sem concurso seguido). */
const META_DIARIA = 50;

/* Rateio proporcional de `total` (inteiro) entre `pesos`, sem perder nem
   sobrar unidade — método do maior resto (Hamilton): cada peso recebe o
   piso da parte exata que lhe cabe, e as unidades que sobraram (por causa
   do arredondamento) vão, uma a uma, para quem tem a MAIOR parte
   fracionária perdida. Empate desempata pela posição em `pesos` — nunca
   Math.random() (a mesma regra de determinismo de cmpId/embaralhaOrdem):
   apportion() roda de novo a cada boot/troca de foco, e um empate que
   sorteasse mudaria a cota de um dia pro outro sem a pessoa ter feito
   nada diferente. Peso 0 sempre fica com cota 0 — não participa da
   sobra. */
function apportion(pesos, total){
  const soma = pesos.reduce((a,b)=>a+b, 0);
  if(soma <= 0) return pesos.map(()=>0);
  const exato = pesos.map(p => total * p / soma);
  const piso = exato.map(Math.floor);
  const falta = total - piso.reduce((a,b)=>a+b, 0);
  const restos = exato
    .map((v,i)=> ({i, frac: v - piso[i]}))
    .filter(r=> pesos[r.i] > 0)
    .sort((a,b)=> b.frac - a.frac || a.i - b.i);
  const resultado = piso.slice();
  for(let k=0; k<falta; k++) resultado[restos[k].i]++;
  return resultado;
}

/* O cartão cai no escopo do bloco? `topicos` nulo é a matéria inteira. Cada
   entrada é um tópico inteiro ("Álgebra") ou um subtópico só
   ("Álgebra|Equações do 2º grau"): o tópico do banco pode misturar o que o
   edital pede com o que ele nem cita — Álgebra tem equação do 2º grau e
   também logaritmo, e um edital de 9º ano pede só a primeira. Cartão sem
   subtópico só entra pela forma de tópico inteiro. A terceira forma é um
   cartão só ("#<id>"), para a prova que cobra o edital inteiro mas cabe em
   menos cartões do que o banco tem: o recorte fica com o essencial de cada
   item, e não com alguns itens inteiros. */
function noEscopo(topicos, q){
  if(!topicos) return true;
  return topicos.indexOf(q.t) >= 0 || (!!q.s && topicos.indexOf(q.t + "|" + q.s) >= 0)
      || topicos.indexOf("#" + q.id) >= 0;
}

function blocosDaMeta(lista){
  const porMateria = {};                       // matéria -> bloco vencedor (peso = cota do edital/avulsa)
  const escopo = {};                           // matéria -> Set de tópicos, ou null = tudo
  const fonte = (lista && lista.length) ? lista
              : (INSCRITOS.length ? INSCRITOS : (CONCURSO ? [CONCURSO] : []));
  fonte.forEach(c=>{
    /* Bloco `discursiva` (a prova de redação) não tem questões: entra na meta
       com o peso do MENOR bloco objetivo do mesmo concurso, a mesma regra da
       matéria avulsa logo abaixo. Inventar um número de questões para ele
       seria pôr no concurso algo que o edital não diz (regra 11). */
    const objetivos = (c.blocos||[]).filter(b=> b.questoes > 0).map(b=> b.questoes);
    const pesoDiscursiva = objetivos.length ? Math.min.apply(null, objetivos) : META_MATERIA_AVULSA;
    (c.blocos||[]).forEach(bl=>{
      (bl.materias||[]).forEach(m=>{
        const cota = bl.discursiva ? pesoDiscursiva : (bl.questoes || 0);
        if(!porMateria[m] || cota > porMateria[m].questoes){
          porMateria[m] = {id: bl.id, nome: bl.nome, questoes: cota, materias: [m]};
        }
        // união do escopo: um bloco sem 'topicos' abre a matéria inteira
        if(escopo[m] === null) return;
        if(!bl.topicos || !bl.topicos.length){ escopo[m] = null; return; }
        escopo[m] = escopo[m] || new Set();
        bl.topicos.forEach(t=> escopo[m].add(t));
      });
    });
  });
  /* Matéria avulsa entra como se fosse o próprio bloco de um concurso, com
     peso próprio (pesoAvulsa, logo abaixo) — antes avulsa só aparecia como
     contagem bruta, sem cota nenhuma ("sem contar pra meta"); virou bloco de
     verdade porque a pessoa marcou aquilo para estudar TODO dia, não só como
     sobra depois de fechar a cota do concurso.
     Se a matéria já tem bloco de algum concurso seguido, fica valendo o
     MAIOR peso entre o bloco do concurso e o peso da avulsa — mesma
     regra de "matéria repetida não soma" que já vale entre concursos, agora
     estendida à avulsa. Escopo de tópicos sempre abre a matéria inteira:
     avulsa não tem edital nenhum limitando o que cai, então não faz sentido
     herdar o recorte de tópicos de um concurso que por acaso cobre a mesma
     matéria. */
  /* O peso da avulsa é o do MENOR bloco das provas seguidas — nunca mais que
     uma matéria que cai na prova. Um peso fixo faria, num edital de blocos
     de 10, cada avulsa valer o dobro de Português e tirar espaço da matéria
     principal, que é a que mais pesa na nota. Sem
     prova nenhuma seguida, vale META_MATERIA_AVULSA; aí todas as matérias
     são avulsas e o valor nem importa, a divisão sai igual. */
  const pesosDaProva = [];
  fonte.forEach(c=> (c.blocos||[]).forEach(bl=>{ if(bl.questoes > 0) pesosDaProva.push(bl.questoes); }));
  const pesoAvulsa = pesosDaProva.length ? Math.min.apply(null, pesosDaProva) : META_MATERIA_AVULSA;
  (E.materiasAvulsas||[]).forEach(m=>{
    if(!porMateria[m] || pesoAvulsa > porMateria[m].questoes){
      porMateria[m] = {id: "avulsa", nome: (MATERIAS[m] && MATERIAS[m].nome) || m,
                        questoes: pesoAvulsa, materias: [m]};
    }
    escopo[m] = null;
  });
  /* matéria que ainda espera a base de outra não tem o que oferecer: com cota,
     a meta do dia nunca fecharia, então a fatia dela fica com as outras */
  limparCacheGrau();
  Object.keys(porMateria).forEach(m=>{ if(travaExternaPendente(m)) delete porMateria[m]; });
  /* matéria que já chegou e não tem cartão nenhum, como a de um concurso recém-
     cadastrado com o banco ainda por escrever, também não tem o que oferecer.
     Só a que já CHEGOU: antes de carregar, não dá para saber se está vazia. */
  Object.keys(porMateria).forEach(m=>{ if(CARTOES_CARREGADOS[m] === 0) delete porMateria[m]; });
  if(!Object.keys(porMateria).length) return [];   // nada seguido: nenhum peso pra ratear
  /* ORDEM_MATERIAS só decide a ORDEM de exibição — nunca quais matérias
     entram. Antes esta linha era `ORDEM_MATERIAS.filter(...)`, e quando a
     função rodava com a lista ainda vazia (o boot chamava aplicarFoco antes
     de carregar materias.json) o resultado era [] e a meta caía no fallback
     do concurso em foco, sem erro nenhum na tela. Matéria fora de
     ORDEM_MATERIAS agora vai para o fim em vez de sumir. A MESMA ordem
     também é o desempate de apportion() — deterministo dos dois lados. */
  const ordenadas = Object.keys(porMateria).sort((a,b)=>{
    const ia = ORDEM_MATERIAS.indexOf(a), ib = ORDEM_MATERIAS.indexOf(b);
    return (ia < 0 ? Infinity : ia) - (ib < 0 ? Infinity : ib);
  });
  /* Matéria com "metaPorFora": true em materias.json (hoje só o Modelo de
     redação; pedido do Francisco, 19/12, "Meta de 53") entra SOMADA: a cota
     dela é a fatia que teria no rateio de todas, e as outras matérias
     ficam com o rateio de META_DIARIA como se ela não existisse. Assim
     seguir o modelo não tira cartão de Português nem de Direito, e a meta
     do dia passa de 50 para 50 + a cota dele. Sozinha (nenhuma outra
     matéria seguida) ela fica com META_DIARIA inteira, como qualquer
     avulsa. */
  const porFora = m => !!(MATERIAS[m] && MATERIAS[m].metaPorFora) && !!porMateria[m] &&
                       porMateria[m].id === "avulsa";
  const comTodas = apportion(ordenadas.map(m=> porMateria[m].questoes), META_DIARIA);
  const dentro = ordenadas.filter(m=> !porFora(m));
  const cotasDentro = dentro.length < ordenadas.length && dentro.length
    ? apportion(dentro.map(m=> porMateria[m].questoes), META_DIARIA) : null;
  const cotas = ordenadas.map((m,i)=> cotasDentro && !porFora(m) ? cotasDentro[dentro.indexOf(m)] : comTodas[i]);
  return ordenadas.map((m,i)=>{
    const bl = porMateria[m];
    const topicos = escopo[m] ? Array.from(escopo[m]) : null;
    /* `questoes` é a fatia renormalizada de META_DIARIA — não soma mais
       revisão pendente (isso virou ordem de apresentação dentro da cota,
       não quantidade a mais; ver montarLoteSessao). `peso` é o valor de
       ANTES do rateio (a cota do edital/avulsa, já com a regra de "matéria
       repetida não soma, vale a maior" aplicada) — exposto à parte porque é
       ele quem carrega essa regra; `questoes` sozinho não permite mais
       provar isso, já que dois pesos diferentes na mesma chamada podem virar
       a mesma cota final por causa do arredondamento. nome da MATÉRIA, não
       do bloco: "Conhecimentos específicos" é o nome de três blocos
       diferentes (um por concurso), cada um cobrindo uma matéria diferente —
       usar bl.nome fazia a meta do dia mostrar três linhas idênticas e
       impossíveis de distinguir. MATERIAS[m].nome é sempre único. */
    const b = {id: bl.id+"@"+m, nome: (MATERIAS[m] && MATERIAS[m].nome) || bl.nome,
            questoes: cotas[i], peso: bl.questoes, materias: [m], topicos};
    if(cotasDentro && porFora(m)) b.porFora = true;   // soma por cima de META_DIARIA
    return b;
  });
}

/* Meta com uma prova em foco: a cota de cartão novo é só da prova escolhida,
   mas o que a pessoa já aprendeu para as outras provas seguidas continua
   voltando, senão seria esquecido justamente enquanto ela estuda para outra.

   Matéria seguida fora do foco vira bloco `soRevisao`, com o peso do menor
   bloco da prova em foco (mesma regra da avulsa: nunca pesa mais que matéria
   que cai na prova). A cota dele para no que existe para fazer hoje: cota sem
   cartão nenhum deixaria a meta impossível de fechar, então o que sobra volta
   para os blocos da prova, a soma continua em META_DIARIA e o bloco sem nada
   para fazer hoje nem aparece.

   `topicosRevisao` é o escopo da união dos seguidos. Dentro de uma matéria
   que está no foco, o recorte da prova (`topicos`) segue mandando no cartão
   novo, mas a revisão do que outra prova seguida cobra também entra. */
function blocosDoFoco(foco){
  const doFoco = blocosDaMeta([foco]);
  const uniao = blocosDaMeta(INSCRITOS);
  const naUniao = m => uniao.find(b=> b.materias[0] === m);
  const noFoco = m => doFoco.some(b=> b.materias[0] === m);

  const feitasHoje = E.diasMateria[hoje()] || {};
  const vencidas = {};
  fila().revisar.forEach(id=>{
    const x = porId[id], bl = x && naUniao(x.m);
    if(bl && noEscopo(bl.topicos, x)) vencidas[x.m] = (vencidas[x.m] || 0) + 1;
  });

  const menorPeso = doFoco.length ? Math.min.apply(null, doFoco.map(b=> b.peso)) : META_MATERIA_AVULSA;
  const fora = uniao.filter(b=> !noFoco(b.materias[0]) && !b.porFora).map(b=>{
    const m = b.materias[0];
    return Object.assign({}, b, {peso: menorPeso, soRevisao: true,
                                 limite: (feitasHoje[m] || 0) + (vencidas[m] || 0)});
  });

  const ordem = m => { const i = ORDEM_MATERIAS.indexOf(m); return i < 0 ? Infinity : i; };
  const presaPorFora = {};
  const todos = doFoco.concat(fora).sort((a,b)=> ordem(a.materias[0]) - ordem(b.materias[0]));
  /* bloco somado por fora (metaPorFora, blocosDaMeta) fica com a cota que já
     tem; o rateio de META_DIARIA é só entre os outros */
  todos.forEach((b,i)=>{ if(b.porFora) presaPorFora[i] = b.questoes; });

  /* Rateia, prende quem passou do limite e rateia de novo o resto entre os
     outros: soltar a sobra de um bloco pode empurrar outro para além do dele. */
  const presa = Object.assign({}, presaPorFora);
  let cotas, mudou;
  do{
    const pesos = todos.map((b,i)=> i in presa ? 0 : b.peso);
    const usado = Object.keys(presa).filter(i=> !(i in presaPorFora)).reduce((n,i)=> n + presa[i], 0);
    cotas = apportion(pesos, META_DIARIA - usado);
    mudou = false;
    todos.forEach((b,i)=>{
      if(b.soRevisao && !(i in presa) && cotas[i] > b.limite){ presa[i] = b.limite; mudou = true; }
    });
  }while(mudou);

  return todos.map((b,i)=> Object.assign({}, b, {
    questoes: i in presa ? presa[i] : cotas[i],
    topicosRevisao: naUniao(b.materias[0]).topicos
  })).filter(b=> !b.soRevisao || b.questoes > 0);
}

/* prova mais próxima entre os inscritos — é ela que representa o conjunto
   quando não há escopo escolhido (cabeçalho e contagem regressiva) */
function provaMaisProxima(){
  return INSCRITOS.reduce((a,c)=> (!a || diaUTC(c.data) < diaUTC(a.data)) ? c : a, null);
}

/* Escopo de estudo: null = estudar para TODOS os inscritos (meta somada);
   um id = estudar só para aquele concurso, e a meta encolhe para a dele.

   O banco carregado NÃO muda (isso é E.concursos, via materiasInscritas), só
   o que conta no dia — por isso trocar o escopo repinta em vez de recarregar.

   Sem NENHUM concurso/processo seletivo seguido (só matéria avulsa, ou nada
   ainda) CONCURSO fica null — não existe prova nenhuma pra responder "qual
   prova?", e inventar uma (data, regra de aprovação) violaria a regra 11 do
   CLAUDE.md. Simulado e a pergunta "quantos dias faltam" ficam indisponíveis
   nesse estado (ver pintarInicio); "Estudar agora" continua funcionando,
   porque fila() só depende do banco carregado, não de CONCURSO. */
/* Achata REQ_MATERIA num mapa de consulta direta, uma vez no boot, porque
   topicoAberto() é chamado a cada montagem de fila e varrer o JSON aninhado
   a cada cartão seria desperdício.

   REQUISITOS["portugues|Crase"] = ["Classes de palavras", "Regência"]   */
/* REQUISITOS_SUB["matematica|Aritmética|Juros"] = [{"t":"Aritmética","s":"Porcentagem"}]
   — mesma ideia de REQUISITOS, um nível mais fundo: pré-requisito ENTRE
   SUBTÓPICOS do mesmo tópico (ou de outro), não mais só entre tópicos. Ver
   subtopicoAberto() logo abaixo e "Ordem de aprendizado" no CLAUDE.md. */
function indexarRequisitos(){
  REQUISITOS = {};
  REQUISITOS_SUB = {};
  Object.keys(REQ_MATERIA).forEach(mid=>{
    const req = REQ_MATERIA[mid].requisitos || {};
    Object.keys(req).forEach(t=>{ REQUISITOS[mid + "|" + t] = req[t] || []; });
    const reqSub = REQ_MATERIA[mid].requisitos_subtopicos || {};
    Object.keys(reqSub).forEach(chave=>{ REQUISITOS_SUB[mid + "|" + chave] = reqSub[chave] || []; });
  });
}

function grauDe(q){ return (q && q.n) || 1; }

/* Até que degrau deste tópico a pessoa já pode receber CARTÃO NOVO.

   Regra: o degrau k+1 abre quando TODO cartão de degrau k daquele tópico está
   na caixa 2 ou acima — ou seja, foi respondido e acertado sem chute na
   última vez ("Sabia" sobe de caixa; "Chutei" e "Errei" voltam para a 1).
   Reaproveita o estado do Leitner que já existe, em vez de inventar um
   segundo sistema de domínio que precisaria ser guardado e sincronizado.

   Cartão nunca visto não está dominado, então o degrau não avança — é o que
   faz a escada segurar de verdade. */
const _cacheGrau = {};

/* 's' é opcional: sem ele, mede o tópico inteiro (comportamento de sempre).
   Com 's', mede só os cartões daquele subtópico — usado por baseDominada()
   quando um pré-requisito aponta para {t, s} em vez de para o tópico
   inteiro (ver "Pré-requisito pode apontar para um subtópico" no CLAUDE.md).

   Anda pelos graus que EXISTEM de verdade nesse escopo (m/t/s), não pelos
   inteiros 1,2,3... Descoberto na auditoria de requisitos_subtopicos de
   agosto/2026: vários subtópicos (ex. Aritmética|Fatoração em números
   primos) só têm cartão de nível 2+, sem nenhum de nível 1 — a versão
   antiga travava g=1 pra sempre nesse caso (checava porGrau[1], achava
   undefined, e nunca chegava a olhar o nível 2 mesmo 100% dominado), o que
   deixava esses subtópicos (e, no caso pré-existente de
   Geometria|Geometria analítica, o TÓPICO Vetores inteiro, que exige esse
   subtópico) permanentemente travados. Andar pelos graus presentes em vez
   de incrementar 1 por 1 corrige isso e também sobrevive a um buraco no
   meio (nível 1 e 3 sem nível 2) — no caso comum, sem buraco nenhum, o
   resultado é idêntico ao de sempre. */
function grauLiberado(m, t, s, noRecorte){
  const chave = m + "|" + t + "|" + (s || "") + (noRecorte ? "|recorte" : "");
  if(chave in _cacheGrau) return _cacheGrau[chave];
  const porGrau = {};
  cartoesDoTrecho(m, t, s, noRecorte).forEach(q=>{
    (porGrau[grauDe(q)] = porGrau[grauDe(q)] || []).push(q.id);
  });
  const graus = Object.keys(porGrau).map(Number).sort((a,b)=>a-b);
  let i = 0;
  while(i < graus.length && porGrau[graus[i]].every(id=>{
    const c = E.cartoes[id];
    return c && c.caixa >= 2;
  })) i++;
  // tudo dominado: sentinela "um grau além do último" (mesmo espírito do
  // g++ incondicional de sempre — nenhum cartão real tem esse nível)
  const g = i < graus.length ? graus[i] : (graus[graus.length-1] || 0) + 1;
  return _cacheGrau[chave] = g;
}

/* o cache vale por montagem de fila: responder um cartão muda o que está
   liberado, e a fila é remontada a cada sessão */
function limparCacheGrau(){
  for(const k in _cacheRecorte) delete _cacheRecorte[k];
  for(const k in _cacheFila) delete _cacheFila[k];
  for(const k in _cacheTrava) delete _cacheTrava[k];
  for(const k in _cacheGrau) delete _cacheGrau[k];
  for(const k in _cacheMenorGrau) delete _cacheMenorGrau[k];
}

/* Menor grau que EXISTE de verdade no escopo m/t/s — quase sempre 1 (cartão
   sem 'n' vale 1), mas alguns subtópicos só têm cartão de nível 2+ (ver o
   comentário de grauLiberado() acima). "Base dominada" tem que comparar
   contra o piso REAL desse escopo, não contra o literal 1: senão, um
   subtópico sem nível 1 passaria a barra sem ninguém ter estudado nada
   (grauLiberado começa nesse piso mesmo com zero progresso), ou — se o
   comparador ficasse hardcoded alto demais — nunca passaria (o bug que
   motivou esta auditoria: Vetores, que exige Geometria|Geometria analítica,
   um subtópico só com nível 2 e 3, ficava travado para sempre). */
const _cacheMenorGrau = {};

function menorGrauExistente(m, t, s, noRecorte){
  const chave = m + "|" + t + "|" + (s || "") + (noRecorte ? "|recorte" : "");
  if(chave in _cacheMenorGrau) return _cacheMenorGrau[chave];
  let menor = null;
  cartoesDoTrecho(m, t, s, noRecorte).forEach(q=>{
    const g = grauDe(q);
    if(menor === null || g < menor) menor = g;
  });
  return _cacheMenorGrau[chave] = (menor === null ? 1 : menor);
}

/* O recorte do edital vale também na FILA.

   Prova que recorta a matéria (`blocos[].topicos`) estuda só parte dela, mas a
   fila é da matéria inteira: no GCM de Angra, Lógica é o último tópico da fila de
   Matemática, atrás de Álgebra, Funções e Cálculo, que essa prova não cobra. Quem
   seguia só ela nunca abria Lógica, porque o que vinha antes nunca entrava na
   sessão. O mesmo prendia o CFAQ: Juros, fora do recorte, segurava a Aritmética.

   Por isso, num trecho DENTRO do recorte, o que está fora fica transparente: o
   requisito passa para o anterior da fila que cai no recorte, e um requisito
   recortado pela metade (Aritmética, de que o GCM cobra quatro subtópicos) tem a
   base medida só nos cartões do recorte. Trecho fora do recorte segue a fila de
   sempre, e matéria sem recorte nenhum também: nada muda para elas.

   O recorte é a união dos concursos seguidos, a mesma de blocosDaMeta(). Não muda
   com a prova em foco: a ordem de estudo não pode andar para trás a cada troca. */
const _cacheRecorte = {}, _cacheFila = {};
function recorteDaFila(m){
  if(m in _cacheRecorte) return _cacheRecorte[m];
  let r;                                       // undefined = matéria fora de todo concurso
  if((E.materiasAvulsas || []).indexOf(m) >= 0) r = null;
  else INSCRITOS.forEach(c=> (c.blocos || []).forEach(bl=>{
    if((bl.materias || []).indexOf(m) < 0 || r === null) return;
    if(!bl.topicos || !bl.topicos.length){ r = null; return; }
    r = r || [];
    bl.topicos.forEach(t=>{ if(r.indexOf(t) < 0) r.push(t); });
  }));
  return _cacheRecorte[m] = (r === undefined ? null : r);
}

/* Nome da matéria na tela Matérias. Recortada por um bloco só, ela aparece com
   o nome que o edital dá ao bloco: para quem segue só o GCM de Angra, a
   Matemática recortada É o "Raciocínio Lógico-Matemático" da prova. Sem
   recorte, ou com blocos de nomes diferentes na união (GCM e CFAQ juntos), fica
   o nome da matéria, que é o que de fato se estuda. Bloco com mais de uma
   matéria não empresta o nome: "Conhecimentos específicos" não diz qual é. */
function nomeNaTela(m){
  const proprio = (MATERIAS[m] && MATERIAS[m].nome) || m;
  if(recorteDaFila(m) === null) return proprio;
  const nomes = [];
  INSCRITOS.forEach(c=> (c.blocos || []).forEach(bl=>{
    if((bl.materias || []).indexOf(m) < 0) return;
    if(bl.materias.length !== 1 || !bl.nome) nomes.push(proprio);
    else if(nomes.indexOf(bl.nome) < 0) nomes.push(bl.nome);
  }));
  return nomes.length === 1 ? nomes[0] : proprio;
}

/* Os cartões em que se mede a base de um trecho. Recortado pela metade, só os do
   recorte; sem nenhum cartão no recorte, todos, que é a conta de sempre. */
function cartoesDoTrecho(m, t, s, noRecorte){
  const todos = BANCO.filter(q=> q.m === m && q.t === t && (!s || q.s === s));
  if(!noRecorte) return todos;
  const r = recorteDaFila(m);
  const dentro = todos.filter(q=> noEscopo(r, q));
  return dentro.length ? dentro : todos;
}

/* O trecho (tópico, ou {t,s}) tem cartão no recorte da matéria? Falso também
   quando a matéria não tem recorte: aí não há o que pular. */
function filaRecortada(m, dep){
  const r = recorteDaFila(m);
  if(r === null) return false;
  const t = typeof dep === "string" ? dep : dep.t;
  const s = typeof dep === "string" ? undefined : dep.s;
  const chave = "r|" + m + "|" + t + "|" + (s || "");
  if(chave in _cacheFila) return _cacheFila[chave];
  return _cacheFila[chave] = BANCO.some(q=> q.m === m && q.t === t && (!s || q.s === s) && noEscopo(r, q));
}

/* Requisitos que valem para o trecho: os da fila, com o que está fora do recorte
   trocado pelo que ELE exigia, até achar algo do recorte ou o começo da fila. */
function requisitosDaFila(m, t){
  const chave = "t|" + m + "|" + t;
  if(chave in _cacheFila) return _cacheFila[chave];
  const deps = REQUISITOS[m + "|" + t] || [];
  return _cacheFila[chave] = filaRecortada(m, t) ? pularForaDoRecorte(m, deps, {}) : deps;
}
function requisitosDaFilaSub(m, t, s){
  const chave = "s|" + m + "|" + t + "|" + s;
  if(chave in _cacheFila) return _cacheFila[chave];
  const deps = REQUISITOS_SUB[m + "|" + t + "|" + s] || [];
  return _cacheFila[chave] = filaRecortada(m, {t, s}) ? pularForaDoRecorte(m, deps, {}) : deps;
}
function pularForaDoRecorte(m, deps, vistos){
  const valem = [];
  deps.forEach(dep=>{
    if(filaRecortada(m, dep)){ valem.push(dep); return; }
    const t = typeof dep === "string" ? dep : dep.t;
    const s = typeof dep === "string" ? undefined : dep.s;
    const k = t + "|" + (s || "");
    if(vistos[k]) return;                      // ciclo já é barrado pelo validar; isto só não trava
    vistos[k] = true;
    const antes = s ? (REQUISITOS_SUB[m + "|" + t + "|" + s] || []) : (REQUISITOS[m + "|" + t] || []);
    pularForaDoRecorte(m, antes, vistos).forEach(d=> valem.push(d));
  });
  return valem;
}

function baseDominada(m, dep, noRecorte){
  const t = typeof dep === "string" ? dep : dep.t;
  const s = typeof dep === "string" ? undefined : dep.s;
  /* {t,s}: a barra a vencer é a do SUBTÓPICO exigido (que já inclui, por
     baixo, o tópico dele estar aberto — ver subtopicoAberto()), não só o
     tópico inteiro. Mesma razão transitiva de sempre: sem isto, quem tem a
     caixa de um subtópico em dia por coincidência (histórico de antes da
     escada existir) abriria o que depende dele sem ter passado pela cadeia. */
  if(s){ if(!subtopicoAberto(m, t, s)) return false; }
  else{ if(!topicoAberto(m, t)) return false; }
  return grauLiberado(m, t, s, noRecorte) > menorGrauExistente(m, t, s, noRecorte);
}

/* Requisitos que ainda faltam para este tópico abrir; vazio = aberto. */
function requisitosPendentes(m, t){
  const noRecorte = filaRecortada(m, t);
  return requisitosDaFila(m, t).filter(dep=> !baseDominada(m, dep, noRecorte));
}

function topicoAberto(m, t){ return !travaExternaPendente(m) && requisitosPendentes(m, t).length === 0; }

/* Matéria inteira que espera a base de OUTRA matéria: `trava_externa` em
   requisitos.json, como a Física universitária, que usa derivada e integral.
   A fila continua sendo por matéria; isto só decide quando ela começa.

   Vale até a pessoa responder o primeiro cartão da matéria: errar depois um
   cartão da base não pode esconder uma matéria já em andamento. Sem a matéria
   exigida carregada, não há como medir a base, e a trava não se aplica. */
const _cacheTrava = {};
function travaExternaPendente(m){
  if(m in _cacheTrava) return _cacheTrava[m];
  const tr = REQ_MATERIA[m] && REQ_MATERIA[m].trava_externa;
  let pendente = null;
  if(tr && BANCO.some(q=> q.m === tr.m) && !BANCO.some(q=> q.m === m && E.cartoes[q.id])
     && !baseDominada(tr.m, tr.t)) pendente = tr;
  _cacheTrava[m] = pendente;
  return pendente;
}

function requisitosPendentesSub(m, t, s){
  const noRecorte = filaRecortada(m, {t, s});
  return requisitosDaFilaSub(m, t, s).filter(dep=> !baseDominada(m, dep, noRecorte));
}

/* subtópico só abre se o TÓPICO dele já estiver aberto — a trava por
   subtópico é uma camada A MAIS, nunca um atalho que pule a de tópico. */
function subtopicoAberto(m, t, s){
  return topicoAberto(m, t) && requisitosPendentesSub(m, t, s).length === 0;
}

/* Rótulo de exibição de uma dependência pendente — string (tópico) sai como
   está; {t, s} vira "Subtópico (em Tópico)", senão a tela mostraria
   "[object Object]". */
function rotuloDep(d){ return typeof d === "string" ? d : d.s + " (em " + d.t + ")"; }

/* Cartão NOVO só entra com o tópico aberto, o subtópico aberto (quando tem
   `s` e há requisito para ele) E o degrau alcançado.

   O degrau é medido NO RECORTE MAIS FINO que o cartão tem: passar q.s aqui
   dá a cada subtópico a própria escada de nível, casada com a escada de
   desbloqueio. Medir pelo tópico inteiro empaca a escada e nunca destrava —
   é um bug real, ver HISTORICO.md. Cartão sem `s` cai no tópico inteiro
   automaticamente, que é o comportamento de sempre. */
function grauAberto(q){
  if(!topicoAberto(q.m, q.t)) return false;
  if(q.s && !subtopicoAberto(q.m, q.t, q.s)) return false;
  return grauDe(q) <= grauLiberado(q.m, q.t, q.s);
}

/* A escada só sobe. E.escada guarda, por recorte (matéria|tópico|subtópico), o
   degrau mais alto que já abriu para a conta, e isso nunca volta atrás: errar um
   cartão da base fecha cartão novo, como sempre, mas não desfaz o que já abriu.
   Olhar só o estado de agora não serve: a fila é uma corrente, e um erro na
   tabuada fecharia a Matemática inteira.

   revisaoEmEspera() diz qual revisão aguarda: cartão já respondido num trecho
   que a conta nunca abriu, como depois de mudar de lugar na escada. Ela não entra
   nas sessões nem conta como atraso, e volta sozinha quando o trecho abrir.
   Matéria de prova próxima não espera: esconder revisão perto da prova custa
   mais do que seguir a ordem. */
function chaveEscada(q){ return q.m + "|" + q.t + "|" + (q.s || ""); }
let _cacheHistoria = {};

/* Primeira vez de um recorte neste aparelho: o que já foi acertado alguma vez
   conta, mesmo que tenha caído de caixa depois. É mais frouxo que grauLiberado()
   de propósito: cartão que entrou no banco depois e ninguém respondeu não pode
   apagar o que a pessoa já tinha percorrido. */
function grauPelaHistoria(m, t, s, noRecorte){
  const chave = m + "|" + t + "|" + (s || "") + (noRecorte ? "|recorte" : "");
  if(chave in _cacheHistoria) return _cacheHistoria[chave];
  return _cacheHistoria[chave] = calcularGrauPelaHistoria(m, t, s, noRecorte);
}
function calcularGrauPelaHistoria(m, t, s, noRecorte){
  const porGrau = {};
  cartoesDoTrecho(m, t, s, noRecorte).forEach(q=>{
    (porGrau[grauDe(q)] = porGrau[grauDe(q)] || []).push(E.cartoes[q.id]);
  });
  const graus = Object.keys(porGrau).map(Number).sort((a,b)=>a-b);
  const respondidos = g => porGrau[g].filter(Boolean);
  const comResposta = graus.filter(g=> respondidos(g).length);
  if(!comResposta.length) return graus[0] || 1;
  const ultimo = comResposta[comResposta.length-1];
  for(const g of graus){
    if(g > ultimo) return g;
    if(respondidos(g).some(c=> !(c.acertos >= 1))) return g;
    if(g === ultimo && respondidos(g).length < porGrau[g].length) return g;
  }
  return graus[graus.length-1] + 1;
}

function basePelaHistoria(m, dep, noRecorte){
  const t = typeof dep === "string" ? dep : dep.t;
  const s = typeof dep === "string" ? undefined : dep.s;
  if(!(s ? subtopicoPelaHistoria(m, t, s) : topicoPelaHistoria(m, t))) return false;
  return grauPelaHistoria(m, t, s, noRecorte) > menorGrauExistente(m, t, s, noRecorte);
}
function topicoPelaHistoria(m, t){
  const chave = "t|" + m + "|" + t;
  if(chave in _cacheHistoria) return _cacheHistoria[chave];
  const noRecorte = filaRecortada(m, t);
  return _cacheHistoria[chave] = requisitosDaFila(m, t).every(dep=> basePelaHistoria(m, dep, noRecorte));
}
function subtopicoPelaHistoria(m, t, s){
  const chave = "s|" + m + "|" + t + "|" + s;
  if(chave in _cacheHistoria) return _cacheHistoria[chave];
  const noRecorte = filaRecortada(m, {t, s});
  return _cacheHistoria[chave] = topicoPelaHistoria(m, t)
    && requisitosDaFilaSub(m, t, s).every(dep=> basePelaHistoria(m, dep, noRecorte));
}

function atualizarEscada(){
  _cacheHistoria = {};
  if(!E.escada) E.escada = {};
  const vistos = {};
  BANCO.forEach(q=>{
    const k = chaveEscada(q);
    if(vistos[k]) return;
    vistos[k] = true;
    const aberto = topicoAberto(q.m, q.t) && (!q.s || subtopicoAberto(q.m, q.t, q.s));
    let grau = aberto ? grauLiberado(q.m, q.t, q.s) : 0;
    if(!(k in E.escada)){
      const abriu = q.s ? subtopicoPelaHistoria(q.m, q.t, q.s) : topicoPelaHistoria(q.m, q.t);
      if(abriu) grau = Math.max(grau, grauPelaHistoria(q.m, q.t, q.s));
    }
    E.escada[k] = Math.max(E.escada[k] || 0, grau);
  });
}

function revisaoEmEspera(q){
  if(!E.cartoes[q.id] || (E.escada && E.escada[chaveEscada(q)]) >= grauDe(q)) return false;
  return !materiaComProvaProxima(q.m);
}

const DIAS_SEM_ESPERA = 30;
function materiaComProvaProxima(m){
  const h = diaUTC(hoje());
  return INSCRITOS.some(c=>{
    const dias = Math.round((diaUTC(c.data) - h) / 86400000);
    return dias >= 0 && dias <= DIAS_SEM_ESPERA && c.blocos.some(b=> b.materias.indexOf(m) >= 0);
  });
}

/* {total, vencidas, porMateria: {m: {total, vencidas}}} dos cartões já respondidos
   que estão num trecho da escada que a conta nunca abriu. */
function emEspera(){
  limparCacheGrau();
  atualizarEscada();
  const h = hoje();
  const r = {total:0, vencidas:0, porMateria:{}};
  const inscrita = filtroInscricao();
  BANCO.forEach(q=>{
    if(!inscrita(q) || !revisaoEmEspera(q)) return;
    const pm = r.porMateria[q.m] = r.porMateria[q.m] || {total:0, vencidas:0};
    const vencida = E.cartoes[q.id].prox <= h;
    r.total++; pm.total++;
    if(vencida){ r.vencidas++; pm.vencidas++; }
  });
  return r;
}

/* união das matérias de TODOS os concursos inscritos, MAIS as matérias
   avulsas — não só do que está em foco. Seguir dois concursos precisa trazer
   o conteúdo dos dois para a fila, senão "seguir" não significa nada além de
   trocar o cabeçalho; matéria avulsa entra do mesmo jeito, sem bloco nenhum
   por trás. */
function materiasInscritas(){
  const usadas = {};
  INSCRITOS.forEach(c=> c.blocos.forEach(b=> b.materias.forEach(m=>{ usadas[m] = true; })));
  E.materiasAvulsas.forEach(m=>{ usadas[m] = true; });
  return ORDEM_MATERIAS.filter(m=>usadas[m]);
}

/* ACESSO POR PESSOA (pedido do Francisco, 19/12: "eu como administrador
   posso colocar cursos e matérias avulsas para quem eu quiser. Em vez da
   pessoa ter acesso a tudo"). O administrador libera, por conta, concursos
   inteiros e matérias avulsas (tabela `acessos`, schema.sql 2.5); a conta só
   vê e só segue o que foi liberado.

   `acesso` = {concursos:[ids], materias:[ids]}, ou null quando não há corte:
   administrador, offline.html, ou conta que ainda não recebeu a lista do
   servidor (migração não aplicada, ou nunca abriu com rede desde a v348).

   É um corte de TELA, escolhido por ele ("Coloca o 1"): as questões
   continuam em banco/*.json, num repositório público. Para bloqueio de
   verdade as questões teriam de ser servidas pelo Supabase com RLS por
   conta — por isso o corte inteiro passa por estas três funções, e não por
   CONCURSOS/ORDEM_MATERIAS soltos pelas telas. */
function concursosLiberados(acesso){
  return acesso ? CONCURSOS.filter(c=>acesso.concursos.indexOf(c.id) >= 0) : CONCURSOS;
}
function materiasLiberadas(acesso){
  return acesso ? ORDEM_MATERIAS.filter(m=>acesso.materias.indexOf(m) >= 0) : ORDEM_MATERIAS;
}
/* Recebe a lista nova do servidor e ajusta o que a conta segue. Devolve
   true se E.concursos ou E.materiasAvulsas mudou (quem chama refaz o foco).
   - O que foi TIRADO sai do que a conta segue. O progresso dos cartões fica
     (E.cartoes não é tocado) e volta a valer se liberarem de novo.
   - O que foi LIBERADO agora entra já seguido: ele "coloca" o curso para a
     pessoa, que não precisa ir a Ajustes marcar. Só o que é novo desde a
     última lista — o que a pessoa desmarcou em Ajustes continua desmarcado.
   - Primeira lista (não havia nenhuma): quem não seguia nada passa a seguir
     tudo o que tem liberado; quem já seguia algo só perde o que não está
     liberado (as contas antigas foram liberadas pelo que já estudavam). */
function receberAcesso(novo){
  const antigo = E.acessos || null;
  const seguiaNada = !E.concursos.length && !E.materiasAvulsas.length;
  const c0 = E.concursos.join(","), a0 = E.materiasAvulsas.join(",");
  const entra = (lista, tipo)=> lista.filter(id=>
    antigo ? antigo[tipo].indexOf(id) < 0 : seguiaNada);
  const cNovos = entra(novo.concursos, "concursos").filter(id=>CONCURSOS.some(c=>c.id===id));
  const mNovas = entra(novo.materias, "materias").filter(id=>MATERIAS[id]);
  cNovos.forEach(id=>{ if(E.concursos.indexOf(id) < 0) E.concursos.push(id); });
  mNovas.forEach(id=>{ if(E.materiasAvulsas.indexOf(id) < 0) E.materiasAvulsas.push(id); });
  E.acessos = {concursos: novo.concursos.slice(), materias: novo.materias.slice()};
  podarPorAcesso(E.acessos);
  return E.concursos.join(",") !== c0 || E.materiasAvulsas.join(",") !== a0;
}
/* Modelo de redação virou matéria avulsa (pedido do Francisco, 19/12:
   "separe a redação de modelo de redação. Deixe modelo de redação como uma
   matéria avulsa"). Os 32 cartões saíram de `redacao` para `modelo-redacao`
   com o mesmo enunciado, então o id e o progresso de cada um ficam. Falta só
   a conta que estudava Redação (pelo concurso ou como avulsa) passar a
   seguir a avulsa nova, para o modelo não sumir do estudo dela. Uma vez só:
   quem tirar depois em Ajustes não ganha de volta. Devolve true se mudou. */
function migrarModeloRedacao(){
  if(E.modeloRedacaoSeparado || !MATERIAS["modelo-redacao"]) return false;
  E.modeloRedacaoSeparado = true;
  const estudava = E.materiasAvulsas.indexOf("redacao") >= 0 ||
    CONCURSOS.some(c=>E.concursos.indexOf(c.id) >= 0 &&
      c.blocos.some(b=>b.materias.indexOf("redacao") >= 0));
  if(!estudava || E.materiasAvulsas.indexOf("modelo-redacao") >= 0) return false;
  E.materiasAvulsas.push("modelo-redacao");
  return true;
}
/* tira do que a conta segue o que não está liberado */
function podarPorAcesso(acesso){
  if(!acesso) return;
  E.concursos = E.concursos.filter(id=>acesso.concursos.indexOf(id) >= 0);
  E.materiasAvulsas = E.materiasAvulsas.filter(id=>acesso.materias.indexOf(id) >= 0);
  if(E.concursoAtivo && E.concursos.indexOf(E.concursoAtivo) < 0) E.concursoAtivo = E.concursos[0] || null;
  if(E.escopoEstudo && E.concursos.indexOf(E.escopoEstudo) < 0) E.escopoEstudo = null;
}

/* O que as Estatísticas contam (pedido do Francisco, 17/12: "apenas as
   questões de cursos e matérias inscritas"): cartão de matéria inscrita (de
   concurso seguido ou avulsa) e, dentro dela, no recorte do edital, o mesmo
   corte de fila() e revisoesPorDia(). Resposta antiga de fora não sai de
   E.cartoes: só deixa de entrar na conta, e volta a contar se a pessoa
   voltar a seguir a prova que cobre o assunto. Devolve um teste q -> bool,
   montado uma vez por pintura. */
function filtroInscricao(){
  const inscritas = new Set(materiasInscritas());
  return q => !!q && inscritas.has(q.m) && noEscopo(recorteDaFila(q.m), q);
}

const blocoDe = q => blocoDaMateria[q.m];

/* Resumo de estudo (banco/resumos/<matéria>.json): texto curto que ensina o
   tópico ou o subtópico ANTES do primeiro cartão novo dele. RESUMOS
   (index.html) é {chave: entrada}, chave "matéria|tópico" ou
   "matéria|tópico|subtópico". E.resumosLidos guarda o dia em que cada um foi
   lido.

   Aparece uma vez, só antes de cartão NOVO: revisão já pressupõe o assunto
   visto, e reler é o jeito menos eficiente de estudar — o resumo é porta de
   entrada, a recordação continua sendo dos cartões. O do tópico vem antes do
   do subtópico: primeiro o mapa, depois o detalhe. Nunca trava nada: quem
   pula segue estudando, e o texto continua na tela Matérias. */
const chaveResumo = (m, t, s) => m + "|" + t + (s ? "|" + s : "");
function resumoPendente(q){
  if(!q || E.cartoes[q.id]) return null;
  const lidos = E.resumosLidos || {};
  const candidatas = [chaveResumo(q.m, q.t)];
  if(q.s) candidatas.push(chaveResumo(q.m, q.t, q.s));
  for(const k of candidatas) if(RESUMOS[k] && !lidos[k]) return k;
  return null;
}

/* RELEITURA DOS RESUMOS. Depois de lido, o resumo volta para ser relido
   em intervalos crescentes — as mesmas caixas do Leitner dos cartões
   (INTERVALOS), a partir da caixa 2: relê amanhã, depois em 3, 7, 14, 30,
   60 e 120 dias. "Lembrava bem" sobe uma caixa; "Tinha esquecido" volta
   para a 2 (amanhã). A releitura não conta para a meta do dia nem para o
   simulado: é revisão de leitura, separada das questões.

   E.resumosRevisao = {chave: {caixa, prox}}. `null` quer dizer "ainda não
   montado": na primeira vez, prepararReleituras() cria a agenda dos
   resumos que já tinham sido lidos antes de a releitura existir,
   espalhando-os 3 por dia a partir de hoje (os lidos há mais tempo
   primeiro) — sem isso, todos venceriam juntos no primeiro dia. */
const RELEITURAS_POR_DIA_NA_MIGRACAO = 3;
function prepararReleituras(){
  if(E.resumosRevisao && typeof E.resumosRevisao === "object") return;
  const lidos = E.resumosLidos || {};
  const agenda = {};
  Object.keys(lidos)
    .sort((a,b)=> (lidos[a] < lidos[b] ? -1 : lidos[a] > lidos[b] ? 1 : cmpId(a,b)))
    .forEach((k,i)=>{
      agenda[k] = {caixa:2, prox: somarDias(hoje(), Math.floor(i / RELEITURAS_POR_DIA_NA_MIGRACAO))};
    });
  E.resumosRevisao = agenda;
}
/* primeira leitura: entra na agenda para reler amanhã */
function agendarPrimeiraLeitura(k){
  prepararReleituras();
  if(!E.resumosRevisao[k]) E.resumosRevisao[k] = {caixa:2, prox: proximaData(2)};
}
/* o que a releitura de hoje faria com o resumo: mesma conta para o botão
   (previsão) e para a gravação, como previsaoRevisao() nos cartões */
function caixaDaReleitura(k, lembrava){
  const r = (E.resumosRevisao || {})[k];
  const atual = r ? r.caixa : 1;
  return lembrava ? Math.min(CAIXA_MAX, Math.max(2, atual + 1)) : 2;
}
function previsaoReleitura(k, lembrava){
  const caixa = caixaDaReleitura(k, lembrava), data = proximaData(caixa);
  return {caixa, data, dias: Math.round((diaUTC(data) - diaUTC(hoje()))/86400000)};
}
/* No máximo RELEITURAS_POR_DIA resumos por dia (pedido dele, 19/12: "só
   mostre essa quantidade"). Não é meta: não tem banner nem contagem. Os que
   passarem disso esperam os dias seguintes na ordem em que venceram — o que
   venceu antes vem primeiro, porque continua com a data mais antiga.
   E.releiturasDoDia = {dia, n}: quantos já foram relidos hoje (Brasília). */
const RELEITURAS_POR_DIA = 5;
function relidosHoje(){
  const r = E.releiturasDoDia;
  return r && r.dia === hoje() ? r.n : 0;
}
function registrarReleitura(k, lembrava){
  prepararReleituras();
  const caixa = caixaDaReleitura(k, lembrava);
  E.resumosRevisao[k] = {caixa, prox: proximaData(caixa)};
  E.releiturasDoDia = {dia: hoje(), n: relidosHoje() + 1};
}
/* todos os resumos vencidos, só os das matérias carregadas (RESUMOS), os
   mais atrasados primeiro */
function resumosVencidos(){
  prepararReleituras();
  const h = hoje(), ag = E.resumosRevisao;
  return Object.keys(ag)
    .filter(k => RESUMOS[k] && ag[k].prox <= h)
    .sort((a,b)=> (ag[a].prox < ag[b].prox ? -1 : ag[a].prox > ag[b].prox ? 1 : cmpId(a,b)));
}
/* os de hoje: os mais antigos da fila, até completar RELEITURAS_POR_DIA */
function resumosParaReler(){
  return resumosVencidos().slice(0, Math.max(0, RELEITURAS_POR_DIA - relidosHoje()));
}

/* E.eventosProprios só cresce, e cada id é uma string de 36 caracteres.
   O comentário original estimava "poucos milhares em anos" — estimativa
   feita quando o banco era menor e a sessão terminava ao fim de um lote
   fixo. Com a sessão contínua e a meta somando revisão pendente, 40
   respostas por dia são ~570KB por ano só nesta lista; somada ao E.cartoes
   (uma entrada por cartão já visto) e aos quatro mapas de dias, o teto de
   ~5MB do localStorage deixa de ser teórico — e a falha de gravação é
   justamente a que salvar() passou a avisar, acima.

   Podar é seguro porque o id só serve numa janela curta: ele entra ao
   EMPURRAR e é consumido pelo PUXAR logo em seguida, dentro da mesma
   chamada de sincronizar(). Passado o cursor, o evento nunca mais volta e o
   id vira peso morto. O teto de 5.000 cobre milhares de ciclos de folga
   sobre essa janela de um; e só poda depois de um ciclo COMPLETO ter dado
   certo, que é o que garante que o cursor de fato avançou. */
const MAX_EVENTOS_PROPRIOS = 5000;

function podarEventosProprios(){
  const n = E.eventosProprios.length;
  if(n <= MAX_EVENTOS_PROPRIOS) return;
  E.eventosProprios = E.eventosProprios.slice(n - MAX_EVENTOS_PROPRIOS);
}

const FUSO_BRASILIA = "America/Sao_Paulo";

const fmtDiaBrasilia = new Intl.DateTimeFormat("en-CA", {timeZone: FUSO_BRASILIA, year:"numeric", month:"2-digit", day:"2-digit"});

const hoje = () => fmtDiaBrasilia.format(new Date());   // "AAAA-MM-DD", dia corrente em Brasília

/* "YYYY-MM-DD" -> Date ancorado em meia-noite UTC. Não é a mesma coisa que
   meia-noite de Brasília (são 3h de diferença), mas para SOMAR e COMPARAR
   datas isso não importa — o que importa é que todo o cálculo de calendário
   use sempre a mesma âncora, e nunca a hora local do aparelho. */
const diaUTC = txt => new Date(txt+"T00:00:00Z");

function somarDias(dataYMD, n){
  const d = diaUTC(dataYMD);
  d.setUTCDate(d.getUTCDate()+n);
  return d.toISOString().slice(0,10);
}

/* dias até a prova MAIS PRÓXIMA entre todos os inscritos — a que aperta
   primeiro, e por isso a que responde "quanto tempo ainda tenho".

   NENHUMA decisão do motor depende disto: o intervalo do Leitner é só a
   caixa (ver INTERVALOS). Quem usa é a tela — contagem regressiva no
   cabeçalho e o aviso de backlog vs. tempo restante. */
function diasAteMaisProxima(){
  return INSCRITOS.reduce((menor,c)=>{
    const d = Math.max(0, Math.ceil((diaUTC(c.data) - diaUTC(hoje()))/86400000));
    return Math.min(menor, d);
  }, Infinity);
}

/* Leitner puro: o intervalo depende SÓ da caixa, e a proximidade da prova
   não o encurta.

   8 caixas — eram 5, com o intervalo travado em 14 dias pra sempre depois
   disso: quem acertava um cartão 10 vezes seguidas continuava revisando a
   cada 14 dias, sem o espaçamento crescer com o domínio. As 3 caixas novas
   (30/60/120 dias) dão o que fazer pro cartão bem sabido, e a distância
   praticamente dobra a cada caixa, igual a curva de esquecimento pede.

   Consequência assumida: na reta final, cartão de caixa 5+ pode não voltar
   antes da prova. É de propósito. Comprimir revisão perto do exame só ajuda
   quem tem capacidade sobrando, e aqui o gargalo É a capacidade — meta de 50
   por dia contra banco de milhares de cartões. Cada slot gasto re-mostrando
   o que a pessoa acertou 4 ou 5 vezes seguidas (o mínimo para chegar na
   caixa 5) sai de cartão nunca visto, que na prova é questão perdida na
   certa. E as caixas 1 a 4 (1, 3, 7 e 14 dias) devolvem o cartão dentro de
   qualquer reta final sozinhas: quem errou recentemente continua vendo de
   novo, sem teto nenhum. Ver HISTORICO.md. */
const INTERVALOS = [0,1,3,7,14,30,60,120];

const CAIXA_MAX = INTERVALOS.length;   // caixa mais alta que existe

function proximaData(caixa){
  return somarDias(hoje(), INTERVALOS[Math.max(0,Math.min(CAIXA_MAX-1,caixa-1))]);
}

/* Em que caixa o cartão CAI depois de uma resposta: "sabia" sobe um degrau
   (até CAIXA_MAX), "chutei" e "errei" voltam para a 1.

   É função separada, e não uma linha dentro de registrar(), porque a tela
   mostra a data da próxima revisão no próprio botão, ANTES de a pessoa
   escolher. Duas contas paralelas da mesma coisa divergiriam sem ninguém
   perceber, e a data errada apareceria no botão que a pessoa aperta. Uma
   função, os dois caminhos. */
function caixaDepois(caixa, resultado, atraso){
  if(resultado !== "sabia") return 1;
  return Math.min(CAIXA_MAX, Math.max(caixa+1, caixaPeloTempo(caixa, atraso)));
}

/* BÔNUS DA REVISÃO ATRASADA (como o Anki faz no "Bom").

   Quem acerta um cartão que passou da data provou que lembra por MAIS tempo
   do que o intervalo da caixa dele. Sem o bônus, o cartão de caixa 3 (3
   dias) acertado depois de 20 dias sem ver subia só para a caixa 4 (7 dias)
   e voltava cedo demais, gastando vaga da meta com algo já retido.

   O tempo que conta é o intervalo da caixa MAIS METADE do atraso — metade,
   como o Anki, porque o dia exato em que a pessoa ainda lembrava não é
   conhecido: pode ter sido logo depois da data. Com esse tempo, o cartão
   sobe para a caixa seguinte à mais alta cujo intervalo ele já aguentou.
   Nunca sobe menos que o degrau normal, e nunca passa de CAIXA_MAX.

   Caixa 1 fica de fora: é reaprendizado (errou da última vez), e quem
   acabou de errar não ganha salto — sobe um degrau só, como sempre.
   `atraso` em dias; ausente ou <= 0, sem bônus. */
function caixaPeloTempo(caixa, atraso){
  if(!(atraso > 0) || caixa <= 1) return caixa + 1;
  const aguentou = INTERVALOS[Math.min(CAIXA_MAX, caixa) - 1] + atraso / 2;
  let alcancada = 1;
  for(let k = 1; k <= CAIXA_MAX; k++) if(INTERVALOS[k-1] <= aguentou) alcancada = k;
  return alcancada + 1;
}

/* Dias de atraso do cartão hoje: 0 se ainda não venceu ou se é novo. */
function atrasoDe(c){
  if(!c || !c.prox) return 0;
  return Math.max(0, Math.round((diaUTC(hoje()) - diaUTC(c.prox))/86400000));
}

/* QUESTÕES QUE VOCÊ SEMPRE ERRA ("leech", no Anki).

   Cartão que já foi errado (ou chutado) pelo menos ERROS_TEIMOSA vezes, e
   em pelo menos 40% das respostas, não está sendo resolvido pela repetição
   sozinha: volta, erra, volta. Marcar serve para a pessoa olhar com calma
   (reler a explicação, o resumo, a fonte), em vez de só girar a roda.

   A marca sai com 3 acertos seguidos (pedido do Francisco, 14/12): como
   o erro devolve o cartão à caixa 1 e cada acerto sobe uma, chegar à caixa
   CAIXA_SAI_TEIMOSA é acertar 3 vezes desde o último erro. A caixa já vai
   para a conta, então vale em qualquer aparelho. Errou de novo e ainda
   está nos 40%: volta para a lista. Não tira o cartão da fila nem muda o
   intervalo — só marca e lista. */
const ERROS_TEIMOSA = 4;
const CAIXA_SAI_TEIMOSA = 4;
function ehTeimosa(id){
  const c = E.cartoes[id];
  if(!c || c.erros < ERROS_TEIMOSA) return false;
  if(c.caixa >= CAIXA_SAI_TEIMOSA) return false;   // 3 acertos seguidos
  return c.erros / (c.acertos + c.erros) >= 0.4;
}
/* as teimosas do banco carregado, as mais erradas primeiro */
function listaTeimosas(){
  const inscrita = filtroInscricao();   // só o que a pessoa segue (17/12)
  return Object.keys(E.cartoes)
    .filter(id => inscrita(porId[id]) && ehTeimosa(id))
    .sort((a,b) => (E.cartoes[b].erros - E.cartoes[a].erros) || cmpId(a,b));
}

/* DOMÍNIO de um conjunto de questões (Estatísticas, "Domínio por matéria";
   pedido do Francisco, 18/12). Conta o conjunto INTEIRO, visto ou não:
   o que nunca apareceu pesa zero, para a porcentagem mostrar quanto da
   matéria do edital já está guardado, e não só como vai o que já foi visto.
   Cada cartão vale (caixa − 1)/(CAIXA_MAX − 1): nunca visto e caixa 1 valem
   0 (a caixa 1 é onde o erro joga o cartão), caixa 8 vale 100%, e as do
   meio sobem em degraus iguais. `pct` é a média sobre todos.
   Para a barra em 3 partes: "dominado" é caixa ≥ CAIXA_DOMINADO (aguentou
   14 dias sem ver), "andamento" é já visto abaixo disso. */
const CAIXA_DOMINADO = 5;
function dominioDe(questoes){
  const d = {n:0, soma:0, dominados:0, andamento:0, naoVistos:0, pct:0};
  questoes.forEach(q => {
    d.n++;
    const c = E.cartoes[q.id];
    if(!c){ d.naoVistos++; return; }
    const caixa = Math.max(1, Math.min(CAIXA_MAX, c.caixa || 1));
    d.soma += (caixa - 1) / (CAIXA_MAX - 1);
    if(caixa >= CAIXA_DOMINADO) d.dominados++; else d.andamento++;
  });
  d.pct = d.n ? d.soma / d.n * 100 : 0;
  return d;
}

/* Quando este cartão volta, se a resposta for `resultado` — a previsão que a
   tela mostra em cada botão. Cartão nunca respondido parte da caixa 1, o
   mesmo default de registrar(). `dias` é a distância até a data (0 = hoje),
   pronta para virar texto sem a tela ter que refazer conta de fuso. */
function previsaoRevisao(id, resultado){
  const c = E.cartoes[id];
  const caixa = caixaDepois(c ? c.caixa : 1, resultado, atrasoDe(c));
  const data = proximaData(caixa);
  return {caixa, data, dias: Math.round((diaUTC(data) - diaUTC(hoje()))/86400000)};
}

/* Desempate por ERRO e PESO DO BLOCO dentro do que JÁ VENCEU — o 6º
   critério de ordenarRevisoes(), logo abaixo, que é quem decide a ordem.

   Quando chega aqui, caixa, degrau e posição na fila já empataram, então o
   termo `c.caixa` se cancela e sobra só o desconto:

   - TAXA DE ERRO da própria questão — a que a pessoa já errou 4 vezes é mais
     urgente que a que ela errou uma. Só entra com histórico suficiente (3
     respostas), senão uma única resposta azarada dominaria a ordem.
   - PESO DO BLOCO na prova — por onde vale mais ponto. Mais fraco de
     propósito: peso de bloco não é sinal de dificuldade, só de retorno.

   A caixa continua na conta para o número fazer sentido sozinho (e os pesos
   0.6 e 0.3 somarem menos de 1, abaixo da distância entre duas caixas), mas
   quem ordena por caixa é ordenarRevisoes(). */
function prioridade(id){
  const c = E.cartoes[id];
  const respostas = c.acertos + c.erros;
  const erro = respostas >= 3 ? c.erros / respostas : 0;   // 0..1
  const bl = BLOCOS.find(b => b.id === blocoDe(porId[id]));
  const peso = bl ? bl.questoes / Math.max(1, E.meta) : 0; // 0..1
  return c.caixa - erro * 0.6 - peso * 0.3;
}

/* ORDEM DO QUE JÁ VENCEU (PADRAO-DOS-CARTOES.md, seção 4.2).

   Nada aqui adianta revisão: o espaçamento continua mandando em QUANDO o
   cartão volta. Isto decide só a ORDEM entre os que já venceram — o que
   importa quando a pessoa para no meio da sessão ou quando o atraso
   passa da capacidade do dia: o que fica para trás é o fim desta lista.

   Critérios, cada um só desempatando o anterior:

   1. REAPRENDIZADO antes de RETENÇÃO. Caixa 1 é "errei ou chutei na última
      vez": é onde a prova tira ponto, e cartão de base na caixa 1 tranca de
      novo o degrau e o tópico que dependem dele (grauLiberado exige caixa
      >= 2). Revisar primeiro é o que destrava o avanço.
   2. Na retenção, CAIXA MAIS ALTA PRIMEIRO. Cartão de caixa 6 levou meses de
      acerto para chegar lá; esquecido, volta para a 1 e o investimento some.
      É o que mais se perde deixando para amanhã. A caixa 2 (um acerto só
      depois do erro) fica por último — é o preço assumido.
   3. DEGRAU RELATIVO: grau do cartão menos o menor grau existente no recorte
      dele ({m,t,s} com subtópico, {m,t} sem) — 0 é a base da escada, a mesma
      definição de base que baseDominada() usa. Não o `n` puro: num
      subtópico só com nível 2 e 3, o 2 é a base.
   4. POSIÇÃO DO TÓPICO NA FILA, como fração da fila da matéria (0 = começo,
      1 = fim). Fração e não profundidade bruta porque as filas têm tamanhos
      diferentes — o 20º tópico de uma fila de 29 não está "mais longe" que
      o 15º de uma de 19.
   5. POSIÇÃO DO SUBTÓPICO na fila de subtópicos do tópico.
   6. prioridade(): taxa de erro e peso do bloco.
   7. id (cmpId) — embaralha o que ainda empatar.

   Comparação em camadas, e não um número só, para nenhum critério precisar
   de peso calibrado à mão para não atravessar o de cima.

   A chave de cada cartão é calculada uma vez: menor grau por recorte e
   profundidade máxima por matéria saem de uma passada só pelo BANCO, em vez
   de uma passada por recorte. */
function ordenarRevisoes(ids){
  const menorGrau = {}, maxProf = {}, memoT = {}, memoS = {};
  BANCO.forEach(q=>{
    const g = grauDe(q);
    const kt = q.m + "|" + q.t;
    if(!(kt in menorGrau) || g < menorGrau[kt]) menorGrau[kt] = g;
    if(q.s){
      const ks = kt + "|" + q.s;
      if(!(ks in menorGrau) || g < menorGrau[ks]) menorGrau[ks] = g;
    }
    const p = profundidadeTopico(q.m, q.t, memoT);
    if(!(q.m in maxProf) || p > maxProf[q.m]) maxProf[q.m] = p;
  });
  const chave = {};
  ids.forEach(id=>{
    const q = porId[id], c = E.cartoes[id];
    const recorte = q.m + "|" + q.t + (q.s ? "|" + q.s : "");
    const max = maxProf[q.m] || 0;
    chave[id] = [
      c.caixa <= 1 ? 0 : 1,
      -c.caixa,
      grauDe(q) - (menorGrau[recorte] || 1),
      max ? profundidadeTopico(q.m, q.t, memoT) / max : 0,
      q.s ? profundidadeSubtopico(q.m, q.t, q.s, memoS) : 0,
      prioridade(id),
    ];
  });
  return ids.slice().sort((a,b)=>{
    const ka = chave[a], kb = chave[b];
    for(let i = 0; i < ka.length; i++) if(ka[i] !== kb[i]) return ka[i] - kb[i];
    return cmpId(a, b);
  });
}

/* A ORDEM DO ARQUIVO NUNCA DECIDE NADA. Onde nenhum critério pedagógico
   distingue dois cartões, quem desempata é o id — e isso é um embaralhamento
   de graça: o id é o SHA-1 do enunciado truncado (regra 5), ou seja, um valor
   uniformemente aleatório sem relação nenhuma com o conteúdo do cartão nem
   com a posição dele no arquivo. Ordenar por id É embaralhar.

   Determinístico de propósito, em vez de Math.random(): fila() roda de novo a
   cada reabastecimento da sessão, então com sorteio a ordem mudaria no meio
   dela e nenhum teste conseguiria travar o comportamento. Sem semente, sem
   estado, igual para todo mundo.

   Isto NÃO é um segundo critério pedagógico por cima do que já existe — é o
   contrário: tira de cena um critério acidental (a ordem em que os cartões
   foram escritos no arquivo), que estava decidindo coisa que ninguém pediu.
   Sem ele, a tabuada saía 3x2, 3x3, 3x4... e dava pra responder somando o
   anterior em vez de lembrar. */
function cmpId(a, b){ return a < b ? -1 : a > b ? 1 : 0; }

function fila(){
  const h = hoje();
  limparCacheGrau();
  atualizarEscada();
  const revisar = [], novas = [];
  BANCO.forEach(q=>{
    const c = E.cartoes[q.id];
    /* cartão novo de degrau ainda fechado nem entra na fila: é o bloqueio da
       escada. Revisão só fica de fora se o trecho dela nunca abriu. */
    if(!c){ if(grauAberto(q)) novas.push(q.id); }
    else if(c.prox <= h && !revisaoEmEspera(q) && noEscopo(recorteDaFila(q.m), q)) revisar.push(q.id);
  });
  /* Revisão fora do recorte dos concursos seguidos (recorteDaFila, a união
     deles) não entra: a sessão não a entrega dentro da meta, e contá-la no
     botão da tela inicial deixava o número parado (15/12: ~150 de
     Aritmética e Classes de palavras, de antes do recorte do GCM). O cartão
     fica guardado e volta sozinho se a pessoa seguir uma prova que cobre
     o tópico. */
  /* ordenarRevisoes() manda na revisão; o id só entra quando todos os
     critérios dela empatam — e empatam muito: mesma caixa, mesmo degrau,
     mesmo recorte, sem histórico de erro dão exatamente a mesma chave. */
  const revisarOrdenado = ordenarRevisoes(revisar);
  /* `novas` não tem critério nenhum acima do id: a ordem pedagógica já foi
     imposta pelo filtro acima — o cartão só chega aqui se o tópico dele
     estiver aberto E o degrau dele alcançado, e dentro de um mesmo recorte
     aberto todos os cartões novos são do mesmo degrau. Ordenar por um
     segundo critério de "nível" foi o que criou a incoerência que motivou a
     remoção das camadas entre tópicos; o id não é critério, é a ausência
     deliberada de um. */
  novas.sort(cmpId);
  return {revisar: revisarOrdenado, novas};
}

/* Quanto do dia conta para a meta. Duas regras:

   1. Matéria fora de todos os blocos da meta não conta — senão quem segue
      dois concursos bateria a meta de um estudando só matéria do outro.
   2. Cada bloco tem teto próprio, a cota dele. Fazer 50 de Português numa
      cota de 10 conta 10, não 50: é o que faz a meta só fechar quando todas
      as áreas foram estudadas.

   Dois casos caem no `dias` bruto, sem detalhamento por matéria: dia
   anterior a diasMateria existir (retroagir seria inventar de qual matéria
   eram) e BLOCOS_META vazio (sem cota nenhuma para distribuir, contar tudo é
   melhor que travar em 0). O segundo hoje só acontece em estado transitório
   do boot ou para quem não segue nada — avulsa também vira bloco. */
function progressoDoDia(k){
  const porMat = E.diasMateria[k];
  if(!porMat || !BLOCOS_META.length) return E.dias[k] || 0;
  return BLOCOS_META.reduce((total, bl)=>{
    const feitas = bl.materias.reduce((n,m)=> n + (porMat[m]||0), 0);
    return total + Math.min(feitas, bl.questoes);
  }, 0);
}

function feitasHoje(){ return progressoDoDia(hoje()); }

/* A resposta que acabou de entrar (matéria m, dia k) fechou agora a cota do
   bloco dela? Igualdade, não >=: só a resposta que FECHA conta, as de depois
   (repetição de erro, estudo além da meta) não fecham de novo. É o gatilho
   para a sessão aberta tirar o resto daquela matéria (ver registrar()). */
function cotaFechouAgora(m, k){
  const bl = BLOCOS_META.find(b=> b.materias.indexOf(m) >= 0);
  if(!bl || !(bl.questoes > 0)) return false;
  const porMat = E.diasMateria[k] || {};
  return bl.materias.reduce((n,x)=> n + (porMat[x]||0), 0) === bl.questoes;
}

/* detalhamento por bloco do dia de hoje, para a tela inicial mostrar onde
   ainda falta — devolve [{nome, feitas, cota, avulsa}] na ordem dos blocos
   da meta (união dos inscritos), não só do concurso em foco. `avulsa` marca
   os blocos sintéticos que blocosDaMeta() cria a partir de E.materiasAvulsas
   (id "avulsa"), só para o rótulo "· avulsa" na tela — a cota já é uma
   cota de verdade, tratada igual à de qualquer bloco de concurso. */
function progressoPorBloco(k){
  const porMat = E.diasMateria[k] || {};
  return BLOCOS_META.map(bl=>({
    nome: bl.nome,
    feitas: bl.materias.reduce((n,m)=> n + (porMat[m]||0), 0),
    cota: bl.questoes,
    avulsa: bl.id.indexOf("avulsa@") === 0,
    soRevisao: !!bl.soRevisao
  }));
}

/* A árvore da tela Matérias. Matéria recortada pelos concursos seguidos mostra
   só o recorte (recorteDaFila, a união dos seguidos): o que fica fora nunca
   entra como cartão novo na sessão, e listar Cálculo para quem estuda o
   raciocínio lógico do GCM só faz o material parecer maior do que é. */
function resumoDoBanco(){
  const dados = {};
  BANCO.forEach(q=>{
    if(!noEscopo(recorteDaFila(q.m), q)) return;
    const d  = dados[q.m] = dados[q.m] || Object.assign(vazio(), {topicos:{}});
    const dt = d.topicos[q.t] = d.topicos[q.t] || Object.assign(vazio(), {subs:{}});
    const ds = q.s ? (dt.subs[q.s] = dt.subs[q.s] || vazio()) : null;
    const c = E.cartoes[q.id];
    [d, dt, ds].forEach(n=>{
      if(!n) return;
      n.total++;
      if(c){
        n.vistas++; n.ac += c.acertos; n.resp += c.acertos + c.erros;
        // "dominado" é o mesmo critério que grauLiberado usa pra destravar
        // degrau: caixa 2+ quer dizer "acertou sem chutar na última vez"
        if(c.caixa >= 2) n.dominados++;
      }
    });
    /* quanto do tópico (e, se houver subtópico, do PRÓPRIO subtópico) está
       atrás do degrau fechado, e quanto falta acertar pra abrir o próximo —
       a tela precisa dos dois pra explicar a trava. Grava nos dois níveis
       porque grauAberto() agora escala por subtópico quando o cartão tem um
       (ver comentário de grauAberto) — dt.graus fica pra tópico sem
       subtópico nenhum; ds.graus é o que trava de verdade quando existe. */
    const g = grauDe(q);
    dt.graus = dt.graus || {};
    const dg = dt.graus[g] = dt.graus[g] || {total:0, dominados:0};
    dg.total++;
    if(c && c.caixa >= 2) dg.dominados++;
    if(ds){
      ds.graus = ds.graus || {};
      const dgs = ds.graus[g] = ds.graus[g] || {total:0, dominados:0};
      dgs.total++;
      if(c && c.caixa >= 2) dgs.dominados++;
    }
  });

  /* Acrescenta o que o edital cobra e o banco ainda não cobre: tópico com
     total 0. Sem isto, item do conteúdo programático sem nenhum cartão fica
     invisível — que é justamente o pior caso descrito no Sinal 2 do
     PADRAO-DOS-CARTOES.md: estudar com sensação de cobertura completa e
     chegar na prova sem ter visto o assunto.

     Só entra matéria que a pessoa realmente segue (materiasInscritas), senão
     um concurso alheio encheria a tela de assunto que não vai cair. */
  materiasInscritas().forEach(mid=>{
    const oficial = TOPICOS_EDITAL[mid];
    if(!oficial || !oficial.topicos) return;
    /* recortada, só o tópico de edital que o recorte cita, inteiro ou por um
       subtópico — senão o tópico que acabou de sair voltaria como "sem cartão".
       O recorte por cartão ("#id") não precisa entrar aqui: o tópico do
       cartão citado já veio do banco, no laço acima. */
    const r = recorteDaFila(mid);
    const cita = t => r === null || r.some(x=> x === t || x.indexOf(t + "|") === 0);
    const d = dados[mid] = dados[mid] || Object.assign(vazio(), {topicos:{}});
    oficial.topicos.filter(cita).forEach(t=>{
      d.topicos[t] = d.topicos[t] || Object.assign(vazio(), {subs:{}});
    });
  });
  return dados;
}

/* Profundidade de um tópico no grafo de requisitos.json: 0 para quem não
   exige nada, e 1 + a maior profundidade entre o que ele exige, senão.
   É a mesma leitura de "quantos elos da corrente até a raiz" — quanto
   maior, mais tarde a escada libera aquele tópico. memo evita recalcular
   o mesmo tópico váras vezes (grafo é uma árvore/DAG, não uma lista). */
function profundidadeTopico(mid, t, memo){
  const chave = mid+"|"+t;
  if(chave in memo) return memo[chave];
  memo[chave] = 0;   // guarda de recursão: requisitos.json circular já é barrado pelo validar
  const deps = REQUISITOS[chave] || [];
  const prof = deps.reduce((max, dep)=>{
    const tdep = typeof dep === "string" ? dep : dep.t;
    return Math.max(max, 1 + profundidadeTopico(mid, tdep, memo));
  }, 0);
  memo[chave] = prof;
  return prof;
}

/* ordena tópicos pela ordem em que a escada de pré-requisitos os libera —
   quem não depende de nada vem primeiro, cada um só depois de tudo que
   exige. Matéria sem requisitos.json cai toda na profundidade 0 e a ordem
   volta a ser só por tamanho, como já era antes desta função existir. */
function porDesbloqueio(mid, mapa){
  const memo = {};
  return Object.keys(mapa).sort((x,y)=>
    profundidadeTopico(mid, x, memo) - profundidadeTopico(mid, y, memo)
    || mapa[y].total - mapa[x].total
    || x.localeCompare(y,"pt")
  );
}

/* mesma ideia de profundidadeTopico(), um nível mais fundo: profundidade de
   um SUBTÓPICO no grafo de requisitos_subtopicos. Uma dependência de
   subtópico é sempre {t,s} (nunca string solta — ver _forma_do_item em
   requisitos.json), e pode apontar pra um subtópico de OUTRO tópico (ex.:
   Trigonometria usa {Geometria,Triângulos) — por isso recebe mid+t+s
   completos, não só s, e a recursão desce por dep.t/dep.s, não por `t`
   fixo. */
function profundidadeSubtopico(mid, t, s, memo){
  const chave = mid+"|"+t+"|"+s;
  if(chave in memo) return memo[chave];
  memo[chave] = 0;
  const deps = REQUISITOS_SUB[chave] || [];
  const prof = deps.reduce((max, dep)=>
    Math.max(max, 1 + profundidadeSubtopico(mid, dep.t, dep.s, memo)), 0);
  memo[chave] = prof;
  return prof;
}

/* ordena os subtópicos de UM tópico pela ordem em que a escada de
   requisitos_subtopicos os libera — mesma regra de porDesbloqueio(), um
   nível mais fundo. Tópico sem requisitos_subtopicos cai todo na
   profundidade 0 e a ordem volta a ser só por tamanho. */
function porDesbloqueioSub(mid, t, mapa){
  const memo = {};
  return Object.keys(mapa).sort((x,y)=>
    profundidadeSubtopico(mid, t, x, memo) - profundidadeSubtopico(mid, t, y, memo)
    || mapa[y].total - mapa[x].total
    || x.localeCompare(y,"pt")
  );
}

/* Monta um LOTE de ids para a sessão — usada tanto para abrir a sessão
   quanto para reabastecê-la sem fechar (ver responder()/registrar() mais
   abaixo). `excluir` é o Set de ids já usados NESTA sessão, pra nunca
   repetir cartão no mesmo dia por reabastecimento (a repetição proposital
   de cartão errado usa outro caminho — ver agendarRepeticao()).

   Sem adiantamento de revisão em lugar nenhum aqui (removido a pedido: com
   a sessão contínua, "faltou pra fechar a cota" deixou de ser problema —
   quem reabastece pega mais de outra matéria/tópico ainda aberto, e a
   sessão só termina quando isso também vier vazio; estudar cartão antes da
   hora só enfraquecia o espaçamento sem essa necessidade). */
function montarLoteSessao(modo, filtro, excluir){
  const q = fila();
  let lista = [];
  if(modo==="erros"){
    /* sem sort por id, isto sairia na ordem em que os cartões entraram no
       E.cartoes — outra ordem acidental, ver cmpId() */
    const inscrita = filtroInscricao();   // o mesmo número que as Estatísticas mostram
    lista = Object.keys(E.cartoes).filter(id=>inscrita(porId[id]) && E.cartoes[id].caixa<=2 && E.cartoes[id].erros>0 && !excluir.has(id) && !revisaoEmEspera(porId[id])).sort(cmpId);
  } else if(modo==="teimosas"){
    /* revisão à parte das que a pessoa sempre erra, vencidas ou não: é
       estudo escolhido de propósito, como o caderno de erros */
    lista = listaTeimosas().filter(id => !excluir.has(id));
  } else if(modo==="filtro"){
    /* uma matéria ou um tópico isolado: vale a mesma ordem do estudo normal —
       o que está vencido primeiro, depois o que nunca foi visto */
    /* dentro do recorte dos seguidos, o mesmo que a tela Matérias mostra:
       "Estudar toda a matéria" não pode trazer o que ela escondeu */
    const alvo = BANCO.filter(x =>
      x.m===filtro.m && noEscopo(recorteDaFila(x.m), x) &&
      (!filtro.t || x.t===filtro.t) &&
      (!filtro.s || x.s===filtro.s));
    const h = hoje(), nov = [];
    let rev = [];
    limparCacheGrau();
    alvo.forEach(x=>{
      if(excluir.has(x.id)) return;
      const c = E.cartoes[x.id];
      /* mesma escada do estudo normal: estudar um tópico pela tela Matérias
         não pode ser um atalho para pular o degrau de baixo */
      if(!c){ if(grauAberto(x)) nov.push(x.id); }
      else if(c.prox <= h && !revisaoEmEspera(x)) rev.push(x.id);
    });
    rev = ordenarRevisoes(rev);   // mesma ordem do estudo normal
    nov.sort(cmpId);
    // revisão primeiro, cartão novo só se sobrar espaço — ver o comentário
    // no modo normal, mais abaixo, sobre a troca de intercalar() por isto
    lista = rev.concat(nov).slice(0, E.meta);
  } else {
    /* Monta a sessão RESPEITANDO A COTA DE CADA BLOCO DA META — a união dos
       concursos inscritos, não só o que está em foco. Antes isto seguia o
       foco, e quem seguia dois concursos nunca recebia a matéria exclusiva
       do outro; agora a sessão cobre tudo que a meta cobra, na mesma sessão.

       Sorteia dentro do escopo do bloco, quando ele existe (noEscopo): um
       concurso pode cobrar só parte da matéria — tópicos inteiros ou só
       alguns subtópicos deles. Sem `topicos` declarado, a matéria entra
       inteira.

       Cada bloco entra com o que ainda falta para fechar a cota dele. A
       cota (`bl.questoes`) é a fatia renormalizada da meta fixa — ver
       blocosDaMeta(). */
    const h = hoje();
    const porBloco = progressoPorBloco(h);
    /* CAPACIDADE DE HOJE é a soma do que falta em cada bloco — o mesmo
       número de sempre, só dado um nome porque agora ele é usado duas
       vezes: uma para REVISÃO (que enche essa capacidade inteira, de
       QUALQUER bloco, antes de qualquer cartão novo — ver abaixo) e outra
       para CARTÃO NOVO (que continua limitado à cota de cada bloco,
       individualmente, como sempre foi). */
    const areas = BLOCOS_META.map((bl,i)=>{
      const falta = Math.max(0, bl.questoes - Math.min(porBloco[i].feitas, bl.questoes));
      const daArea = topicos => id => {
        const x = porId[id];
        if(!x || excluir.has(id) || bl.materias.indexOf(x.m) < 0) return false;
        return noEscopo(topicos, x);
      };
      /* escopo próprio da revisão só existe com prova em foco: ver blocosDoFoco() */
      const rev = q.revisar.filter(daArea("topicosRevisao" in bl ? bl.topicosRevisao : bl.topicos));
      /* bloco só de revisão não empresta capacidade da prova em foco: é o que
         impede um atraso grande em outra matéria de engolir a sessão da prova */
      if(bl.soRevisao) return {falta, rev: rev.slice(0, falta), nov: []};
      return {falta, rev, nov: q.novas.filter(daArea(bl.topicos))};
    });
    const capacidade = areas.reduce((n,a)=> n + a.falta, 0);

    /* Revisão vem antes de cartão novo em TODA a sessão, não só dentro de
       cada matéria — e agora "dentro de cada matéria" deixou de ser a
       fronteira: revisão vencida de QUALQUER bloco com cota aberta entra
       na capacidade de hoje ANTES de cartão novo de QUALQUER outro,
       mesmo que isso tome mais espaço que a cota da PRÓPRIA matéria. Sem
       isso, um bloco com fila de revisão maior que a cota dele (`falta`)
       cedia lugar a cartão novo de um bloco vizinho com fila curta — a
       pessoa via revisão atrasada de uma matéria enquanto o app já
       oferecia conteúdo inédito de outra (ver HISTORICO.md).

       `q.revisar` já vem ordenado por ordenarRevisoes() (fila()); filtrar por
       área preserva essa ordem, então juntar as áreas e ordenar de novo é
       só reimpor a ordem GLOBAL onde a concatenação por bloco a
       desfez. */
    const todasRevisoes = [];
    areas.forEach(a=>{ if(a.falta) todasRevisoes.push.apply(todasRevisoes, a.rev); });
    const revs = ordenarRevisoes(todasRevisoes).slice(0, capacidade);

    /* Cartão NOVO continua com a cota de cada bloco, individualmente — é o
       que ela existe para dividir. Só muda o quanto dela sobra: um bloco
       cuja revisão consumiu mais que a própria cota (o "empréstimo" acima)
       não fica com saldo negativo emprestável a outro — fica com zero.

       `restante` é o que resta da CAPACIDADE DO DIA depois da revisão, e
       cada bloco só tira dele o que ainda não tirou — sem isto, o
       empréstimo do parágrafo anterior aconteceria só de um lado: a
       revisão de um bloco tomaria a capacidade de outro, mas cada bloco
       ainda ganharia cartão novo pela cota CHEIA dele, e a sessão inflaria
       além do dia inteiro (no exemplo do bug: 40 de revisão + 7 + 36 de
       novo = 83, quando a capacidade do dia é 50). O saldo que sobra
       depois da revisão é rateado na ordem de BLOCOS_META — a mesma ordem
       que já valia para agrupar cartão novo. */
    const revsSet = new Set(revs);
    let restante = capacidade - revs.length;
    const novs = [];
    areas.forEach(a=>{
      const tomado = a.rev.reduce((n,id)=> n + (revsSet.has(id) ? 1 : 0), 0);
      const disponivel = Math.max(0, a.falta - tomado);
      const parte = a.nov.slice(0, Math.min(disponivel, restante));
      novs.push.apply(novs, parte);
      restante -= parte.length;
    });
    lista = revs.concat(novs);
    /* nenhuma cota aberta (meta do dia já fechada) ou nada nas matérias da
       prova: sobra tudo que a pessoa segue e ainda está vencido ou liberado,
       sem respeitar cota de bloco nenhuma — é o "continuar estudando depois
       de bater a meta", real, não adiantado. Termina de vez só quando isto
       também vier vazio. */
    if(lista.length===0){
      /* com prova em foco entre várias seguidas, cartão novo continua sendo só
         dela, mesmo depois da meta; a revisão segue vindo de tudo */
      const foco = INSCRITOS.length > 1 ? INSCRITOS.find(c=> c.id === E.escopoEstudo) : null;
      const blocosNovo = foco ? blocosDaMeta([foco]) : null;
      const novoPermitido = id => !blocosNovo || blocosNovo.some(b=>
        b.materias.indexOf(porId[id].m) >= 0 && noEscopo(b.topicos, porId[id]));
      lista = q.revisar.filter(id=>!excluir.has(id))
        .concat(q.novas.filter(id=> !excluir.has(id) && novoPermitido(id)));
    }
  }
  return lista;
}

/* Errou ou chutou (não demonstrou saber de verdade): volta pra caixa 1 do
   Leitner como sempre (vale a partir de amanhã), E ganha uma repetição
   dentro da MESMA sessão, 5 a 10 cartões à frente — reforço de curto prazo,
   a pedido. Modo "erros" já É essa revisão, não duplica. Se errar de novo
   na repetição, agenda outra do mesmo jeito (auto-limitante na prática: a
   maioria acerta antes de virar um ciclo longo). */
function agendarRepeticao(id, resultado){
  if(resultado === "sabia" || !S || S.modo === "erros" || S.modo === "teimosas") return;
  const daqui = 5 + Math.floor(Math.random()*6);   // 5 a 10
  S.pendentes.push({id, apareceEm: S.pos + daqui});
}

function embaralhaOrdem(n){
  const p = Array.from({length:n}, (_,i)=>i);
  for(let i=p.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [p[i],p[j]]=[p[j],p[i]]; }
  return p;
}

/* Quantos cartões já respondidos vencem em cada balde de tempo, mais o que
   já está atrasado agora — só das matérias inscritas (mesmo escopo que o
   resto da tela usa). Não é a fila em si (que ainda respeita a trava de
   degrau para cartão NOVO): aqui a pergunta é só "quando isso vence", então
   nenhuma trava entra — revisão vencida nunca é travada (ver grauAberto),
   o forecast segue a mesma regra.

   As fronteiras (1, 7, 30, 120) não são números redondos escolhidos à toa:
   são os próprios intervalos do Leitner (INTERVALOS) — cada balde é onde
   uma caixa nova passa a vencer (caixa 3-4 → até 7 dias, caixa 5-6 → até
   30, caixa 7-8 → até 120). "Hoje"/"Amanhã" ficam isolados de propósito:
   são caixa 1 e caixa 2, a pressão mais imediata. Baldes são EXCLUSIVOS
   (cada cartão entra em um só), não cumulativos — um "em 8 a 30 dias"
   somado ao "hoje" daria a falsa impressão de que um inclui o outro.

   Os baldes contam a data real de vencimento (`prox`), não a caixa nominal.
   Hoje as duas coincidem — nada comprime intervalo —, mas `prox` é o que
   fila() lê para decidir o que vence, e o forecast tem que dizer o que a
   fila vai fazer, não o que a tabela de intervalos promete. */
/* O que o botão da tela inicial anuncia. `vencidas` é exatamente o que a
   sessão vai entregar primeiro (a mesma fila().revisar, que vem antes de
   cartão novo); `atrasadas` é a parte que já devia ter sido feita antes de
   hoje; `errouUltima` é a parte em caixa 1 — chutou ou errou na última vez,
   o sinal mais forte que o motor tem. */
function resumoPendencias(){
  const h = diaUTC(hoje());
  const r = fila().revisar;
  let atrasadas = 0, errouUltima = 0;
  r.forEach(id=>{
    const c = E.cartoes[id];
    if(!c) return;
    if(diaUTC(c.prox) < h) atrasadas++;
    if(c.caixa === 1) errouUltima++;
  });
  return {vencidas: r.length, atrasadas, errouUltima};
}

function revisoesPorDia(){
  const inscritas = materiasInscritas();
  const h = diaUTC(hoje());
  limparCacheGrau();
  atualizarEscada();
  const b = {atrasadas:0, hoje:0, amanha:0, semana:0, mes:0, resto:0};
  Object.keys(E.cartoes).forEach(id=>{
    const x = porId[id];
    if(!x || inscritas.indexOf(x.m) < 0 || revisaoEmEspera(x)) return;
    if(!noEscopo(recorteDaFila(x.m), x)) return;   // mesmo corte de fila()
    const diff = Math.round((diaUTC(E.cartoes[id].prox) - h) / 86400000);
    if(diff < 0) b.atrasadas++;
    else if(diff === 0) b.hoje++;
    else if(diff === 1) b.amanha++;
    else if(diff <= 7) b.semana++;
    else if(diff <= 30) b.mes++;
    else b.resto++;   // 31 a 120 dias — INTERVALOS nunca passa de 120
  });
  const dias = [];
  if(b.atrasadas) dias.push({rotulo:"Atrasadas", n:b.atrasadas});
  dias.push({rotulo:"Hoje", n:b.hoje});
  dias.push({rotulo:"Amanhã", n:b.amanha});
  dias.push({rotulo:"Em 2 a 7 dias", n:b.semana});
  dias.push({rotulo:"Em 8 a 30 dias", n:b.mes});
  dias.push({rotulo:"Em 31 a 120 dias", n:b.resto});
  return dias;
}
