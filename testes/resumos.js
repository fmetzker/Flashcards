/* Resumo de estudo antes do primeiro cartão novo — CLAUDE.md, seção
   "Resumos de estudo". Os resumos do teste são fabricados aqui e apagados no
   fim: o teste cobra a conduta do motor, não o conteúdo de nenhuma matéria. */
module.exports = function (APP, t) {

  t.grupo('resumos — quando o texto aparece');

  t.teste('aparece antes do 1º cartão novo, o do tópico antes do subtópico, e só uma vez', async () => {
    const c = APP.CONCURSOS.find(x => x.blocos.length);
    await APP.montar({ concursos: [c.id] });
    const q = APP.BANCO.find(x => x.s);
    t.ok(q, 'precisava de um cartão com subtópico no banco');
    if (!q) return;
    const kT = APP.chaveResumo(q.m, q.t), kS = APP.chaveResumo(q.m, q.t, q.s);
    const antes = { t: APP.RESUMOS[kT], s: APP.RESUMOS[kS] };
    const lidosAntes = APP.E.resumosLidos;
    try {
      APP.RESUMOS[kT] = { m: q.m, t: q.t, texto: ['x'], fontes: ['y'] };
      APP.RESUMOS[kS] = { m: q.m, t: q.t, s: q.s, texto: ['x'], fontes: ['y'] };
      APP.E.resumosLidos = {};
      APP.E.cartoes = {};
      t.igual(APP.resumoPendente(q), kT, 'primeiro vem o resumo do tópico (o mapa)');
      APP.E.resumosLidos[kT] = '2026-01-01';
      t.igual(APP.resumoPendente(q), kS, 'depois o do subtópico (o detalhe)');
      APP.E.resumosLidos[kS] = '2026-01-01';
      t.igual(APP.resumoPendente(q), null, 'lido uma vez, não aparece de novo');

      APP.E.resumosLidos = {};
      APP.E.cartoes = { [q.id]: { caixa: 1, prox: '2026-01-01', acertos: 0, erros: 1 } };
      t.igual(APP.resumoPendente(q), null, 'revisão nunca abre resumo: o assunto já foi visto');

      APP.E.cartoes = {};
      delete APP.RESUMOS[kT]; delete APP.RESUMOS[kS];
      t.igual(APP.resumoPendente(q), null, 'trecho sem resumo segue direto para o cartão');
    } finally {
      if (antes.t) APP.RESUMOS[kT] = antes.t; else delete APP.RESUMOS[kT];
      if (antes.s) APP.RESUMOS[kS] = antes.s; else delete APP.RESUMOS[kS];
      APP.E.resumosLidos = lidosAntes;
    }
  });

  t.grupo('resumos — releitura em intervalos crescentes');

  /* resumos fabricados, com chaves que não existem em matéria nenhuma */
  function comResumos(chaves, fn) {
    const antes = { lidos: APP.E.resumosLidos, agenda: APP.E.resumosRevisao, dia: APP.E.releiturasDoDia };
    chaves.forEach(k => { APP.RESUMOS[k] = { m: 'teste', t: k, texto: ['x'], fontes: ['y'] }; });
    APP.E.releiturasDoDia = null;   // cada teste começa sem releitura feita hoje
    try { fn(); }
    finally {
      chaves.forEach(k => { delete APP.RESUMOS[k]; });
      APP.E.resumosLidos = antes.lidos; APP.E.resumosRevisao = antes.agenda; APP.E.releiturasDoDia = antes.dia;
    }
  }

  t.teste('lido pela primeira vez, volta amanhã', () => comResumos(['teste|A'], () => {
    APP.E.resumosLidos = {}; APP.E.resumosRevisao = {};
    APP.agendarPrimeiraLeitura('teste|A');
    t.igual(APP.E.resumosRevisao['teste|A'], { caixa: 2, prox: APP.somarDias(APP.hoje(), 1) });
    t.igual(APP.resumosParaReler(), [], 'ainda não venceu hoje');
    APP.agendarPrimeiraLeitura('teste|A');
    t.igual(APP.E.resumosRevisao['teste|A'].caixa, 2, 'ler de novo pela tela Matérias não mexe na agenda');
  }));

  t.teste('lembrava bem sobe (1, 3, 7, 14 dias...); tinha esquecido volta para amanhã', () => comResumos(['teste|A'], () => {
    APP.E.resumosLidos = {};
    APP.E.resumosRevisao = { 'teste|A': { caixa: 2, prox: APP.hoje() } };
    t.igual(APP.resumosParaReler(), ['teste|A']);
    t.igual(APP.previsaoReleitura('teste|A', true).dias, 3);
    APP.registrarReleitura('teste|A', true);
    t.igual(APP.E.resumosRevisao['teste|A'], { caixa: 3, prox: APP.somarDias(APP.hoje(), 3) });
    APP.registrarReleitura('teste|A', true);
    t.igual(APP.E.resumosRevisao['teste|A'].prox, APP.somarDias(APP.hoje(), 7));
    t.igual(APP.previsaoReleitura('teste|A', false).dias, 1);
    APP.registrarReleitura('teste|A', false);
    t.igual(APP.E.resumosRevisao['teste|A'], { caixa: 2, prox: APP.somarDias(APP.hoje(), 1) });
    APP.E.resumosRevisao['teste|A'] = { caixa: APP.CAIXA_MAX, prox: APP.hoje() };
    APP.registrarReleitura('teste|A', true);
    t.igual(APP.E.resumosRevisao['teste|A'].caixa, APP.CAIXA_MAX, 'não passa da caixa mais alta');
  }));

  t.teste('quem já tinha lido resumos ganha agenda espalhada, 3 por dia', () =>
    comResumos(['teste|A', 'teste|B', 'teste|C', 'teste|D', 'teste|E'], () => {
      APP.E.resumosLidos = { 'teste|E': '2026-01-05', 'teste|A': '2026-01-01', 'teste|B': '2026-01-02',
        'teste|C': '2026-01-03', 'teste|D': '2026-01-04' };
      APP.E.resumosRevisao = null;
      t.igual(APP.resumosParaReler(), ['teste|A', 'teste|B', 'teste|C'], 'hoje: os 3 lidos há mais tempo');
      t.igual(APP.E.resumosRevisao['teste|D'].prox, APP.somarDias(APP.hoje(), 1));
      t.igual(APP.E.resumosRevisao['teste|E'].prox, APP.somarDias(APP.hoje(), 1));
    }));

  t.teste('no máximo 5 por dia; o resto espera, o que venceu antes primeiro', () =>
    comResumos(['teste|A', 'teste|B', 'teste|C', 'teste|D', 'teste|E', 'teste|F', 'teste|G'], () => {
      {
        const h = APP.hoje(), d = n => APP.somarDias(h, -n);
        APP.E.resumosLidos = {};
        APP.E.releiturasDoDia = null;
        APP.E.resumosRevisao = {
          'teste|G': { caixa: 2, prox: d(7) }, 'teste|F': { caixa: 3, prox: d(6) },
          'teste|A': { caixa: 2, prox: d(1) }, 'teste|B': { caixa: 2, prox: d(2) },
          'teste|C': { caixa: 2, prox: d(3) }, 'teste|D': { caixa: 2, prox: d(4) },
          'teste|E': { caixa: 2, prox: d(5) } };
        t.igual(APP.RELEITURAS_POR_DIA, 5);
        t.igual(APP.resumosVencidos().length, 7, 'os 7 continuam vencidos');
        t.igual(APP.resumosParaReler(), ['teste|G', 'teste|F', 'teste|E', 'teste|D', 'teste|C'], 'hoje só os 5 mais antigos');
        APP.registrarReleitura('teste|G', true);
        APP.registrarReleitura('teste|F', false);
        t.igual(APP.relidosHoje(), 2);
        t.igual(APP.resumosParaReler(), ['teste|E', 'teste|D', 'teste|C'], 'relidos contam: faltam 3 hoje, B e A esperam');
        ['teste|E', 'teste|D', 'teste|C'].forEach(k => APP.registrarReleitura(k, true));
        t.igual(APP.resumosParaReler(), [], 'feitos os 5, nada mais hoje');
        t.igual(APP.resumosVencidos(), ['teste|B', 'teste|A'], 'B e A seguem na fila, em ordem');
        APP.E.releiturasDoDia = { dia: d(1), n: 5 };
        t.igual(APP.resumosParaReler(), ['teste|B', 'teste|A'], 'dia novo, contagem zera');
      }
    }));

  t.teste('resumo de matéria não carregada não entra na releitura', () => comResumos([], () => {
    APP.E.resumosRevisao = { 'naoexiste|X': { caixa: 2, prox: '2020-01-01' } };
    t.igual(APP.resumosParaReler(), []);
  }));
};
