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
  const ordemExib = ordemDeExibicao();
  const ordenadas = Object.keys(porMateria).sort((a,b)=>{
    const ia = ordemExib.indexOf(a), ib = ordemExib.indexOf(b);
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

  const ordemExib = ordemDeExibicao();
  const ordem = m => { const i = ordemExib.indexOf(m); return i < 0 ? Infinity : i; };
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
  /* Matéria do curso: a fila é a ordem da lista (cada tópico exige o
     anterior). Os requisitos entre subtópicos vêm do arquivo, quando tudo o
     que eles citam está na lista. */
  Object.keys(MATERIAS_CURSO).forEach(id=>{
    const def = MATERIAS_CURSO[id];
    const ts = [];
    def.topicos.forEach(x=>{ const t = x.split("|")[0]; if(ts.indexOf(t) < 0) ts.push(t); });
    ts.forEach((t,i)=>{ if(i > 0) REQUISITOS[id + "|" + t] = [ts[i-1]]; });
    def.de.forEach(a=>{
      const reqSub = (REQ_MATERIA[a] && REQ_MATERIA[a].requisitos_subtopicos) || {};
      Object.keys(reqSub).forEach(chave=>{
        if(ts.indexOf(chave.split("|")[0]) < 0) return;
        const deps = reqSub[chave] || [];
        if(deps.every(d=> ts.indexOf(typeof d === "string" ? d : d.t) >= 0)) REQUISITOS_SUB[id + "|" + chave] = deps;
      });
    });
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

/* O recorte que a TRAVA dos tópicos enxerga: o da fila (recorteDaFila) menos os
   tópicos que a pessoa desligou no cronograma. Tópico desligado fica
   transparente na fila, como tópico fora do edital: o seguinte passa a
   depender do anterior a ele (pularForaDoRecorte). A revisão não usa isto:
   cartão já visto de tópico desligado continua sendo revisado. */
function recorteDaTrava(m){
  const k = "trava|" + m;
  if(k in _cacheRecorte) return _cacheRecorte[k];
  const r = recorteDaFila(m);
  const fora = topicosForaDoPlano(m);
  if(!fora.length) return _cacheRecorte[k] = r;
  const base = r === null ? BANCO.filter(q=> q.m === m).map(q=> q.t).filter((t,i,a)=> a.indexOf(t) === i) : r;
  return _cacheRecorte[k] = base.filter(item=>{
    const t = item.charAt(0) === "#" ? (porId[item.slice(1)] || {}).t : item.split("|")[0];
    return fora.indexOf(t) < 0;
  });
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
  const r = recorteDaTrava(m);
  const dentro = todos.filter(q=> noEscopo(r, q));
  return dentro.length ? dentro : todos;
}

/* O trecho (tópico, ou {t,s}) tem cartão no recorte da matéria? Falso também
   quando a matéria não tem recorte: aí não há o que pular. */
function filaRecortada(m, dep){
  const r = recorteDaTrava(m);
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
   exigida carregada, não há como medir a base, e a trava não se aplica. Nem
   quando o tópico exigido fica fora do recorte das provas seguidas: quem segue
   só a PRF estuda a Física de Newton e não tem Integrais no recorte, então
   nunca chegaria a dominar a base, e a Física ficaria presa para sempre. */
const _cacheTrava = {};
function baseForaDoRecorte(tr){
  const r = recorteDaFila(tr.m);
  return r !== null && !BANCO.some(q=> q.m === tr.m && q.t === tr.t && noEscopo(r, q));
}
function travaExternaPendente(m){
  if(m in _cacheTrava) return _cacheTrava[m];
  const tr = REQ_MATERIA[m] && REQ_MATERIA[m].trava_externa;
  let pendente = null;
  if(tr && BANCO.some(q=> q.m === tr.m) && !BANCO.some(q=> q.m === m && E.cartoes[q.id])
     && !baseForaDoRecorte(tr) && !baseDominada(tr.m, tr.t)) pendente = tr;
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
   automaticamente, que é o comportamento de sempre.

   E é medido DENTRO DO RECORTE quando o trecho tem cartão nele (20/12): na
   GCM, Português é um recorte por id, e cartão de nível 1 fora dele nunca
   aparece para a pessoa. Medido no tópico inteiro, esse cartão invisível
   segurava para sempre o nível 2 do recorte (74 das 331 questões de Português
   da GCM ficavam presas assim). Mesma régua que topicoAberto() já usava para
   abrir o tópico. */
function degrauNoRecorte(q){ return filaRecortada(q.m, q.s ? {t: q.t, s: q.s} : q.t); }
function grauAberto(q){
  if(!topicoAberto(q.m, q.t)) return false;
  if(q.s && !subtopicoAberto(q.m, q.t, q.s)) return false;
  return grauDe(q) <= grauLiberado(q.m, q.t, q.s, degrauNoRecorte(q));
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
/* pela chave do ARQUIVO do cartão (q.arq), não da matéria em que ele conta:
   o tópico não se repete no banco, e assim mudar de curso (matéria do curso,
   ver atribuirMaterias) não fecha o que já tinha aberto */
function chaveEscada(q){ return (q.arq || q.m) + "|" + q.t + "|" + (q.s || ""); }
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
    const noRec = degrauNoRecorte(q);
    let grau = aberto ? grauLiberado(q.m, q.t, q.s, noRec) : 0;
    if(!(k in E.escada)){
      const abriu = q.s ? subtopicoPelaHistoria(q.m, q.t, q.s) : topicoPelaHistoria(q.m, q.t);
      if(abriu) grau = Math.max(grau, grauPelaHistoria(q.m, q.t, q.s, noRec));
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
  return ordemDeExibicao().filter(m=>usadas[m]);
}

/* ===== MATÉRIAS DO CURSO (pedido do Francisco, 27/12) =====================

   "Não tem como deixar uma questão vinculada a um tópico e a matéria ser
   apenas o conjunto de tópicos ordenados? Assim seria possível sempre deixar
   as matérias do jeito que fala no edital, mas cobrando apenas o que o edital
   pede." A questão mora num arquivo do banco (banco/<arquivo>.json, a matéria
   de materias.json) e pertence a um tópico, e o nome do tópico não se repete
   no banco inteiro (o validar.py barra). Um curso pode declarar em
   concursos.json as próprias matérias, com o nome do edital dele, como uma
   lista ORDENADA de tópicos ("Tópico" ou "Tópico|Subtópico") tirados dos
   arquivos de `de`:

     "materias": [{"id": "direito-penal", "nome": "Direito Penal",
                   "de": ["guarda-municipal"], "topicos": ["Fato típico", ...]}]

   e usá-las nos blocos como qualquer matéria. O recorte do bloco (`topicos`,
   com "#id" para questão solta) continua cortando o que o edital não pede.
   A ordem da lista é a fila de ensino da matéria (cada tópico exige o
   anterior, indexarRequisitos).

   Cada cartão continua sendo um só: mesmo id, mesmo progresso. Na carga,
   atribuirMaterias() põe em q.m a matéria em que ele conta para ESTA conta,
   e o arquivo de onde veio fica em q.arq. Quem segue dois cursos que usam o
   mesmo tópico vê cada questão uma vez só: ela conta na matéria do curso de
   prova futura mais próxima (depois os de prova passada ou sem data, na
   ordem de concursos.json), e por último nas avulsas. O que é do arquivo e
   não da matéria (a escada dos tópicos, os resumos lidos, o glossário) fica
   pela chave do arquivo, então trocar de curso não mexe nisso. */
const MATERIAS_CURSO = {};   // id -> {id, nome, de:[arquivos], topicos:[...], curso, doCurso:true}
const ARQUIVOS = {};         // arquivo -> cartões como vieram de banco/<arquivo>.json
const MODO_ARQUIVO = {};     // arquivo pedido -> "proprio" (a matéria dele foi pedida) | "curso" (só por matéria de curso)
const TOPICO_ARQUIVO = {};   // tópico -> arquivo (o nome do tópico não se repete no banco)

function registrarMateriasDosCursos(){
  Object.keys(MATERIAS_CURSO).forEach(id=>{ if(MATERIAS[id] === MATERIAS_CURSO[id]) delete MATERIAS[id]; delete MATERIAS_CURSO[id]; });
  CONCURSOS.forEach(c=> (c.materias || []).forEach(x=>{
    /* id de matéria do curso não pode ser o de um arquivo nem repetir entre
       cursos (validar.py barra); aqui só não deixa um estrago passar */
    if(!x || !x.id || MATERIAS[x.id] || MATERIAS_CURSO[x.id]) return;
    const def = {id: x.id, nome: x.nome || x.id, curso: c.id, doCurso: true,
                 de: (x.de || []).filter(a=> MATERIAS[a] && !MATERIAS[a].doCurso),
                 topicos: (x.topicos || []).slice()};
    MATERIAS_CURSO[x.id] = def;
    MATERIAS[x.id] = def;
  }));
}
function ehMateriaDoCurso(m){ return !!MATERIAS_CURSO[m]; }
/* arquivos do banco de que a matéria tira os cartões */
function arquivosDe(m){ return MATERIAS_CURSO[m] ? MATERIAS_CURSO[m].de : [m]; }
function arquivosInscritos(){
  const r = [];
  materiasInscritas().forEach(m=> arquivosDe(m).forEach(a=>{ if(r.indexOf(a) < 0) r.push(a); }));
  return r;
}
/* materias.json com cada matéria de curso logo depois do (primeiro) arquivo
   de onde ela tira os cartões, na ordem em que o curso as declara */
function ordemDeExibicao(){
  const r = ORDEM_MATERIAS.slice();
  const depoisDe = {};
  Object.keys(MATERIAS_CURSO).forEach(id=>{
    const a = MATERIAS_CURSO[id].de[0];
    let i = a in depoisDe ? r.indexOf(depoisDe[a]) : r.indexOf(a);
    if(i < 0){ r.push(id); return; }
    r.splice(i + 1, 0, id);
    depoisDe[a] = id;
  });
  return r;
}
/* o tópico (ou "Tópico|Subtópico") do cartão está na lista da matéria do curso */
function cartaoNaMateriaDoCurso(q, def){
  return def.de.indexOf(q.arq || q.m) >= 0 &&
    (def.topicos.indexOf(q.t) >= 0 || (!!q.s && def.topicos.indexOf(q.t + "|" + q.s) >= 0));
}
/* Em que matéria cada cartão conta para esta conta: a ordem de quem pega
   primeiro. Curso de prova futura mais próxima primeiro; depois prova
   passada ou sem data, na ordem de concursos.json; por fim as avulsas. */
function prioridadeDasMaterias(){
  const h = hoje();
  const futura = c => !!c.data && c.data >= h;
  const cursos = INSCRITOS.slice().sort((a,b)=>{
    if(futura(a) !== futura(b)) return futura(a) ? -1 : 1;
    if(futura(a) && a.data !== b.data) return a.data < b.data ? -1 : 1;
    return CONCURSOS.indexOf(a) - CONCURSOS.indexOf(b);
  });
  const r = [];
  cursos.forEach(c=> (c.blocos || []).forEach(b=> (b.materias || []).forEach(m=>{ if(r.indexOf(m) < 0) r.push(m); })));
  (E.materiasAvulsas || []).forEach(m=>{ if(r.indexOf(m) < 0) r.push(m); });
  return r;
}
function materiaDoCartao(q, prioridade){
  const a = q.arq || q.m;
  for(const m of prioridade){
    const def = MATERIAS_CURSO[m];
    if(def ? cartaoNaMateriaDoCurso(q, def) : m === a) return m;
  }
  return null;
}
/* Monta BANCO e porId a partir dos arquivos pedidos (MODO_ARQUIVO) que já
   chegaram (ARQUIVOS). Cartão de arquivo pedido só por matéria de curso, e
   que nenhuma matéria seguida pega, fica de fora: é o mesmo que arquivo não
   carregado para o resto do app. Pode rodar quantas vezes for preciso. */
/* Nome da matéria como o edital do curso a chama: concursos[].nomes =
   {arquivo: "Nome do edital"}. Só o nome muda; id, progresso, ordem e filas
   ficam os do arquivo. Quem segue vários cursos vê o nome do curso que vem
   primeiro (prova futura mais próxima, depois a ordem de concursos.json),
   a mesma ordem que decide em que matéria cada cartão conta. */
function aplicarNomesDosCursos(){
  Object.keys(MATERIAS).forEach(a=>{
    const def = MATERIAS[a];
    if(!def || def.doCurso) return;
    if(!("nomeBanco" in def)) def.nomeBanco = def.nome;
    def.nome = def.nomeBanco;
  });
  const h = hoje();
  const futura = c => !!c.data && c.data >= h;
  const cursos = (INSCRITOS || []).slice().sort((a,b)=>{
    if(futura(a) !== futura(b)) return futura(a) ? -1 : 1;
    if(futura(a) && a.data !== b.data) return a.data < b.data ? -1 : 1;
    return CONCURSOS.indexOf(a) - CONCURSOS.indexOf(b);
  });
  const feito = {};
  cursos.forEach(c=>{
    const nomes = c.nomes || {};
    Object.keys(nomes).forEach(a=>{
      const def = MATERIAS[a];
      if(feito[a] || !def || def.doCurso || !nomes[a]) return;
      def.nome = nomes[a];
      feito[a] = true;
    });
  });
}
function atribuirMaterias(){
  aplicarNomesDosCursos();
  const prioridade = prioridadeDasMaterias();
  const novo = [];
  Object.keys(porId).forEach(id=>{ delete porId[id]; });
  ORDEM_MATERIAS.filter(a=> MODO_ARQUIVO[a] && ARQUIVOS[a]).forEach(a=>{
    CARTOES_CARREGADOS[a] = ARQUIVOS[a].length;
    ARQUIVOS[a].forEach(q=>{
      if(!q.arq) q.arq = a;
      const m = materiaDoCartao(q, prioridade);
      q.m = m || a;
      if(!m && MODO_ARQUIVO[a] !== "proprio") return;
      novo.push(q);
      porId[q.id] = q;
    });
  });
  BANCO = novo;
  Object.keys(MATERIAS_CURSO).forEach(id=>{
    if(MATERIAS_CURSO[id].de.every(a=> ARQUIVOS[a] && MODO_ARQUIVO[a]))
      CARTOES_CARREGADOS[id] = novo.filter(q=> q.m === id).length;
    else delete CARTOES_CARREGADOS[id];
  });
  limparCacheGrau();
  _cacheHistoria = {};
  if(typeof limparCacheCronograma === "function") limparCacheCronograma();
}
/* Esquece o que foi pedido (o teste começa do zero; o app só poda pela
   união, em podarArquivos). Os arquivos já baixados ficam guardados. */
function esquecerArquivosPedidos(){ Object.keys(MODO_ARQUIVO).forEach(a=>{ delete MODO_ARQUIVO[a]; }); }
function pedirArquivos(lista){
  lista.forEach(m=> arquivosDe(m).forEach(a=>{
    if(!ehMateriaDoCurso(m)) MODO_ARQUIVO[a] = "proprio";
    else if(!MODO_ARQUIVO[a]) MODO_ARQUIVO[a] = "curso";
  }));
}
/* Deixa pedido só o que as matérias da lista usam */
function podarArquivos(lista){
  esquecerArquivosPedidos();
  pedirArquivos(lista);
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
/* Direito Administrativo e Direito Constitucional viraram duas matérias
   (pedido do Francisco, 19/12: "Separe direito administrativo e
   constitucional em duas matérias distintas"). Os cartões saíram de
   `direito-adm-const` com o mesmo enunciado, então id, caixa e histórico de
   cada um ficam. Aqui só mudam as chaves que levam o nome da matéria: a
   escada dos tópicos, os resumos lidos e agendados, o corte do cronograma e
   a contagem por dia das Estatísticas (essa não sabe o tópico, então é
   dividida pela proporção de cartões, 119 de 236 para Administrativo). Uma
   vez só. Devolve true se mudou algo. */
const DIREITO_VELHO = "direito-adm-const";
const DIREITO_ADM_TOPICOS = ["Organização da Administração Pública", "Princípios da Administração Pública",
  "Poderes administrativos", "Poder de polícia", "Abuso de poder", "Atos administrativos", "Agentes públicos",
  "Regime Jurídico Único de Angra dos Reis", "Responsabilidade civil do Estado", "Bens públicos",
  "Improbidade administrativa"];
function direitoNovo(t){
  return DIREITO_ADM_TOPICOS.indexOf(t) >= 0 ? "direito-administrativo" : "direito-constitucional";
}
function migrarDireitoSeparado(){
  if(E.direitoSeparado || !MATERIAS["direito-administrativo"]) return false;
  E.direitoSeparado = true;
  const pre = DIREITO_VELHO + "|";
  /* "matéria|tópico|..." -> a matéria nova do tópico */
  const renomear = obj => {
    if(!obj) return;
    Object.keys(obj).forEach(k=>{
      if(k.indexOf(pre) !== 0) return;
      const resto = k.slice(pre.length), t = resto.split("|")[0];
      const nova = direitoNovo(t) + "|" + resto;
      if(!(nova in obj)) obj[nova] = obj[k];
      delete obj[k];
    });
  };
  renomear(E.escada); renomear(E.resumosLidos); renomear(E.resumosRevisao);
  Object.keys(E.diasMateria || {}).forEach(d=>{
    const dia = E.diasMateria[d], n = dia && dia[DIREITO_VELHO];
    if(!n) return;
    const adm = Math.round(n * 119 / 236);
    dia["direito-administrativo"] = (dia["direito-administrativo"] || 0) + adm;
    dia["direito-constitucional"] = (dia["direito-constitucional"] || 0) + n - adm;
    delete dia[DIREITO_VELHO];
  });
  if(E.materiasZeradas && E.materiasZeradas[DIREITO_VELHO]){
    E.materiasZeradas["direito-administrativo"] = E.materiasZeradas["direito-constitucional"] = E.materiasZeradas[DIREITO_VELHO];
    delete E.materiasZeradas[DIREITO_VELHO];
  }
  const cr = E.cronograma;
  if(cr){
    if(cr.corte && DIREITO_VELHO in cr.corte){
      cr.corte["direito-administrativo"] = cr.corte["direito-constitucional"] = cr.corte[DIREITO_VELHO];
      delete cr.corte[DIREITO_VELHO];
    }
    if(cr.fora && Array.isArray(cr.fora[DIREITO_VELHO])){
      cr.fora[DIREITO_VELHO].forEach(t=>{ const m = direitoNovo(t); (cr.fora[m] = cr.fora[m] || []).push(t); });
      delete cr.fora[DIREITO_VELHO];
    }
  }
  const i = E.materiasAvulsas.indexOf(DIREITO_VELHO);
  if(i >= 0) E.materiasAvulsas.splice(i, 1, "direito-administrativo", "direito-constitucional");
  E.cronDia = null;
  return true;
}
/* Redação oficial saiu da matéria Redação para Português (28/12, pedido do
   Francisco: "Exclua as matérias de redação e modelo de redação" e, sobre as
   24 questões de Redação oficial, "Manter Redação oficial"). Os cartões têm o
   mesmo id, então caixa e histórico ficam; aqui só mudam as chaves que levam
   o arquivo na frente: a escada do tópico, o resumo lido e agendado e o
   tópico desligado no cronograma. Uma vez só. */
const REDACAO_OFICIAL = "Redação oficial";
function migrarRedacaoOficial(){
  if(E.redacaoOficialMovida) return false;
  E.redacaoOficialMovida = true;
  const velho = "redacao|" + REDACAO_OFICIAL, novo = "portugues|" + REDACAO_OFICIAL;
  let mudou = false;
  const renomear = obj => {
    if(!obj) return;
    Object.keys(obj).forEach(k=>{
      if(k !== velho && k.indexOf(velho + "|") !== 0) return;
      const nova = novo + k.slice(velho.length);
      if(!(nova in obj)) obj[nova] = obj[k];
      delete obj[k];
      mudou = true;
    });
  };
  renomear(E.escada); renomear(E.resumosLidos); renomear(E.resumosRevisao);
  const fora = E.cronograma && E.cronograma.fora;
  if(fora && Array.isArray(fora.redacao) && fora.redacao.indexOf(REDACAO_OFICIAL) >= 0){
    fora.redacao = fora.redacao.filter(t=> t !== REDACAO_OFICIAL);
    (fora.portugues = fora.portugues || []).push(REDACAO_OFICIAL);
    mudou = true;
  }
  return mudou;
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

/* GLOSSÁRIO DE SIGLAS E LEIS (pedido do Francisco, 19/12: "Sempre que tem
   uma sigla como “MJSP”, gostaria que colocasse entre parênteses por extenso.
   E sempre que tiver o número de uma lei, gostaria que falasse se é
   municipal, estadual ou federal e o nome dela"; ele escolheu o glossário).
   banco/glossario.json guarda cada sigla e cada norma uma vez, conferida na
   fonte, e o app completa o texto NA HORA DE MOSTRAR: o banco não muda, o id
   não muda, e questão nova já sai completa. Só a primeira vez em cada
   questão (enunciado, depois explicações; alternativas nunca), e só nas
   matérias de `materias` do arquivo (sigla tem sentido por área: MS é
   Mandado de Segurança em Direito e Ministério da Saúde em Enfermagem).
   Nada é completado quando o texto já traz o nome: "Nome (SIGLA)",
   "SIGLA (nome)", ou a lei dentro de parênteses depois do nome dela. */
let GLOSSARIO = null;
const _cacheExibicao = {};
function receberGlossario(g){
  GLOSSARIO = g && g.siglas && g.normas ? g : null;
  for(const k in _cacheExibicao) delete _cacheExibicao[k];
  if(!GLOSSARIO) return;
  const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const chaves = Object.keys(GLOSSARIO.siglas).sort((a,b)=> b.length - a.length);
  GLOSSARIO._reSigla = chaves.length ? new RegExp("(^|[^\\wÀ-ÿ])(" + chaves.map(esc).join("|") + ")(?![\\wÀ-ÿ])", "g") : null;
  const tipos = Array.from(new Set(Object.keys(GLOSSARIO.normas).map(k=> k.replace(/\s+[\d.]+$/, ""))))
    .sort((a,b)=> b.length - a.length);
  GLOSSARIO._reNorma = new RegExp("(^|[^\\wÀ-ÿ-])(" + tipos.map(esc).join("|") + ")(\\s+(?:federal|municipal|estadual))?(\\s+(?:n[º°o.]*\\s*)?)(\\d[\\d.]*\\d|\\d)(\\/\\d{2,4})?", "g");
}
/* O nome não pode entregar a resposta: em "Qual é o objeto da Lei
   4.118/1962?", pôr o nome da lei no enunciado responde a questão. Quando a
   maior parte das palavras do nome aparece numa alternativa, a questão fica
   só com a esfera e o nº (norma) ou só com a sigla (sigla). */
const _palavrasNome = n => (n || "").toLowerCase().split(/[^a-zà-ÿ0-9]+/).filter(w=> w.length > 4);
function nomeEntregaResposta(nome, alternativas){
  const ws = _palavrasNome(nome);
  if(ws.length < 2 || !alternativas) return false;
  return alternativas.some(a=>{ const t = (a || "").toLowerCase(); return ws.filter(w=> t.indexOf(w) >= 0).length * 2 >= ws.length; });
}
function completarTexto(t, m, vistos, alternativas){
  if(!GLOSSARIO || !t) return t;
  const baixo = t.toLowerCase();
  /* PADRÃO DA NORMA (pedido dele, 19/12: "Padronize a forma como escreve a
     lei"): na primeira vez em cada questão, tipo + esfera + nº + número/ano
     + (nome), como em "Lei federal nº 13.022/2014 (Estatuto Geral das
     Guardas Municipais)". Norma vale em qualquer matéria (o número não muda
     de sentido de uma área para outra); `modelo` serve às normas com órgão
     no nome ("Portaria federal nº {n} do MJSP (...)"). O nome não se repete
     quando o texto já traz: a norma entre parênteses depois do nome dela,
     "(" logo depois, ou o nome/apelido em outro ponto do mesmo texto. */
  t = t.replace(GLOSSARIO._reNorma, (tudo0, borda, tipo, esfera, meio, num, ano, pos0, txt)=>{
    const tudo = tudo0.slice(borda.length), pos = pos0 + borda.length;
    const chave = tipo + " " + num, n = GLOSSARIO.normas[chave];
    if(!n || vistos.has("n:" + chave)) return tudo0;
    vistos.add("n:" + chave);
    const antes = txt.slice(0, pos), depois = txt.slice(pos + tudo.length);
    const dataPorExtenso = /^,?\s*de \d{1,2}[ºo°]? de /.test(depois);
    const numero = num + (ano || (n.ano && !dataPorExtenso ? "/" + n.ano : ""));
    if(n.modelo) return borda + n.modelo.replace("{n}", numero);
    const dentroDeParenteses = antes.lastIndexOf("(") > antes.lastIndexOf(")");
    const temNome = !n.nome || dentroDeParenteses || nomeEntregaResposta(n.nome, alternativas) || /^\s*\(/.test(depois) ||
                    baixo.indexOf(n.nome.toLowerCase()) >= 0 || (n.apelido && baixo.indexOf(n.apelido.toLowerCase()) >= 0);
    return borda + tipo + (esfera || (n.esfera ? " " + n.esfera : "")) + " nº " + numero +
           (n.local ? " de " + n.local : "") + (temNome ? "" : " (" + n.nome + ")");
  });
  if(GLOSSARIO.materias && GLOSSARIO.materias.indexOf(m) < 0) return t;   // sigla tem sentido por área
  if(GLOSSARIO._reSigla) t = t.replace(GLOSSARIO._reSigla, (tudo, borda, sig, pos, txt)=>{
    const sg = GLOSSARIO.siglas[sig];
    if(!sg || vistos.has("s:" + sig)) return tudo;
    if(sg.materias && sg.materias.indexOf(m) < 0) return tudo;
    vistos.add("s:" + sig);
    const ini = pos + borda.length, depois = txt.slice(ini + sig.length), antes = txt.slice(0, ini);
    if(/^\s*\(/.test(depois) || txt.toLowerCase().indexOf(sg.nome.toLowerCase()) >= 0 ||
       nomeEntregaResposta(sg.nome, alternativas)) return tudo;
    /* dentro de parênteses, "(LGPD)" ou "(art. 5º do CPP)", o nome entra
       depois de vírgula, sem parênteses dentro de parênteses */
    if(/\(\s*$/.test(antes) || antes.lastIndexOf("(") > antes.lastIndexOf(")")) return borda + sig + ", " + sg.nome;
    return borda + sig + " (" + sg.nome + ")";
  });
  return t;
}
/* O que a tela mostra de uma questão: enunciado e explicações completados
   pelo glossário, na ordem em que a pessoa lê. O banco fica
   intacto (o editor e a correção usam o texto cru). */
function exibicao(q){
  if(!q) return q;
  if(!GLOSSARIO) return q;
  if(_cacheExibicao[q.id] && _cacheExibicao[q.id].src === q) return _cacheExibicao[q.id].v;
  const vistos = new Set();
  const alt = q.o || [];
  const v = {q: completarTexto(q.q, q.arq || q.m, vistos, alt)};
  /* alternativas ficam como estão: completar só uma delas a deixaria mais
     longa ou diferente das outras, e a forma passaria a apontar a resposta
     (PADRAO-DOS-CARTOES 1.3.1) */
  v.o = alt.slice();
  v.eo = Array.isArray(q.eo) ? q.eo.map(x=> typeof x === "string" ? completarTexto(x, q.arq || q.m, vistos, alt) : x) : q.eo;
  v.e = completarTexto(q.e, q.arq || q.m, vistos, alt);
  /* certo e errado: cada afirmativa ocupa o lugar do enunciado quando é
     mostrada, então a norma e a sigla se completam na primeira menção DELA
     (um conjunto de vistos por afirmativa), e a explicação segue o mesmo. */
  if(temCertoErrado(q)) v.ce = q.ce.map(x=>{
    const vs = new Set();
    return Object.assign({}, x, {a: completarTexto(x.a, q.arq || q.m, vs, []), e: completarTexto(x.e, q.arq || q.m, vs, [])});
  });
  const r = Object.assign({}, q, v);
  _cacheExibicao[q.id] = {src: q, v: r};
  return r;
}

/* CERTO E ERRADO (pedido dele, 25/12: "todo cartão criado a partir de agora
   seja feito em dois padrões. O atual e o de certo e errado. É possível
   escolher o padrão ao criar conta (deixe o de multipla escolha como
   predefinido) ou configurar os ajustes").

   O cartão continua um só: mesmo id, mesmo q, mesma caixa do Leitner. A
   versão certo e errado é o campo `ce`, duas afirmativas sobre o MESMO fato,
   uma verdadeira e uma falsa ({a, v, e}: afirmativa, verdadeira?, explicação).
   Cada vez que o cartão aparece no padrão certo e errado, sai uma das duas ao
   acaso, para a pessoa julgar o fato e não decorar "esta é certo". Acerto,
   erro, revisão, domínio, ranking e estatísticas não mudam: tudo é por id.

   E.padraoCartao: "multipla" (o predefinido) ou "certo-errado". Cartão sem
   `ce` (todo o banco anterior a 25/12) aparece em múltipla escolha mesmo no
   padrão certo e errado. O simulado segue o formato da prova, sempre
   múltipla escolha. */
const PADROES_CARTAO = ["multipla", "certo-errado"];
function temCertoErrado(q){
  if(!q || !Array.isArray(q.ce) || q.ce.length !== 2) return false;
  const ok = x => x && typeof x.a === "string" && x.a.trim() && typeof x.v === "boolean";
  return ok(q.ce[0]) && ok(q.ce[1]) && q.ce[0].v !== q.ce[1].v;
}
function padraoCartao(){
  return PADROES_CARTAO.indexOf(E.padraoCartao) >= 0 ? E.padraoCartao : "multipla";
}
function usaCertoErrado(q){ return padraoCartao() === "certo-errado" && temCertoErrado(q); }
/* r (0 a 1) é o sorteio; o teste passa o valor, o app passa Math.random() */
function afirmativaDoCartao(q, r){
  if(!temCertoErrado(q)) return null;
  const i = (typeof r === "number" ? r : Math.random()) < 0.5 ? 0 : 1;
  const ex = exibicao(q), lista = (ex && ex.ce) || q.ce;
  return Object.assign({i}, lista[i]);
}
function mudarPadraoCartao(p){
  if(PADROES_CARTAO.indexOf(p) < 0) return false;
  E.padraoCartao = p;
  E.padraoCartaoEm = new Date().toISOString();
  return true;
}
/* Quantas questões do que a pessoa estuda (matérias inscritas, recorte do
   edital) já têm a versão certo e errado — o aviso dos Ajustes. */
function contagemCertoErrado(){
  const dentro = filtroInscricao();
  let n = 0, com = 0;
  for(const q of BANCO){ if(!dentro(q)) continue; n++; if(temCertoErrado(q)) com++; }
  return {n, com};
}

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
/* pela chave do arquivo do tópico (TOPICO_ARQUIVO), qualquer que seja a
   matéria em que ele aparece: o texto vem de banco/resumos/<arquivo>.json, e
   o "já li" não muda quando a pessoa troca de curso */
const chaveResumo = (m, t, s) => (TOPICO_ARQUIVO[t] || m) + "|" + t + (s ? "|" + s : "");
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

/* RANKING (pedido do Francisco, 23/12: "Gostaria de criar um ranking no app.
   Me ajude a fazer de uma forma justa"; ele escolheu o domínio das
   Estatísticas: "Pode apertar sabia, mas com o tempo é certo que vai acabar
   errando e regredindo para a caixa 1").
   A nota de cada pessoa é dominioGeral(): a mesma conta de dominioDe(), sobre
   TODAS as questões que ela segue no recorte do edital (filtroInscricao),
   vistas ou não. É porcentagem do próprio curso, então curso com mais
   questões não vale mais pontos. Quem entra na lista é decidido no servidor
   (função ranking(), schema.sql 2.8): todas as contas aprovadas aparecem, e
   entra na classificação quem respondeu alguma questão nos últimos 7 dias.
   Os pontos do ranking saem de notaRanking(): cada questão com progresso vale
   caixa − 1 pontos (0 a 7, o mesmo degrau do domínio), e pessoas de cursos
   diferentes concorrem pela soma (pedido do Francisco, 23/12: "Gostaria que
   convertesse em pontos e desse o número. Pessoas cadastradas em cursos
   diferentes deveriam poder concorrer no ranking por quantidade de pontos").
   A questão com revisão atrasada ATRASO_FORA_DO_RANKING dias ou mais vale 0 (pedido do
   Francisco, 23/12: "As questões com atraso igual ou superior a 7 dias não
   contam no ranking"). Ela continua no total, senão atrasar subiria a nota.
   Vale também para revisão de assunto ainda bloqueado (palavras dele: "perde
   ponto sim se vencer a revisão por mais de 7 dias"). */
const APELIDO_MAX = 20;
const ATRASO_FORA_DO_RANKING = 7;
function dominioGeral(){
  const dentro = filtroInscricao();
  return dominioDe(BANCO.filter(q => dentro(q)));
}
/* Pontos ligados às QUESTÕES, não ao curso (pedido do Francisco, 23/12:
   "Mesmo que o curso saia da lista, se a questão continua ativa, os pontos
   se mantêm, respeitando a questão da revisão atrasada de 7 dias. Os pontos
   devem ser vinculados as questões, não ao curso"): soma todo cartão com
   progresso (E.cartoes, um por id, então questão de dois cursos conta uma
   vez) cuja questão ainda existe no banco. `ativa(id)` diz isso; sem ela,
   vale o banco carregado (porId), e a tela passa o índice completo quando
   há progresso de matéria que não está carregada (idsAtivosRanking, no
   index.html). `atrasadas` conta só as que perderam ponto (caixa 2+).
   `vence` diz em que dia cada ponto deixa de valer se a pessoa não revisar
   (vencimento da revisão + 7 dias): o servidor desconta sozinho, então quem
   parou de abrir o app vai perdendo os pontos no dia certo (pedido dele,
   23/12: "Só entra na classificação quem tem algum ponto, mesmo que inativo
   por estar em atraso"). */
function notaRanking(ativa){
  const valeId = ativa || (id => !!porId[id]);
  let pontos = 0, atrasadas = 0;
  const vence = {}, idsAtrasadas = [];
  Object.keys(E.cartoes).forEach(id => {
    if(!valeId(id)) return;
    const c = E.cartoes[id];
    const caixa = Math.max(1, Math.min(CAIXA_MAX, c.caixa || 1));
    if(atrasoDe(c) >= ATRASO_FORA_DO_RANKING){ if(caixa > 1){ atrasadas++; idsAtrasadas.push(id); } return; }
    if(caixa < 2) return;
    pontos += caixa - 1;
    if(c.prox){
      const dia = somarDias(c.prox, ATRASO_FORA_DO_RANKING);
      vence[dia] = (vence[dia] || 0) + caixa - 1;
    }
  });
  return {pontos, atrasadas, vence, idsAtrasadas};
}
/* espaços repetidos viram um, pontas somem, corta no tamanho que o servidor aceita */
function limparApelido(s){
  return String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, APELIDO_MAX);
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
  const peso = bl ? bl.questoes / META_DIARIA : 0; // 0..1 (escala fixa desde o cronograma)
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

/* =======================================================================
   CRONOGRAMA (pedido do Francisco, 19/12: "remove a sequência de estudo,
   remove a meta e transforma em um cronograma [...] onde é possível
   ajustar a quantidade de questões para conseguir ver tudo até a data
   estipulada"). Substitui a meta fixa de 50 (META_DIARIA continua só como
   peso interno de blocosDaMeta(), que segue sendo quem diz QUAIS matérias e
   QUE recorte a conta estuda).

   A conta, refeita a cada chamada:
     cartões no plano  = cartões do recorte de cada matéria, menos tópico
                         desligado e menos o corte por percentual;
     dias de novos     = de hoje até (data alvo − diasAntes − 1), sem os
                         dias marcados como sem estudo;
     novos do dia      = soma do que faltava em cada matéria no começo do
                         dia ÷ dias de novos, arredondado para cima, e
                         rateado entre as matérias pelo que falta em cada
                         uma (apportion). Estudar mais uma matéria baixa a
                         parte DELA nos dias seguintes; as outras não mudam
                         ("Mas eu quero que recalcule automaticamente. Caso
                         eu estude mais uma que outra").
   Revisão vencida vem toda, antes, sem teto. A trava dos tópicos continua
   ("Mude para manter o bloqueio dos topicos. O cronograma tem que ir abrindo
   os tópicos para avançar"): a parte do dia de uma matéria só sai do que
   está aberto, e o que não abriu volta para a conta dela nos dias seguintes.

   E.cronograma guarda as escolhas (null = padrão); E.cronDia guarda o que
   faltava no começo do dia, para saber quantos novos já saíram hoje sem
   contador próprio (funciona com a sincronização e offline). */
const CRON_DIAS_ANTES = 5;        // novos param 5 dias antes da prova (escolha dele, 19/12)
const CRON_NOVOS_SEM_PRAZO = 15;  // sem prova com data: novos por dia
const CRON_AGUENTO = 120;         // "limite máximo de questões por dia", só para a simulação
const CRON_ANTECIPA = 10;         // matéria de mais peso termina as novas 10 dias antes (opção A, 19/12)

function cronCfg(){
  const c = E.cronograma || {};
  return {
    dataAlvo: c.dataAlvo || null,
    diasAntes: typeof c.diasAntes === "number" ? c.diasAntes : CRON_DIAS_ANTES,
    aguento: typeof c.aguento === "number" ? c.aguento : CRON_AGUENTO,
    folgas: Array.isArray(c.folgas) ? c.folgas : [],
    corte: c.corte || {},
    fora: c.fora || {},
    novosSemPrazo: typeof c.novosSemPrazo === "number" ? c.novosSemPrazo : CRON_NOVOS_SEM_PRAZO,
    antecipa: typeof c.antecipa === "number" ? c.antecipa : CRON_ANTECIPA,
    modo: c.modo === "uma" ? "uma" : "juntas",
    ordem: Array.isArray(c.ordem) ? c.ordem : [],
    versao: c.versao || 0
  };
}

/* Muda uma escolha e marca a versão: o retrato do dia (E.cronDia) é refeito,
   senão um corte novo apareceria como "cartões feitos hoje". */
function mudarCronograma(campos, manterRetrato){
  const c = Object.assign({}, E.cronograma || {}, campos);
  /* mudar só a ORDEM das matérias (modo uma por vez) não muda o que falta em
     nenhuma: o retrato do dia fica, e o que já saiu hoje continua contando */
  if(!manterRetrato) c.versao = (c.versao || 0) + 1;
  c.atualizado = new Date().toISOString();
  E.cronograma = c;
  limparCacheCronograma();
}

/* Data alvo de uma matéria: a escolhida na tela de ajuste, se ainda não
   passou; senão a prova seguida mais próxima que cobra a matéria (quem segue
   duas provas não divide Física até a prova de Português); matéria avulsa
   ou sem prova futura fica com a prova em foco / mais próxima (CONCURSO).
   Sem nenhuma, null = sem prazo. Sem `m`, a data geral (a do CONCURSO). */
function cronDataAlvo(m){
  const h = hoje(), c = cronCfg();
  if(c.dataAlvo && c.dataAlvo > h) return c.dataAlvo;
  if(m){
    const datas = INSCRITOS.filter(k=> k.data > h && (!E.escopoEstudo || k.id === E.escopoEstudo) &&
      (k.blocos || []).some(b=> (b.materias || []).indexOf(m) >= 0)).map(k=> k.data).sort();
    if(datas.length) return datas[0];
  }
  return CONCURSO && CONCURSO.data && CONCURSO.data > h ? CONCURSO.data : null;
}
function cronFimNovos(m){
  const alvo = cronDataAlvo(m);
  return alvo ? somarDias(alvo, -(cronCfg().diasAntes + 1)) : null;
}

/* PESO DA PROVA (pedido do Francisco, 19/12: "levasse em conta o peso das
   matérias na prova para determinar a quantidade que questões estudar", e
   ele escolheu a opção A do plano). Os pontos de um bloco são questões ×
   pontos por questão; o bloco discursivo vale a nota máxima do edital
   (`notaMaxima`, no GCM a redação de 0 a 30, item 15) ou, sem ela, o menor
   bloco objetivo. Matéria "de mais peso" é a que está num bloco que vale
   MAIS que a média dos blocos da prova que dá a data dela. Ela termina as
   questões novas `antecipa` dias antes das outras, no mesmo ritmo todo dia,
   e ganha esses dias a mais só de revisão. Dividir cada dia pelo peso (a
   opção B) jogava a matéria leve toda para a última semana. */
function pontosDoBloco(bl, c){
  if(bl.discursiva){
    if(typeof bl.notaMaxima === "number") return bl.notaMaxima;
    const obj = (c.blocos || []).filter(b=> b.questoes > 0).map(b=> b.questoes * (b.pontos || 1));
    return obj.length ? Math.min.apply(null, obj) : 0;
  }
  return (bl.questoes || 0) * (bl.pontos || 1);
}
function provaDaMateria(m){
  const h = hoje(), alvo = cronDataAlvo(m);
  return INSCRITOS.find(k=> k.data === alvo && k.data > h &&
    (k.blocos || []).some(b=> (b.materias || []).indexOf(m) >= 0)) || null;
}
function cronPesada(m){
  const c = provaDaMateria(m);
  if(!c) return false;
  const bl = c.blocos.find(b=> (b.materias || []).indexOf(m) >= 0);
  const pts = c.blocos.map(b=> pontosDoBloco(b, c));
  const media = pts.reduce((n,x)=> n + x, 0) / pts.length;
  return pontosDoBloco(bl, c) > media;
}
function cronFimDaMateria(m){
  const alvo = cronDataAlvo(m);
  if(!alvo) return null;
  const c = cronCfg();
  /* uma matéria por vez: a ordem escolhida pela pessoa já decide quem termina
     primeiro, então a antecipação das matérias de mais peso não entra */
  const antes = c.modo === "uma" ? 0 : (cronPesada(m) ? c.antecipa : 0);
  return somarDias(alvo, -(c.diasAntes + 1 + antes));
}

/* UMA MATÉRIA POR VEZ (pedido do Francisco, 27/12: "escolher a forma
   convencional ou focar em uma matéria por vez. E depois seguir com as
   revisões e fazer a segunda e assim por diante"). Decisões dele: a pessoa
   decide a ordem; a matéria fica "vista" quando todos os cartões dela no
   plano foram vistos ("Não é bem aprendida, mas matéria vista"); um modo só
   para todos os cursos, com uma ordem única ("Teria que escolher apenas um
   modo, mas a pessoa organiza as matérias como quiser"); e matéria que ganha
   questões novas volta a ser a prioridade se vier antes na ordem ("Ela tem
   que voltar a ser a prioridade caso seja prioridade"). Por isso a matéria
   atual não é gravada: é sempre a primeira da ordem que ainda tem cartão novo
   no plano.

   O total de novas do dia é o mesmo do modo de todas juntas (a soma das
   partes de cada grupo de data); só muda para onde ele vai: tudo para a
   primeira matéria da ordem, e o que ela não tem mais vai para a seguinte.
   A matéria que soma por fora (Modelo de redação) continua por cima, fora
   da ordem. */
function cronOrdem(){
  const ordem = cronCfg().ordem;
  const lista = cronMaterias().filter(b=> !b.porFora).map(b=> b.m);
  return lista.slice().sort((a,b)=> posNaOrdem(ordem, lista, a) - posNaOrdem(ordem, lista, b));
}
/* posição de uma matéria na ordem gravada. A que não está nela vai para o
   fim, menos a matéria de curso cujo arquivo está (a ordem foi gravada quando
   o curso usava o arquivo direto): essa fica logo depois dele */
function posNaOrdem(ordem, lista, m){
  const i = ordem.indexOf(m);
  if(i >= 0) return i;
  const def = MATERIAS_CURSO[m];
  const o = def ? ordem.indexOf(def.de[0]) : -1;
  if(o >= 0) return o + (lista.indexOf(m) + 1) / (lista.length + 2);
  return ordem.length + lista.indexOf(m);
}
/* matérias da ordem que a pessoa ainda não arrumou (curso ou avulsa nova):
   entram no fim, e a tela marca como "nova". Sem ordem gravada, nenhuma. */
function cronMateriasNovasNaOrdem(){
  const ordem = cronCfg().ordem;
  if(!ordem.length) return [];
  return cronOrdem().filter(m=> ordem.indexOf(m) < 0 &&
    !(MATERIAS_CURSO[m] && ordem.indexOf(MATERIAS_CURSO[m].de[0]) >= 0));
}
/* o n-ésimo dia de estudo (1 = o primeiro) a partir de `desde`, pulando os
   dias marcados como sem estudo */
function cronNesimoDiaDeEstudo(desde, n){
  const folga = new Set(cronCfg().folgas);
  let d = desde, conta = 0;
  for(let i = 0; i < 3660; i++, d = somarDias(d, 1)){
    if(!folga.has(d)) conta++;
    if(conta >= n) return d;
  }
  return d;
}
/* dias de estudo com cartão novo, de `desde` até `fim`, inclusive, sem os
   dias marcados como sem estudo */
function cronDiasDeNovos(desde, fim){
  if(fim === undefined) fim = cronFimNovos();
  if(!fim || fim < desde) return 0;
  const folga = new Set(cronCfg().folgas);
  let n = 0;
  for(let d = desde, i = 0; d <= fim && i < 3660; d = somarDias(d, 1), i++) if(!folga.has(d)) n++;
  return n;
}

/* matérias que recebem cartão novo: as da meta de antes (blocosDaMeta, ou só
   as da prova em foco), menos as de só revisão */
function cronMaterias(){
  return BLOCOS_META.filter(b=> !b.soRevisao && b.materias.length === 1)
    .map(b=> ({m: b.materias[0], nome: nomeNaTela(b.materias[0]), topicos: b.topicos, porFora: !!b.porFora}));
}

function topicosForaDoPlano(m){
  const f = cronCfg().fora[m];
  return Array.isArray(f) ? f : [];
}

/* Os cartões de uma matéria que estão no plano. O percentual tira primeiro os
   níveis mais altos (n maior), e nunca o nível mais baixo de cada trecho
   (tópico|subtópico): é ele que abre o tópico seguinte na trava, então cortar
   não para a fila. Por isso o corte pode ficar um pouco menor que o pedido. */
const _cacheCron = {};
function limparCacheCronograma(){ for(const k in _cacheCron) delete _cacheCron[k]; }
function cronCartoes(m, topicos){
  const c = cronCfg();
  const chave = m + "|" + c.versao + "|" + BANCO.length + "|" + JSON.stringify(topicos || null);
  if(chave in _cacheCron) return _cacheCron[chave];
  const fora = topicosForaDoPlano(m);
  let lista = BANCO.filter(q=> q.m === m && noEscopo(topicos, q) && fora.indexOf(q.t) < 0);
  const pct = c.corte[m];
  if(typeof pct === "number" && pct < 100){
    const menor = {};
    lista.forEach(q=>{ const k = q.t + "|" + (q.s || ""); if(!(k in menor) || grauDe(q) < menor[k]) menor[k] = grauDe(q); });
    const cortar = lista.length - Math.ceil(lista.length * Math.max(0, pct) / 100);
    const sai = new Set(lista.filter(q=> grauDe(q) > menor[q.t + "|" + (q.s || "")])
      .sort((a,b)=> grauDe(b) - grauDe(a) || cmpId(a.id, b.id))
      .slice(0, Math.max(0, cortar)).map(q=> q.id));
    lista = lista.filter(q=> !sai.has(q.id));
  }
  return _cacheCron[chave] = lista.map(q=> q.id);
}
function cronIdsNoPlano(){
  const s = new Set();
  cronMaterias().forEach(b=> cronCartoes(b.m, b.topicos).forEach(id=> s.add(id)));
  return s;
}

/* O cronograma de hoje: por matéria, quanto tem no plano, quanto já viu,
   quanto falta, a parte de hoje, quanto dela já saiu e quanto resta.
   modo: "prazo" (tem data), "fim" (já passou do fim dos novos: só revisão),
   "livre" (sem prova com data: novosSemPrazo por dia). */
function cronogramaHoje(){
  const h = hoje(), c = cronCfg();
  const alvo = cronDataAlvo(), fim = cronFimNovos();
  const modo = !alvo ? "livre" : (fim < h ? "fim" : "prazo");
  const dias = modo === "prazo" ? cronDiasDeNovos(h, fim) : 0;
  const linhas = cronMaterias().map(b=>{
    const ids = cronCartoes(b.m, b.topicos);
    const vistos = ids.reduce((n,id)=> n + (E.cartoes[id] ? 1 : 0), 0);
    const alvoM = cronDataAlvo(b.m), fimM = cronFimDaMateria(b.m);
    return {m: b.m, nome: b.nome, total: ids.length, vistos, falta: ids.length - vistos,
            alvo: alvoM, fim: fimM, modo: !alvoM ? "livre" : (fimM < h ? "fim" : "prazo"),
            dias: alvoM && fimM >= h ? cronDiasDeNovos(h, fimM) : 0,
            pesada: !!alvoM && cronPesada(b.m), porFora: b.porFora};
  });
  /* retrato do começo do dia. Só cresce no mesmo dia: falta maior que a
     guardada é banco que terminou de carregar ou cartão novo publicado, não
     resposta (resposta só diminui a falta). */
  const assin = c.versao + "|" + (alvo || "") + "|" + c.diasAntes + "|" + c.antecipa + "|" + (E.escopoEstudo || "") + "|" + c.modo;
  let snap = E.cronDia;
  if(!snap || snap.dia !== h || snap.assin !== assin) snap = E.cronDia = {dia: h, assin, falta: {}};
  linhas.forEach(l=>{ if(!(l.m in snap.falta) || l.falta > snap.falta[l.m]) snap.falta[l.m] = l.falta; });
  linhas.forEach(l=>{ l.ini = snap.falta[l.m]; l.cota = 0; });
  /* cada grupo de matérias com a mesma data divide a sua soma pelos seus
     dias; a parte de cada matéria é rateada pelo que faltava nela. A matéria
     que soma por fora (metaPorFora, o Modelo de redação) é um grupo só dela:
     a parte dela vem por cima das outras, como ele escolheu em 19/12, e
     nunca some do rateio por ser pequena perto das outras. */
  const folgaHoje = c.folgas.indexOf(h) >= 0;
  let totalNormal = 0;   // total de novas de um dia de estudo (sem a folga de hoje), para a previsão
  const grupos = {};
  linhas.forEach(l=>{ const k = l.modo + "|" + (l.fim || "") + (l.porFora ? "|" + l.m : ""); (grupos[k] = grupos[k] || []).push(l); });
  Object.keys(grupos).forEach(k=>{
    const g = grupos[k], l0 = g[0];
    const somaIni = g.reduce((n,l)=> n + l.ini, 0);
    let totalDia = 0;
    if(l0.modo === "prazo") totalDia = l0.dias > 0 ? Math.ceil(somaIni / l0.dias) : 0;
    else if(l0.modo === "livre") totalDia = Math.min(somaIni, Math.max(0, c.novosSemPrazo));
    if(!l0.porFora) totalNormal += totalDia;
    if(folgaHoje) totalDia = 0;
    const cotas = apportion(g.map(l=> l.ini), totalDia);
    g.forEach((l,i)=>{ l.cota = Math.min(cotas[i], l.ini); });
  });
  /* uma matéria por vez: o mesmo total vai inteiro para a primeira da ordem
     com cartão novo, e o que ela não tem passa para a seguinte. Matéria que
     já passou do fim das novas dela fica de fora, como no outro modo. */
  let atual = null;
  if(c.modo === "uma"){
    const ordem = cronOrdem();
    const naOrdem = linhas.filter(l=> !l.porFora && ordem.indexOf(l.m) >= 0)
      .sort((a,b)=> ordem.indexOf(a.m) - ordem.indexOf(b.m));
    let sobra = naOrdem.reduce((n,l)=> n + l.cota, 0);
    naOrdem.forEach(l=>{
      l.cota = l.modo === "fim" ? 0 : Math.min(sobra, l.ini);
      sobra -= l.cota;
      l.vista = l.total > 0 && l.falta === 0;
    });
    const at = naOrdem.find(l=> l.modo !== "fim" && l.falta > 0);
    atual = at ? at.m : null;
    /* previsão: com o total de um dia de estudo, quando cada matéria começa
       e termina, na ordem; termina depois do fim das novas dela = não fecha
       (acontece quando uma matéria de prova mais distante vem antes de uma
       de prova mais perto) */
    let pos = 0;
    naOrdem.forEach(l=>{
      l.inicio = l.termino = null; l.naoFecha = false;
      if(l.modo === "fim" || l.falta === 0 || totalNormal <= 0) return;
      l.inicio = cronNesimoDiaDeEstudo(h, Math.floor(pos / totalNormal) + 1);
      pos += l.falta;
      l.termino = cronNesimoDiaDeEstudo(h, Math.ceil(pos / totalNormal));
      l.naoFecha = l.modo === "prazo" && !!l.fim && l.termino > l.fim;
    });
  }
  /* O DIA TEM UM TOTAL SÓ (pedido dele, 19/12: "se eu for em uma matéria
     especial e estudar, também conta. Assim eu posso priorizar o que eu
     quiser e depois estudar o que faltar"). A parte de cada matéria é
     sugestão; questão nova de qualquer matéria do plano desconta do total.
     O que resta do dia vai para as matérias que ainda estão abaixo da
     sugestão, na proporção do que falta em cada uma. */
  linhas.forEach(l=>{ l.feitos = Math.max(0, l.ini - l.falta); });
  const soma = k => linhas.reduce((n,l)=> n + l[k], 0);
  const cota = soma("cota"), feitos = soma("feitos");
  const resta = Math.max(0, cota - feitos);
  const abaixo = linhas.map(l=> Math.max(0, Math.min(l.cota, l.ini) - l.feitos));
  const somaAbaixo = abaixo.reduce((n,x)=> n + x, 0);
  const partes = somaAbaixo <= resta ? abaixo : apportion(abaixo, resta);
  linhas.forEach((l,i)=>{ l.resta = partes[i]; });
  return {modo, alvo, fim, dias, linhas, folgaHoje,
          total: soma("total"), vistos: soma("vistos"), falta: soma("falta"),
          cota, feitos, resta, modoEstudo: c.modo, atual, totalNormal};
}

/* MATÉRIA VISTA (pedido do Francisco, 27/12: "Deixe um aviso quando
   visualizar uma matéria toda"). Devolve as matérias do plano que acabaram
   de ficar vistas (todos os cartões do plano já vistos) desde a última
   chamada, com a próxima matéria do modo uma por vez. E.materiasVistas
   guarda as que já estavam vistas: null = primeira vez, só anota, sem
   aviso (quem já tinha matéria vista não recebe aviso velho). Matéria que
   ganha questão nova sai da lista e avisa de novo quando ficar vista. Matéria
   que saiu do plano (curso deixado) fica anotada como estava. */
function materiasVistasNovas(){
  const cr = cronogramaHoje();
  const vistas = cr.linhas.filter(l=> l.total > 0 && l.falta === 0).map(l=> l.m);
  const noPlano = new Set(cr.linhas.map(l=> l.m));
  if(!Array.isArray(E.materiasVistas)){ E.materiasVistas = vistas; return []; }
  /* matéria de curso que entra no plano pela primeira vez (a PRF ganhou as
     dela em 27/12) não avisa o que a pessoa já tinha visto quando ela era
     parte de outra matéria: entra anotada como já estava */
  E.materiasDoCursoNoPlano = Array.isArray(E.materiasDoCursoNoPlano) ? E.materiasDoCursoNoPlano : [];
  cr.linhas.forEach(l=>{
    if(!MATERIAS_CURSO[l.m] || E.materiasDoCursoNoPlano.indexOf(l.m) >= 0) return;
    E.materiasDoCursoNoPlano.push(l.m);
    if(vistas.indexOf(l.m) >= 0 && E.materiasVistas.indexOf(l.m) < 0) E.materiasVistas.push(l.m);
  });
  const antes = new Set(E.materiasVistas);
  const novas = vistas.filter(m=> !antes.has(m));
  E.materiasVistas = E.materiasVistas.filter(m=> !noPlano.has(m)).concat(vistas);
  const proxima = cr.modoEstudo === "uma" && cr.atual ? cr.linhas.find(l=> l.m === cr.atual) : null;
  return novas.map(m=> ({m, nome: (cr.linhas.find(l=> l.m === m) || {}).nome || m,
                         proxima: proxima ? proxima.nome : null, modoEstudo: cr.modoEstudo}));
}

/* Simulação dos próximos dias para a tela de ajuste: com os intervalos do
   Leitner (INTERVALOS) e o acerto real da conta, quantos cartões por dia
   (revisão + novos) o plano pede, e quanto dele cabe em `aguento` por dia.
   É estimativa, e a tela diz isso. Determinística: o acerto entra como
   fração esperada, sem sorteio. */
function acertoRecente(){
  let certas = 0, total = 0;
  for(let i = 0; i < 14; i++){
    const k = somarDias(hoje(), -i);
    total += E.diasTotal[k] || 0; certas += E.diasCertas[k] || 0;
  }
  return total >= 30 ? Math.max(0.3, Math.min(0.98, certas / total)) : 0.8;
}
function simularCronograma(opcoes){
  const o = opcoes || {};
  const cr = o.cron || cronogramaHoje();
  const aguento = typeof o.aguento === "number" ? o.aguento : cronCfg().aguento;
  const acerto = typeof o.acerto === "number" ? o.acerto : acertoRecente();
  const h = hoje(), alvo = cr.linhas.reduce((x,l)=> l.alvo && l.alvo > x ? l.alvo : x, cr.alvo || "");
  const folga = new Set(cronCfg().folgas);
  if(!alvo) return {modo: cr.modo, acerto, dias: []};
  /* revisões já agendadas: por dia, a partir de hoje (atrasada conta hoje) */
  const agenda = {};
  const plano = o.ids || cronIdsNoPlano();
  Object.keys(E.cartoes).forEach(id=>{
    const q = porId[id];
    if(!q || !plano.has(id)) return;
    const c = E.cartoes[id];
    const d = c.prox < h ? h : c.prox;
    (agenda[d] = agenda[d] || []).push(c.caixa || 1);
  });
  let faltam = cr.falta, vistosPlano = 0;
  const porFim = {};
  cr.linhas.forEach(l=>{ if(l.modo !== "prazo") return; (porFim[l.fim] = porFim[l.fim] || {fim: l.fim, faltam: 0}).faltam += l.falta; });
  const grupos = Object.keys(porFim).sort().map(k=> porFim[k]);
  faltam = grupos.reduce((n,g)=> n + g.faltam, 0);
  const faltaPrazo = faltam;
  const dias = [];
  for(let d = h, i = 0; d < alvo && i < 400; d = somarDias(d, 1), i++){
    const estuda = !folga.has(d);
    const vencem = agenda[d] || [];
    delete agenda[d];
    if(!estuda){ const prox = somarDias(d, 1); agenda[prox] = (agenda[prox] || []).concat(vencem); dias.push({dia: d, rev: 0, novos: 0, folga: true}); continue; }
    /* novos do dia: cada matéria pela própria data (o que falta dela ÷ os
       dias dela), como cronogramaHoje() */
    let novos = 0;
    grupos.forEach(g=>{
      const dr = g.fim && d <= g.fim ? cronDiasDeNovos(d, g.fim) : 0;
      g.hoje = dr > 0 ? Math.ceil(g.faltam / dr) : 0;
      novos += g.hoje;
    });
    /* não passa do que aguenta: revisão primeiro, novo no que sobrar */
    const cabe = Math.max(0, aguento - vencem.length);
    novos = Math.min(novos, cabe);
    /* o que não coube sai dos grupos na ordem da data mais próxima primeiro */
    let sobra = novos;
    grupos.forEach(g=>{ const v = Math.min(g.hoje, sobra); g.faltam -= v; sobra -= v; });
    faltam -= novos; vistosPlano += novos;
    /* cada revisão e cada novo vira caixa nova e volta na data do intervalo */
    const reagendar = (caixa, certo)=>{
      const nova = certo ? Math.min(CAIXA_MAX, caixa + 1) : 1;
      const prox = somarDias(d, Math.max(1, INTERVALOS[nova - 1]));
      (agenda[prox] = agenda[prox] || []).push(nova);
    };
    /* acerto esperado: as primeiras round(acerto × n) acertam */
    const nRev = vencem.length, certosRev = Math.round(acerto * nRev);
    vencem.forEach((cx, j)=> reagendar(cx, j < certosRev));
    const certosNov = Math.round(acerto * novos);
    for(let j = 0; j < novos; j++) reagendar(1, j < certosNov);
    dias.push({dia: d, rev: nRev, novos, total: nRev + novos});
  }
  const estudo = dias.filter(x=> !x.folga);
  const media = estudo.length ? Math.round(estudo.reduce((n,x)=> n + x.total, 0) / estudo.length) : 0;
  const pico = estudo.reduce((n,x)=> Math.max(n, x.total), 0);
  return {modo: cr.modo, acerto, aguento, dias, media, pico,
          novosVistos: faltaPrazo - faltam, ficamFora: faltam, falta: faltaPrazo};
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
/* lote do estudo de uma matéria ou tópico pela tela Matérias (reabastece
   quando acaba). Era E.meta, que saiu com o cronograma. */
/* QUESTÕES PARECIDAS NÃO VÊM COLADAS (26/12, pedido do Francisco: "Cheque
   no app se existe algum erro para aparecer questões repetidas").

   Não era erro de fila: nenhum cartão voltava antes da data (conferido no
   histórico dele, 14 a 26/12). O que parecia repetição eram cartões
   quase iguais, de um mesmo tópico, saindo um atrás do outro — "Que medida
   a Lei 15.383/2026 incluiu no art. 22 da Lei Maria da Penha..." logo depois
   de "Que medidas a Lei 13.984/2020 incluiu no art. 22...", ou as penas de
   posse e de porte de arma em sequência. ordenarRevisoes() põe juntos os
   cartões de mesma caixa e mesmo tópico, e gêmeos entram no mesmo dia e
   andam juntos pelas caixas: depois de dias sem estudar, o bloco do tópico
   cresce e eles se encostam sempre.

   Isto só reordena um pouco a lista que a sessão já ia entregar: se um
   cartão tem enunciado parecido com um dos PARECIDAS_DISTANCIA anteriores,
   o primeiro cartão não parecido entre os PARECIDAS_OLHAR seguintes passa
   para a frente dele. Ninguém entra nem sai, e a troca nunca atravessa o
   grupo (revisão x cartão novo, caixa 1 x retenção): só muda a vizinhança.
   Parecido = palavras do enunciado (3+ letras) em comum, índice de Jaccard
   a partir de PARECIDAS_JACCARD (o par da Maria da Penha dá 0,60). Mesmo id
   não conta: a repetição de cartão errado é proposital (agendarRepeticao). */
const PARECIDAS_JACCARD = 0.55, PARECIDAS_DISTANCIA = 3, PARECIDAS_OLHAR = 8;
const _palavrasEnunciado = {};
function palavrasDoEnunciado(id){
  if(!_palavrasEnunciado[id]){
    const q = porId[id];
    _palavrasEnunciado[id] = new Set(((q && q.q) || "").toLowerCase()
      .split(/[^a-zà-ÿ0-9]+/).filter(w => w.length > 2));
  }
  return _palavrasEnunciado[id];
}
function enunciadosParecidos(a, b){
  if(a === b) return false;
  const A = palavrasDoEnunciado(a), B = palavrasDoEnunciado(b);
  if(!A.size || !B.size) return false;
  let comum = 0;
  A.forEach(w => { if(B.has(w)) comum++; });
  return comum / (A.size + B.size - comum) >= PARECIDAS_JACCARD;
}
function espalharParecidas(ids, mesmoGrupo){
  const r = ids.slice();
  const colide = (id, pos) => {
    for(let d = 1; d <= PARECIDAS_DISTANCIA && pos - d >= 0; d++)
      if(enunciadosParecidos(r[pos - d], id)) return true;
    return false;
  };
  for(let i = 1; i < r.length; i++){
    if(!colide(r[i], i)) continue;
    for(let j = i + 1; j < r.length && j <= i + PARECIDAS_OLHAR; j++){
      if(mesmoGrupo && !mesmoGrupo(r[i], r[j])) continue;
      if(!colide(r[j], i)){ r.splice(i, 0, r.splice(j, 1)[0]); break; }
    }
  }
  return r;
}
/* grupo de uma revisão para espalharParecidas(): caixa 1 (reaprendizado)
   continua toda antes da retenção, como em ordenarRevisoes() */
function mesmaFaixaDeRevisao(a, b){
  return ((E.cartoes[a] || {}).caixa <= 1) === ((E.cartoes[b] || {}).caixa <= 1);
}

const LOTE_FILTRO = 50;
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
    const h = hoje();
    let rev = [], nov = [];
    limparCacheGrau();
    alvo.forEach(x=>{
      if(excluir.has(x.id)) return;
      const c = E.cartoes[x.id];
      /* mesma escada do estudo normal: estudar um tópico pela tela Matérias
         não pode ser um atalho para pular o degrau de baixo */
      if(!c){ if(grauAberto(x)) nov.push(x.id); }
      else if(c.prox <= h && !revisaoEmEspera(x)) rev.push(x.id);
    });
    rev = espalharParecidas(ordenarRevisoes(rev), mesmaFaixaDeRevisao);   // mesma ordem do estudo normal
    nov = espalharParecidas(nov.sort(cmpId));
    // revisão primeiro, cartão novo só se sobrar espaço — ver o comentário
    // no modo normal, mais abaixo, sobre a troca de intercalar() por isto
    lista = rev.concat(nov).slice(0, LOTE_FILTRO);
  } else {
    /* Sessão do CRONOGRAMA (19/12): toda a revisão vencida das matérias
       seguidas primeiro, sem teto (é o que segura a memória), e depois os
       cartões novos que restam da parte de hoje de cada matéria
       (cronogramaHoje), só do plano (sem tópico desligado nem cartão
       cortado) e só do que a trava dos tópicos já abriu (fila().novas). O que
       não abriu hoje volta para a conta da matéria nos dias seguintes.

       Revisão de outra prova seguida (bloco soRevisao, com prova em foco)
       entra também: a meta de antes já trazia, só que com teto. */
    const inscritas = new Set(BLOCOS_META.map(bl=> bl.materias[0]));
    const escopoRev = {};
    BLOCOS_META.forEach(bl=>{ escopoRev[bl.materias[0]] = "topicosRevisao" in bl ? bl.topicosRevisao : bl.topicos; });
    const revs = q.revisar.filter(id=>{
      const x = porId[id];
      return x && !excluir.has(id) && inscritas.has(x.m) && noEscopo(escopoRev[x.m], x);
    });
    const cr = cronogramaHoje();
    const plano = cronIdsNoPlano();
    const novs = [];
    cr.linhas.forEach(l=>{
      if(!l.resta) return;
      const daMateria = q.novas.filter(id=> !excluir.has(id) && plano.has(id) && porId[id].m === l.m);
      novs.push.apply(novs, daMateria.slice(0, l.resta));
    });
    /* o dia tem um total só: o que uma matéria não tem aberto hoje (trava
       dos tópicos) sai de outra do plano, na ordem do cronograma */
    /* UMA MATÉRIA POR VEZ: cartão novo só da matéria atual (a primeira da
       ordem com cartão novo no plano), no dia inteiro, inclusive no
       "continuar estudando". Quando a trava dos tópicos segura a atual, as
       novas do dia param ali, e a próxima matéria NÃO completa o total
       (Francisco, 27/12: "Está aparecendo questões novas de redação antes de
       concluir guarda municipal"). A próxima só começa quando a atual fica
       vista; aí cronogramaHoje() já aponta a próxima como atual. */
    const uma = cr.modoEstudo === "uma";
    const daAtual = id => !uma || (!!cr.atual && porId[id].m === cr.atual);
    if(uma){
      novs.length = 0;
      if(cr.atual && cr.resta > 0)
        novs.push.apply(novs, q.novas.filter(id=> !excluir.has(id) && plano.has(id) && porId[id].m === cr.atual).slice(0, cr.resta));
    }
    if(!uma && novs.length < cr.resta){
      const ja = new Set(novs), noPlano = new Set(cr.linhas.map(l=> l.m));
      q.novas.forEach(id=>{
        if(novs.length < cr.resta && !ja.has(id) && !excluir.has(id) && plano.has(id) && noPlano.has(porId[id].m)) novs.push(id);
      });
    }
    lista = espalharParecidas(revs, mesmaFaixaDeRevisao).concat(espalharParecidas(novs));
    /* parte de hoje feita e revisão em dia: "continuar estudando" de verdade,
       com tudo que a pessoa segue ainda vencido ou liberado no plano, sem
       parte de dia nenhuma. Adiantar cartão novo do plano encurta os dias
       seguintes (a conta se refaz). Termina de vez só quando vier vazio. */
    /* Revisão vencida que já está NESTA sessão (cartão errado agora, que volta
       como repetição em S.pendentes) segura o "continuar estudando": antes,
       o lote acabava, as erradas ficavam fora por já estarem na sessão, e
       entrava questão não vista com o topo dizendo "Revisões 4" e sem novas
       (21/12). Vazio aqui faz seguirSessao() servir a repetição primeiro;
       o "continuar" só abre com a revisão de hoje feita de verdade. */
    if(lista.length===0 && q.revisar.some(id=> excluir.has(id))) return [];
    if(lista.length===0){
      /* com prova em foco entre várias seguidas, cartão novo continua sendo só
         dela; a revisão segue vindo de tudo */
      const foco = INSCRITOS.length > 1 ? INSCRITOS.find(c=> c.id === E.escopoEstudo) : null;
      const blocosNovo = foco ? blocosDaMeta([foco]) : null;
      const novoPermitido = id => plano.has(id) && (!blocosNovo || blocosNovo.some(b=>
        b.materias.indexOf(porId[id].m) >= 0 && noEscopo(b.topicos, porId[id])));
      lista = espalharParecidas(q.revisar.filter(id=>!excluir.has(id)), mesmaFaixaDeRevisao)
        .concat(espalharParecidas(q.novas.filter(id=> !excluir.has(id) && novoPermitido(id) && daAtual(id))));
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
