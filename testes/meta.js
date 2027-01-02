/* Meta do dia — CLAUDE.md, seção "Meta e progresso do dia". */
module.exports = function (APP, t) {

  const bloco = (m) => APP.BLOCOS_META.find(b => b.materias.includes(m));

  t.grupo('meta — matéria repetida');

  t.teste('matéria em dois concursos não soma: vale o MAIOR peso', async () => {
    /* Português cai nos quatro concursos; somar o PESO daria um número maior
       que qualquer um dos dois sozinho. `peso` é a cota do edital ANTES do
       rateio — é ele quem carrega essa regra (ver comentário em
       blocosDaMeta()); `questoes`, depois do rateio, não prova mais isto
       sozinho porque dois pesos diferentes podem cair na mesma cota final
       por arredondamento. */
    await APP.montar({ concursos: ['vr-enf-2026'] });
    const soA = bloco('portugues').peso;

    await APP.montar({ concursos: ['caaq-cdm'] });
    const soB = bloco('portugues').peso;

    await APP.montar({ concursos: ['vr-enf-2026', 'caaq-cdm'] });
    const juntos = bloco('portugues').peso;

    t.igual(juntos, Math.max(soA, soB), `${soA} e ${soB} deviam virar ${Math.max(soA, soB)}, veio ${juntos}`);
    t.ok(juntos < soA + soB || soA === 0 || soB === 0, 'não pode somar os dois pesos');
  });

  t.teste('cada matéria aparece uma única vez em BLOCOS_META', async () => {
    await APP.montar({ concursos: ['vr-enf-2026', 'caaq-cdm', 'transpetro-mec'] });
    const vistas = [];
    for (const b of APP.BLOCOS_META) vistas.push(...b.materias);
    t.igual(vistas.length, new Set(vistas).size, 'matéria repetida em dois blocos da meta');
  });

  t.teste('matéria que chegou sem nenhum cartão não ganha cota na meta', async () => {
    /* Concurso recém-cadastrado, com o banco de uma matéria ainda por
       escrever: com cota, a meta do dia nunca fecharia. A que ainda não
       chegou mantém a cota, porque antes de carregar não dá para saber. */
    const c = APP.CONCURSOS.find(x => x.blocos.length > 1);
    await APP.montar({ concursos: [c.id] });
    const m = APP.BLOCOS_META.map(b => b.materias[0]).find(x => APP.BANCO.some(q => q.m === x));
    t.ok(m, 'preciso de uma matéria com cartão e com cota');
    APP.CARTOES_CARREGADOS[m] = 0;
    const meta = APP.blocosDaMeta(APP.INSCRITOS);
    t.ok(!meta.some(b => b.materias[0] === m), `${m} vazia ficou com cota`);
    t.igual(meta.reduce((n, b) => n + b.questoes, 0), APP.META_DIARIA, 'a sobra tem que ir para as outras');
    delete APP.CARTOES_CARREGADOS[m];
    t.ok(APP.blocosDaMeta(APP.INSCRITOS).some(b => b.materias[0] === m), 'matéria que ainda não chegou perdeu a cota');
  });

  t.grupo('meta — escopo de tópicos');

  t.teste('escopo de tópicos é UNIÃO, não o do bloco vencedor', async () => {
    /* "se um concurso restringe e outro não, quem segue os dois estuda a
       matéria inteira" — união é o que garante não estudar de menos. */
    await APP.montar({ concursos: ['transpetro-mec'] });
    const restrito = bloco('portugues').topicos;
    t.ok(Array.isArray(restrito) && restrito.length > 0, 'transpetro-mec devia restringir Português');

    await APP.montar({ concursos: ['vr-enf-2026'] });
    const solto = bloco('portugues').topicos;

    await APP.montar({ concursos: ['transpetro-mec', 'vr-enf-2026'] });
    const uniao = bloco('portugues').topicos;

    if (solto === null) {
      t.igual(uniao, null, 'um bloco sem escopo abre a matéria inteira — a união tem que ser tudo');
    } else {
      for (const tt of restrito) t.ok(uniao.includes(tt), `união perdeu "${tt}"`);
      for (const tt of solto) t.ok(uniao.includes(tt), `união perdeu "${tt}"`);
    }
  });

  t.teste('todo tópico declarado no escopo existe no banco', async () => {
    /* "tópico com grafia errada some silenciosamente da sessão, que é pior
       que um erro" */
    await APP.montar({ concursos: APP.CONCURSOS.map(c => c.id) });
    /* a meta parte o bloco por matéria mas guarda o recorte do bloco inteiro, e a
       matéria do curso divide os tópicos do arquivo com o curso de prova antes */
    const doBloco = (b, q) => {
      const ms = new Set(b.materias);
      APP.CONCURSOS.forEach(c => c.blocos.forEach(bl => {
        if (bl.id === b.id.split('@')[0] && bl.materias.includes(b.materias[0])) bl.materias.forEach(m => ms.add(m));
      }));
      return [...ms].some(m => q.m === m || (APP.ehMateriaDoCurso(m) && APP.arquivosDe(m).includes(q.arq)));
    };
    for (const b of APP.BLOCOS_META) {
      if (!b.topicos) continue;
      for (const tt of b.topicos) {
        const [tt0, ss] = tt.split('|');
        const existe = tt[0] === '#'
          ? APP.BANCO.some(q => doBloco(b, q) && q.id === tt.slice(1))
          : APP.BANCO.some(q => doBloco(b, q) && q.t === tt0
                                         && (ss === undefined || q.s === ss));
        t.ok(existe, `escopo de "${b.nome}" cita tópico/subtópico inexistente: "${tt}"`);
      }
    }
  });

  t.teste('escopo por subtópico: "Tópico|Subtópico" abre só aquele subtópico', () => {
    /* o tópico do banco mistura o que o edital pede com o que ele nem cita —
       Álgebra tem equação do 2º grau e logaritmo; o 9º ano pede só a 1ª */
    const esc = ['Pontuação', 'Álgebra|Equações do 2º grau'];
    t.ok(APP.noEscopo(esc, { t: 'Pontuação' }), 'tópico inteiro tinha que entrar');
    t.ok(APP.noEscopo(esc, { t: 'Pontuação', s: 'Vírgula' }), 'subtópico de tópico inteiro tinha que entrar');
    t.ok(APP.noEscopo(esc, { t: 'Álgebra', s: 'Equações do 2º grau' }), 'subtópico listado tinha que entrar');
    t.ok(!APP.noEscopo(esc, { t: 'Álgebra', s: 'Equações logarítmicas' }), 'subtópico irmão não listado entrou');
    t.ok(!APP.noEscopo(esc, { t: 'Álgebra' }), 'cartão sem subtópico entrou por um escopo só de subtópico');
    t.ok(APP.noEscopo(null, { t: 'Qualquer' }), 'sem escopo, a matéria inteira entra');
  });

  t.teste('escopo por cartão: "#id" abre só aquele cartão', () => {
    /* a prova cobra o edital inteiro, mas cabe em menos cartões do que o
       banco tem: o recorte guarda o essencial de cada item */
    const esc = ['Pontuação', '#abc1234567'];
    t.ok(APP.noEscopo(esc, { id: 'abc1234567', t: 'Crase' }), 'cartão listado tinha que entrar');
    t.ok(!APP.noEscopo(esc, { id: 'abc1234568', t: 'Crase' }), 'cartão vizinho do mesmo tópico entrou');
    t.ok(!APP.noEscopo(esc, { id: 'abc1234568', t: 'Crase', s: 'Antes de horas' }), 'cartão com subtópico entrou sem estar listado');
    t.ok(APP.noEscopo(esc, { id: 'fff0000000', t: 'Pontuação' }), 'tópico inteiro continua valendo ao lado de cartões');
  });

  t.teste('a sessão respeita o escopo por subtópico (revisão vencida fora dele não entra)', async () => {
    /* trecho já aberto na escada: é o único jeito de o cartão fora do escopo
       chegar até o filtro da sessão */
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    const mat = bloco('matematica');
    t.ok(mat && mat.topicos && mat.topicos.some(x => x.includes('|')),
      'cfaq-moc-mom devia recortar Matemática por subtópico');
    const fora = APP.BANCO.find(q => q.t === 'Álgebra' && q.s === 'Equações logarítmicas');
    const dentro = APP.BANCO.find(q => q.t === 'Álgebra' && q.s === 'Equações do 2º grau');
    t.ok(fora && dentro, 'preciso de um cartão de logaritmo e um de equação do 2º grau');
    const hoje = APP.hoje();
    APP.E.cartoes[fora.id] = { caixa: 1, acertos: 0, erros: 1, prox: hoje };
    APP.E.cartoes[dentro.id] = { caixa: 1, acertos: 0, erros: 1, prox: hoje };
    APP.E.escada[APP.chaveEscada(fora)] = APP.grauDe(fora);
    APP.E.escada[APP.chaveEscada(dentro)] = APP.grauDe(dentro);
    const lote = APP.montarLoteSessao('normal', null, new Set());
    t.ok(lote.includes(dentro.id), 'a revisão dentro do escopo tinha que entrar');
    t.ok(!lote.includes(fora.id), 'revisão de logaritmo entrou numa sessão do CFAQ (fora do escopo)');
  });

  t.teste('topicosSimulado recorta o simulado sem recortar o estudo', async () => {
    await APP.montar({ concursos: ['caaq-cdm'] });
    const mat = APP.BLOCOS.find(b => b.materias.includes('matematica'));
    const salvo = { topicos: mat.topicos, sim: mat.topicosSimulado };
    try {
      mat.topicos = undefined;
      mat.topicosSimulado = ['Trigonometria'];
      APP.aplicarFoco(null);
      for (const id of APP.sorteia(mat)) t.igual(APP.porId[id].t, 'Trigonometria', 'simulado fora do recorte');
      t.ok(APP.fila().novas.some(id => APP.porId[id].t === 'Aritmética'), 'o estudo não pode perder a base');
    } finally { mat.topicos = salvo.topicos; mat.topicosSimulado = salvo.sim; }
  });

  t.teste('o simulado sorteia só dentro do escopo do bloco', async () => {
    /* o simulado imita a prova: um simulado de 9º ano não pode trazer
       logaritmo nem tabela-verdade só porque estão na mesma matéria */
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    const mat = APP.BLOCOS.find(b => b.materias.includes('matematica'));
    t.ok(mat && mat.topicos, 'o bloco de Matemática do CFAQ devia ter escopo');
    const fora = APP.BANCO.filter(q => q.m === 'matematica' && !APP.noEscopo(mat.topicos, q)).length;
    t.ok(fora > 0, 'o teste precisa de cartão fora do escopo no banco carregado');
    t.igual(APP.disponivel(mat), APP.BANCO.filter(q => q.m === 'matematica').length - fora,
      'disponivel() contou cartão fora do escopo');
    for (let i = 0; i < 30; i++) {
      for (const id of APP.sorteia(mat)) {
        const q = APP.porId[id];
        t.ok(APP.noEscopo(mat.topicos, q), `simulado sorteou fora do escopo: ${q.t}|${q.s}`);
      }
    }
  });

  t.grupo('meta — matéria avulsa');

  t.teste('matéria avulsa vira bloco com peso próprio', async () => {
    const [avulsa] = APP.avulsasDeTeste();
    if (!avulsa) return;
    await APP.montar({ concursos: [], avulsas: [avulsa] });
    const b = bloco(avulsa);
    t.ok(b, 'avulsa devia ter virado bloco da meta');
    t.igual(b.peso, APP.META_MATERIA_AVULSA);
  });

  t.teste('avulsa não depende de concurso nenhum', async () => {
    const [avulsa] = APP.avulsasDeTeste();
    if (!avulsa) return;
    await APP.montar({ concursos: [], avulsas: [avulsa] });
    t.igual(APP.CONCURSO, null, 'sem concurso seguido, CONCURSO é null');
    t.igual(APP.BLOCOS, [], 'sem concurso, BLOCOS (da prova) fica vazio');
    t.ok(APP.BLOCOS_META.length > 0, 'mas BLOCOS_META tem o bloco sintético da avulsa');
  });

  t.teste('avulsa que também é matéria de concurso vale o maior peso', async () => {
    await APP.montar({ concursos: ['vr-enf-2026'], avulsas: [] });
    const doConcurso = bloco('portugues').peso;
    await APP.montar({ concursos: ['vr-enf-2026'], avulsas: ['portugues'] });
    const comAvulsa = bloco('portugues').peso;
    const menorBloco = Math.min(...APP.CONCURSOS.find(c => c.id === 'vr-enf-2026').blocos.map(b => b.questoes));
    t.igual(comAvulsa, Math.max(doConcurso, menorBloco), 'devia ser o maior, nunca a soma');
  });

  t.teste('com prova seguida, a avulsa pesa o menor bloco — nunca mais que matéria da prova', async () => {
    /* peso fixo de 20 num edital de blocos de 10 fazia cada avulsa valer o
       dobro de Português e tirava espaço da matéria principal */
    const duas = APP.avulsasDeTeste().slice(0, 2);
    if (duas.length < 2) return;
    await APP.montar({ concursos: ['vr-enf-2026'], avulsas: duas });
    const daProva = APP.BLOCOS_META.filter(b => !b.id.startsWith('avulsa@'));
    const avulsas = APP.BLOCOS_META.filter(b => b.id.startsWith('avulsa@'));
    t.igual(avulsas.length, 2, 'as duas avulsas deviam virar bloco');
    const menor = Math.min(...daProva.map(b => b.peso));
    for (const a of avulsas) {
      t.igual(a.peso, menor, `${a.nome} pesa ${a.peso}, devia pesar o menor bloco da prova (${menor})`);
      for (const b of daProva) t.ok(a.questoes <= b.questoes,
        `${a.nome} (${a.questoes}/dia) passou na frente de ${b.nome} (${b.questoes}/dia), que cai na prova`);
    }
  });

  t.grupo('meta — bloco discursivo (prova de redação)');

  t.teste('bloco discursivo pesa o menor bloco objetivo e fica fora de BLOCOS (simulado)', async () => {
    /* A prova de redação não tem questão: inventar uma quantidade para ela
       seria pôr no concurso um número que o edital não dá. Entra na meta com
       o peso do menor bloco objetivo do mesmo concurso (a regra da avulsa) e
       fica fora de BLOCOS, que é a prova objetiva: simulado, aprovação,
       alerta de bloco fraco. */
    const c = APP.CONCURSOS.find(x => x.blocos.some(b => b.discursiva));
    if (!c) return;
    const disc = c.blocos.find(b => b.discursiva);
    const menor = Math.min(...c.blocos.filter(b => b.questoes > 0).map(b => b.questoes));
    await APP.montar({ concursos: [c.id] });
    for (const m of disc.materias) {
      const b = bloco(m);
      t.ok(b, `${m} (bloco discursivo) devia entrar na meta`);
      if (b) t.igual(b.peso, menor, `${m} pesa ${b.peso}, devia pesar o menor bloco objetivo (${menor})`);
    }
    t.ok(!APP.BLOCOS.some(b => b.discursiva), 'bloco discursivo não pode entrar em BLOCOS (iria para o simulado)');
    t.igual(APP.BLOCOS.length, c.blocos.length - c.blocos.filter(b => b.discursiva).length,
      'BLOCOS devia ter todos os blocos objetivos');
  });

  t.grupo('meta — rateio proporcional (apportion)');

  t.teste('sempre soma exatamente o total pedido', () => {
    /* Casos que tendem a sobrar/faltar unidade por arredondamento puro —
       é exatamente o que o método do maior resto existe pra evitar. */
    const casos = [[1, 1, 1], [10, 20, 5], [3, 3, 3, 3, 3, 3, 3], [1], [7, 1], [100, 1, 1, 1]];
    for (const pesos of casos) {
      const r = APP.apportion(pesos, APP.META_DIARIA);
      const soma = r.reduce((a, b) => a + b, 0);
      t.igual(soma, APP.META_DIARIA, `pesos ${pesos.join(',')} deviam somar ${APP.META_DIARIA}, veio ${soma}`);
    }
  });

  t.teste('peso maior nunca recebe cota menor que peso menor', () => {
    const r = APP.apportion([30, 10, 5], 50);
    t.ok(r[0] >= r[1] && r[1] >= r[2], `rateio não respeitou a ordem dos pesos: ${r.join(',')}`);
  });

  t.teste('peso zero fica com cota zero, e não disputa a sobra do arredondamento', () => {
    const r = APP.apportion([10, 0, 10], 50);
    t.igual(r[1], 0);
    t.igual(r[0] + r[2], 50);
  });

  t.teste('pesos iguais somando exatamente o total: cada um recebe sua fatia exata', () => {
    t.igual(APP.apportion([1, 1, 1, 1, 1], 50), [10, 10, 10, 10, 10]);
  });

  t.teste('determinístico — mesma entrada, mesma saída sempre', () => {
    const a = APP.apportion([7, 7, 7, 7], 50), b = APP.apportion([7, 7, 7, 7], 50);
    t.igual(a, b);
  });

  t.teste('lista de pesos vazia devolve total zero, sem quebrar', () => {
    t.igual(APP.apportion([], 50), []);
  });

  t.grupo('meta — cota é a fatia rateada de META_DIARIA');

  t.teste('a meta do dia é sempre META_DIARIA, com um concurso ou com vários', async () => {
    /* Antes a meta crescia a cada concurso novo seguido (soma das cotas do
       edital); agora é sempre a mesma constante — só a DIVISÃO entre
       matérias muda. */
    await APP.montar({ concursos: ['transpetro-mec'] });
    APP.aplicarFoco(null);
    t.igual(APP.E.meta, APP.META_DIARIA);

    await APP.montar({ concursos: ['vr-enf-2026', 'caaq-cdm', 'transpetro-mec'] });
    APP.aplicarFoco(null);
    t.igual(APP.E.meta, APP.META_DIARIA, 'seguir mais concursos não pode inflar a meta');
  });

  t.teste('a soma das cotas de BLOCOS_META bate com META_DIARIA', async () => {
    await APP.montar({ concursos: ['vr-enf-2026', 'caaq-cdm'] });
    const soma = APP.BLOCOS_META.reduce((s, b) => s + b.questoes, 0);
    t.igual(soma, APP.META_DIARIA);
  });

  t.teste('escopo restrito a um concurso também soma META_DIARIA', async () => {
    /* "só este concurso" muda a DIVISÃO, não o total — ver pintarFocoConcurso() */
    await APP.montar({ concursos: ['vr-enf-2026', 'caaq-cdm'] });
    const soma = APP.blocosDaMeta([APP.CONCURSOS.find(c => c.id === 'vr-enf-2026')])
      .reduce((s, b) => s + b.questoes, 0);
    t.igual(soma, APP.META_DIARIA);
  });


  t.grupo('meta — evento de matéria não carregada não pode inflar o total do dia');

  t.teste('aplicarEventoRemoto: dia fica com diasMateria (mesmo vazio) mesmo sem achar a matéria', async () => {
    /* Sem isso, progressoDoDia() não consegue distinguir "hoje, sem nada
       de matéria carregada" de "dia legado, anterior a diasMateria
       existir" — e cai no fallback errado. Ver o comentário da própria
       aplicarEventoRemoto(). */
    await APP.montar({ concursos: ['transpetro-mec'] });
    const h = APP.hoje();
    t.igual(APP.E.diasMateria[h], undefined, 'pré-condição: dia começa sem diasMateria');

    APP.aplicarEventoRemoto({
      id: 'ev-1', questao_id: 'id-de-questao-que-nao-existe-no-banco-carregado',
      ts: new Date().toISOString(), resultado: 'sabia', caixa_depois: 2, prox: h,
    }, new Set());

    t.ok(APP.E.diasMateria[h], 'diasMateria[hoje] tinha que existir depois do evento, mesmo vazio');
  });


  t.grupo('meta — prova em foco, o resto só em revisão');

  const vencer = (ids) => {
    const h = APP.hoje();
    ids.forEach(id => { APP.E.cartoes[id] = { caixa: 3, acertos: 2, erros: 0, prox: h }; });
  };
  const daMateria = (m, n) => APP.BANCO.filter(q => q.m === m).slice(0, n).map(q => q.id);
  const novosDa = (lote, m) => lote.filter(id => APP.porId[id].m === m && !APP.E.cartoes[id]);
  /* sem a fila, todo tópico abre: é o que faz o cartão novo chegar até o filtro
     do foco, em vez de parar antes na trava de pré-requisito */
  const semFila = async (fn) => {
    const salvo = { REQ: APP.REQUISITOS, SUB: APP.REQUISITOS_SUB };
    APP.REQUISITOS = {}; APP.REQUISITOS_SUB = {};
    try { await fn(); } finally { APP.REQUISITOS = salvo.REQ; APP.REQUISITOS_SUB = salvo.SUB; }
  };

  t.teste('revisão de outra prova seguida entra na sessão; cartão novo dela não', async () => {
    await APP.montar({ concursos: ['vr-enf-2026', 'caaq-cdm'] });
    APP.abrirEscada();
    const [id] = daMateria('enfermagem', 1);
    vencer([id]);
    APP.aplicarFoco('caaq-cdm');
    t.ok(bloco('enfermagem') && bloco('enfermagem').soRevisao, 'Enfermagem devia virar bloco só de revisão');
    const lote = APP.montarLoteSessao('normal', null, new Set());
    t.ok(lote.includes(id), 'a revisão de Enfermagem tinha que entrar');
    t.igual(novosDa(lote, 'enfermagem').length, 0, 'cartão novo de matéria fora do foco não pode entrar');
    t.ok(novosDa(lote, 'matematica').length > 0, 'a prova em foco continua recebendo cartão novo');
    t.ok(!APP.cronogramaHoje().linhas.some(l => l.m === 'enfermagem'), 'matéria só de revisão não ganha parte de cartão novo no cronograma');
  });

  t.teste('a cota só de revisão para no que há para fazer, e a soma segue em META_DIARIA', async () => {
    await APP.montar({ concursos: ['vr-enf-2026', 'caaq-cdm'] });
    APP.abrirEscada();
    vencer(daMateria('enfermagem', 3));
    APP.aplicarFoco('caaq-cdm');
    t.igual(bloco('enfermagem').questoes, 3, 'cota maior que o vencido deixaria a meta impossível de fechar');
    const soma = APP.BLOCOS_META.reduce((n, b) => n + b.questoes, 0);
    t.igual(soma, APP.META_DIARIA, 'a sobra tem que voltar para os blocos da prova');
  });

  t.teste('revisão já feita hoje conta no limite: a cota não encolhe no meio do dia', async () => {
    await APP.montar({ concursos: ['vr-enf-2026', 'caaq-cdm'] });
    APP.abrirEscada();
    vencer(daMateria('enfermagem', 1));
    APP.E.diasMateria[APP.hoje()] = { enfermagem: 2 };
    APP.aplicarFoco('caaq-cdm');
    t.igual(bloco('enfermagem').questoes, 3, '2 feitas hoje + 1 vencida');
  });

  t.teste('matéria fora do foco sem nada vencido não ganha bloco nem cota', async () => {
    await APP.montar({ concursos: ['vr-enf-2026', 'caaq-cdm'] });
    APP.aplicarFoco('caaq-cdm');
    t.ok(!bloco('enfermagem'), 'bloco vazio deixaria a meta impossível de fechar');
    const soma = APP.BLOCOS_META.reduce((n, b) => n + b.questoes, 0);
    t.igual(soma, APP.META_DIARIA);
  });

  t.teste('atraso grande fora do foco vem inteiro, e o cartão novo da prova continua', async () => {
    await APP.montar({ concursos: ['vr-enf-2026', 'caaq-cdm'] });
    APP.abrirEscada();
    vencer(daMateria('enfermagem', 200));
    APP.aplicarFoco('caaq-cdm');
    const bl = bloco('enfermagem');
    t.igual(bl.peso, Math.min(bloco('portugues').peso, bloco('matematica').peso), 'peso do menor bloco da prova em foco');
    /* cronograma (19/12): revisão vencida vem toda, sem teto, e o cartão
       novo da prova em foco vem depois dela, pela parte do dia */
    const lote = APP.montarLoteSessao('normal', null, new Set());
    const deEnf = lote.filter(id => APP.porId[id].m === 'enfermagem').length;
    t.igual(deEnf, 200, 'toda revisão vencida entra');
    t.ok(novosDa(lote, 'matematica').length > 0, 'o atraso expulsou o cartão novo da prova em foco');
  });

  t.teste('recorte da prova em foco vale para o cartão novo, não para a revisão de outra seguida', async () => {
    /* CFAQ não cobra logaritmo; CDM cobra. Quem segue os dois não pode perder
       o que já aprendeu de logaritmo por estar focado no CFAQ. */
    await APP.montar({ concursos: ['cfaq-moc-mom', 'caaq-cdm'] });
    await semFila(async () => {
      APP.abrirEscada();
      const log = APP.BANCO.find(q => q.t === 'Álgebra' && q.s === 'Equações logarítmicas');
      t.ok(log, 'preciso de um cartão de logaritmo');
      vencer([log.id]);
      APP.aplicarFoco('cfaq-moc-mom');
      const mat = bloco('matematica');
      t.ok(!mat.soRevisao, 'Matemática está na prova em foco');
      const lote = APP.montarLoteSessao('normal', null, new Set());
      t.ok(lote.includes(log.id), 'a revisão de logaritmo tinha que entrar');
      const novos = novosDa(lote, 'matematica');
      t.ok(novos.length > 0, 'a prova em foco devia oferecer cartão novo de Matemática');
      novos.forEach(id => t.ok(APP.noEscopo(mat.topicos, APP.porId[id]),
        `cartão novo fora do recorte da prova em foco: ${APP.porId[id].t} / ${APP.porId[id].s}`));
    });
  });

  t.teste('depois da parte do dia, a revisão continua e o cartão novo segue só da prova em foco', async () => {
    await APP.montar({ concursos: ['vr-enf-2026', 'caaq-cdm'] });
    APP.abrirEscada();
    const ids = daMateria('enfermagem', 2);
    vencer(ids);
    APP.aplicarFoco('caaq-cdm');
    /* hoje sem parte de cartão novo (dia sem estudo): o lote do dia é só a
       revisão; ela acabando, vem o "continuar" */
    APP.E.cronograma = { folgas: [APP.hoje()], versao: 1 };
    const lote1 = APP.montarLoteSessao('normal', null, new Set());
    t.igual(novosDa(lote1, 'matematica').length, 0, 'dia sem parte de novos: o lote é só revisão');
    /* revisão respondida (acertou): sai do dia */
    ids.forEach(id => { APP.E.cartoes[id].prox = APP.somarDias(APP.hoje(), 3); });
    const lote = APP.montarLoteSessao('normal', null, new Set(ids));
    APP.E.cronograma = null;
    ids.forEach(id => t.ok(lote1.includes(id), 'revisão vencida sumiu'));
    t.igual(novosDa(lote, 'enfermagem').length, 0, 'cartão novo fora do foco entrou depois da meta');
    t.ok(novosDa(lote, 'matematica').length > 0, 'a prova em foco devia continuar oferecendo cartão novo');
  });

  t.teste('revisão vencida na sessão (repetição de errada) segura o continuar estudando', async () => {
    /* 21/12: errou as últimas novas da parte do dia, elas esperavam a
       repetição, o lote acabou e veio questão não vista com o topo dizendo
       "Revisões 4" e sem novas */
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    await semFila(async () => {
      APP.abrirEscada();
      const ids = daMateria('matematica', 2);
      vencer(ids);
      APP.E.cronograma = { folgas: [APP.hoje()], versao: 1 };
      const lote = APP.montarLoteSessao('normal', null, new Set(ids));
      t.igual(lote.length, 0, 'com revisão vencida na sessão, o lote fica vazio para a repetição vir antes');
      ids.forEach(id => { APP.E.cartoes[id].prox = APP.somarDias(APP.hoje(), 1); });
      const depois = APP.montarLoteSessao('normal', null, new Set(ids));
      APP.E.cronograma = null;
      t.ok(depois.some(id => !APP.E.cartoes[id]), 'revisão feita: o continuar estudando volta a trazer não vista');
    });
  });

  t.teste('revisão já na sessão não abre vaga para cartão novo fora do foco', async () => {
    /* ao reabastecer, o que já está na lista vem em `excluir`: a cota do bloco
       continua aberta, e nada pode ocupar o lugar da revisão pendente */
    await APP.montar({ concursos: ['vr-enf-2026', 'caaq-cdm'] });
    APP.abrirEscada();
    const [id] = daMateria('enfermagem', 1);
    vencer([id]);
    APP.aplicarFoco('caaq-cdm');
    const lote = APP.montarLoteSessao('normal', null, new Set([id]));
    t.igual(novosDa(lote, 'enfermagem').length, 0, 'cartão novo entrou no lugar da revisão excluída');
  });

  t.teste('com um concurso só, depois da parte do dia o cartão novo do plano continua liberado', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    await semFila(async () => {
      APP.abrirEscada();
      APP.aplicarFoco('cfaq-moc-mom');
      APP.E.cronograma = { folgas: [APP.hoje()], versao: 1 };
      const lote = APP.montarLoteSessao('normal', null, new Set());
      APP.E.cronograma = null;
      /* cronograma (19/12): o "continuar" traz cartão novo do plano, que é o
         recorte do edital. Antes vinha também o que a prova não cobra, e esse
         cartão nunca mais voltava na revisão (corte da v338). */
      t.ok(lote.some(id => !APP.E.cartoes[id]), 'depois da parte do dia o cartão novo continua liberado');
      t.ok(!lote.some(id => APP.porId[id].s === 'Equações logarítmicas'),
        'cartão novo fora do recorte da prova não entra no continuar');
    });
  });

  t.teste('sem foco nada é só de revisão, e com um concurso só o foco não muda nada', async () => {
    await APP.montar({ concursos: ['vr-enf-2026', 'caaq-cdm'] });
    APP.abrirEscada();
    vencer(daMateria('enfermagem', 1));
    APP.aplicarFoco(null);
    t.ok(APP.BLOCOS_META.every(b => !b.soRevisao), 'sem foco todas as matérias recebem cartão novo');

    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    APP.abrirEscada();
    const fora = APP.BANCO.find(q => q.t === 'Álgebra' && q.s === 'Equações logarítmicas');
    vencer([fora.id]);
    APP.aplicarFoco('cfaq-moc-mom');
    const lote = APP.montarLoteSessao('normal', null, new Set());
    t.ok(!lote.includes(fora.id), 'sem outra prova seguida, o que está fora do recorte continua fora');
  });
  t.grupo('meta — matéria que espera a base de outra');

  /* a trava é dado, não nome de matéria: aqui Português espera a Aritmética */
  const comTrava = async (fn) => {
    const salvo = APP.REQ_MATERIA.portugues;
    APP.REQ_MATERIA.portugues = Object.assign({}, salvo, { trava_externa: { m: 'matematica', t: 'Aritmética', criterio: 'teste' } });
    try { await fn(); } finally { APP.REQ_MATERIA.portugues = salvo; APP.limparCacheGrau(); }
  };
  /* todo subtópico precisa estar dominado: a fila de subtópicos também trava */
  const dominar = (m, t) => {
    APP.BANCO.filter(q => q.m === m && q.t === t).forEach(q => {
      APP.E.cartoes[q.id] = { caixa: 3, acertos: 2, erros: 0, prox: '2099-01-01' };
    });
  };

  t.teste('enquanto a base não vem, a matéria não abre nem recebe cota', async () => {
    await APP.montar({ concursos: ['caaq-cdm'] });
    await comTrava(async () => {
      APP.limparCacheGrau();
      APP.aplicarFoco(null);
      t.ok(!bloco('portugues'), 'matéria travada com cota deixaria a meta impossível de fechar');
      t.igual(APP.BLOCOS_META.reduce((n, b) => n + b.questoes, 0), APP.META_DIARIA);
      t.ok(!APP.fila().novas.some(id => APP.porId[id].m === 'portugues'), 'cartão novo de matéria travada entrou na fila');
    });
  });

  t.teste('dominar a base abre a matéria', async () => {
    await APP.montar({ concursos: ['caaq-cdm'] });
    await comTrava(async () => {
      dominar('matematica', 'Aritmética');
      APP.limparCacheGrau();
      APP.aplicarFoco(null);
      t.ok(bloco('portugues'), 'com a base dominada, a matéria devia ganhar cota');
      t.ok(APP.fila().novas.some(id => APP.porId[id].m === 'portugues'), 'com a base dominada, devia haver cartão novo');
    });
  });

  t.teste('matéria já em andamento não volta a travar', async () => {
    await APP.montar({ concursos: ['caaq-cdm'] });
    await comTrava(async () => {
      const q = APP.BANCO.find(x => x.m === 'portugues');
      APP.E.cartoes[q.id] = { caixa: 1, acertos: 0, erros: 1, prox: APP.hoje() };
      APP.limparCacheGrau();
      APP.aplicarFoco(null);
      t.ok(bloco('portugues'), 'errar a base depois não pode esconder a matéria em andamento');
    });
  });

  t.teste('sem a matéria exigida no banco, a trava não se aplica', async () => {
    await APP.montar({ concursos: ['caaq-cdm'], materias: ['portugues'] });
    await comTrava(async () => {
      APP.limparCacheGrau();
      t.igual(APP.travaExternaPendente('portugues'), null, 'sem a base carregada não há como medir, e a matéria ficaria presa para sempre');
    });
  });

  t.teste('base fora do recorte das provas seguidas não trava a matéria', async () => {
    /* a PRF cobra a Física de Newton e recorta a Matemática sem Integrais:
       a trava da Física (que espera Integrais, pelo ASON) nunca cairia */
    await APP.montar({ concursos: ['prf'] });
    APP.limparCacheGrau();
    t.ok(APP.recorteDaFila('matematica') !== null, 'o teste precisa da Matemática recortada');
    t.igual(APP.travaExternaPendente('fisica'), null, 'Integrais fora do recorte prenderia a Física para sempre');
    await APP.montar({ concursos: ['prf', 'ason'] });
    APP.limparCacheGrau();
    t.ok(APP.travaExternaPendente('fisica'), 'com o ASON, Integrais volta ao estudo e a trava vale');
  });
};
