/* Questões repetidas (pedido do Francisco, 26/12: "Cheque no app se existe
   algum erro para aparecer questões repetidas. Principalmente quando fica
   mais de um dia sem estudar"). Ver espalharParecidas() no motor.js e
   carregarBancoParcial()/carregarBancoEmFases() no index.html. */
module.exports = function (APP, t) {
  const ctx = () => APP.__ctx;

  /* dois cartões do mesmo tópico com enunciado parecido, tirados do banco na
     hora (não de id fixo: corrigir uma questão não pode derrubar o teste) */
  function gemeos() {
    const porTopico = {};
    APP.BANCO.forEach(q => { (porTopico[q.m + '|' + q.t] = porTopico[q.m + '|' + q.t] || []).push(q.id); });
    for (const ids of Object.values(porTopico)) {
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
        if (ctx().enunciadosParecidos(ids[i], ids[j])) return [ids[i], ids[j]];
      }
    }
    return null;
  }

  t.grupo('questões repetidas');

  t.teste('mesmo cartão não conta como parecido (a repetição do erro é de propósito)', async () => {
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    const id = APP.BANCO[0].id;
    t.ok(!ctx().enunciadosParecidos(id, id), 'o mesmo id não pode ser afastado de si mesmo');
  });

  t.teste('espalharParecidas afasta gêmeos sem tirar nem pôr cartão', async () => {
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    const g = gemeos();
    t.ok(g, 'o banco do GCM devia ter pelo menos um par de enunciados parecidos');
    const outros = APP.BANCO.filter(q => !ctx().enunciadosParecidos(q.id, g[0]) && !ctx().enunciadosParecidos(q.id, g[1]))
      .slice(0, 6).map(q => q.id);
    const antes = [g[0], g[1]].concat(outros);
    const depois = ctx().espalharParecidas(antes);
    t.igual(depois.slice().sort(), antes.slice().sort(), 'a lista mudou de conteúdo');
    const d = Math.abs(depois.indexOf(g[0]) - depois.indexOf(g[1]));
    t.ok(d > 3, 'os gêmeos ficaram a ' + d + ' cartão(ões) um do outro');
    t.igual(depois[0], g[0], 'o primeiro cartão não devia sair do lugar');
  });

  t.teste('a troca não atravessa o grupo (caixa 1 continua antes da retenção)', async () => {
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    const g = gemeos();
    const outro = APP.BANCO.find(q => !ctx().enunciadosParecidos(q.id, g[0]) && !ctx().enunciadosParecidos(q.id, g[1])).id;
    const h = APP.hoje();
    APP.E.cartoes[g[0]] = { caixa: 1, acertos: 0, erros: 1, prox: h, ts: null };
    APP.E.cartoes[g[1]] = { caixa: 1, acertos: 0, erros: 1, prox: h, ts: null };
    APP.E.cartoes[outro] = { caixa: 4, acertos: 3, erros: 0, prox: h, ts: null };
    const depois = ctx().espalharParecidas([g[0], g[1], outro], ctx().mesmaFaixaDeRevisao);
    t.igual(depois, [g[0], g[1], outro], 'revisão de caixa 4 passou na frente de caixa 1');
  });

  t.teste('depois de dias sem estudar, gêmeos vencidos não saem colados na sessão', async () => {
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    APP.abrirEscada();
    const g = gemeos();
    const ontem3 = APP.somarDias(APP.hoje(), -3);
    const cartao = () => ({ caixa: 3, acertos: 2, erros: 0, prox: ontem3, ts: null });
    APP.E.cartoes[g[0]] = cartao();
    APP.E.cartoes[g[1]] = cartao();
    // mais revisões vencidas de outros tópicos da mesma matéria
    APP.BANCO.filter(q => q.m === APP.porId[g[0]].m && q.t !== APP.porId[g[0]].t).slice(0, 30)
      .forEach(q => { APP.E.cartoes[q.id] = cartao(); });
    APP.limparCacheGrau();
    const lote = APP.montarLoteSessao('normal', null, new Set());
    const a = lote.indexOf(g[0]), b = lote.indexOf(g[1]);
    t.ok(a >= 0 && b >= 0, 'os dois gêmeos vencidos deviam estar na sessão');
    t.ok(Math.abs(a - b) > 3, 'os gêmeos saíram a ' + Math.abs(a - b) + ' cartão(ões) um do outro');
    t.igual(lote.length, new Set(lote).size, 'cartão repetido no mesmo lote');
  });

  t.teste('carregar a mesma matéria duas vezes ao mesmo tempo não duplica o banco', async () => {
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    const m = 'informatica';
    APP.BANCO = APP.BANCO.filter(q => q.m !== m);
    const chegou = [];
    await Promise.all([
      APP.carregarBancoParcial([m], x => chegou.push(x)),
      APP.carregarBancoParcial([m], x => chegou.push(x)),
    ]);
    await APP.carregarBancoParcial([m]);
    const ids = APP.BANCO.filter(q => q.m === m).map(q => q.id);
    t.ok(ids.length > 0, 'a matéria devia ter carregado');
    t.igual(ids.length, new Set(ids).size, 'cartão de ' + m + ' entrou duas vezes no banco');
    t.igual(chegou, [m, m], 'as duas chamadas deviam avisar que a matéria chegou');
  });

  t.teste('questão reescrita leva o progresso antes de o banco começar a chegar', async () => {
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    const mapa = APP.__ctx.window.DADOS['banco/reescritas.json'];
    const velho = Object.keys(mapa).find(k => !mapa[mapa[k]]);
    const novo = mapa[velho];
    APP.E.cartoes = { [velho]: { caixa: 4, acertos: 3, erros: 0, prox: APP.hoje(), ts: '2026-12-20T10:00:00.000Z' } };
    const real = ctx().carregarBancoParcial;
    let viuNaPrimeiraCarga = null;
    ctx().carregarBancoParcial = (lista, cb) => {
      if (viuNaPrimeiraCarga === null) viuNaPrimeiraCarga = !!APP.E.cartoes[novo] && !APP.E.cartoes[velho];
      return real(lista, cb);
    };
    try { await ctx().carregarBancoEmFases(); } finally { ctx().carregarBancoParcial = real; }
    t.igual(viuNaPrimeiraCarga, true, 'o progresso ainda estava no id antigo quando o banco começou a chegar');
    t.igual(APP.E.cartoes[novo].caixa, 4, 'o progresso não chegou ao id novo');
  });
};
