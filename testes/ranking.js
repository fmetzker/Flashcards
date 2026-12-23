/* Ranking (pedido do Francisco, 23/12; ele escolheu "o domínio das
   estatísticas"). Cobra dominioGeral(), notaRanking() e limparApelido(),
   no motor.js. Quem entra na lista (apelido, últimos 7 dias) é o servidor
   que decide: função ranking(), schema.sql 2.8. */
module.exports = function (APP, t) {
  t.grupo('ranking');

  const cartao = caixa => ({ caixa, acertos: 1, erros: 0, prox: APP.hoje() });

  t.teste('a nota é o domínio do curso inteiro: um cartão na caixa 8 vale 1/n', async () => {
    await APP.montar();
    const k = APP.CONCURSOS[0];
    await APP.montar({ concursos: [k.id] });
    const dentro = APP.filtroInscricao();
    const doCurso = APP.BANCO.filter(q => dentro(q));
    t.ok(doCurso.length > 1, 'o concurso do teste precisa ter questões');
    t.igual(APP.dominioGeral().pct, 0, 'sem nada visto, 0%');
    APP.E.cartoes = { [doCurso[0].id]: cartao(8) };
    t.igual(APP.dominioGeral().n, doCurso.length, 'conta todas as do curso, vistas ou não');
    t.igual(APP.dominioGeral().pct, 100 / doCurso.length);
    APP.E.cartoes = { [doCurso[0].id]: cartao(1) };
    t.igual(APP.dominioGeral().pct, 0, 'errou e voltou para a caixa 1: a nota cai junto');
  });

  t.teste('questão fora do recorte do edital não entra na nota', async () => {
    await APP.montar();
    let achou = false;
    for (const k of APP.CONCURSOS) {
      await APP.montar({ concursos: [k.id] });
      const dentro = APP.filtroInscricao();
      const fora = APP.BANCO.find(q => !dentro(q));
      if (!fora) continue;
      achou = true;
      APP.E.cartoes = { [fora.id]: cartao(8) };
      t.igual(APP.dominioGeral().pct, 0, 'caixa 8 fora do recorte de ' + k.id + ' não soma');
      break;
    }
    t.ok(achou, 'algum concurso do teste precisa ter recorte que deixa questão de fora');
  });

  t.teste('revisão atrasada 7 dias ou mais vale 0; 6 dias ainda vale', async () => {
    await APP.montar();
    await APP.montar({ concursos: [APP.CONCURSOS[0].id] });
    const q = APP.BANCO[0];
    const comAtraso = dias => ({ caixa: 8, acertos: 3, erros: 0, prox: APP.somarDias(APP.hoje(), -dias) });
    APP.E.cartoes = { [q.id]: comAtraso(6) };
    t.igual(APP.notaRanking(), { pontos: 7, atrasadas: 0, vence: { [APP.somarDias(APP.hoje(), 1)]: 7 }, idsAtrasadas: [] }, '6 dias de atraso ainda conta, e vence amanhã');
    APP.E.cartoes = { [q.id]: comAtraso(APP.ATRASO_FORA_DO_RANKING) };
    t.igual(APP.notaRanking(), { pontos: 0, atrasadas: 1, vence: {}, idsAtrasadas: [q.id] }, '7 dias de atraso não conta');
    APP.E.cartoes = { [q.id]: { caixa: 1, acertos: 0, erros: 2, prox: APP.somarDias(APP.hoje(), -30) } };
    t.igual(APP.notaRanking().atrasadas, 0, 'caixa 1 atrasada não perde ponto nenhum, não entra no aviso');
  });

  t.teste('pontos ficam com a questão, não com o curso: curso deixado de seguir ainda vale', async () => {
    await APP.montar();
    await APP.montar({ concursos: [APP.CONCURSOS[0].id] });
    const daqui = APP.BANCO[0];
    const deOutroCurso = 'aaaaaaaaaa', apagada = 'bbbbbbbbbb';
    const futuro = APP.somarDias(APP.hoje(), 20);
    APP.E.cartoes = {
      [daqui.id]: { caixa: 5, acertos: 4, erros: 0, prox: futuro },
      [deOutroCurso]: { caixa: 8, acertos: 6, erros: 0, prox: futuro },
      [apagada]: { caixa: 8, acertos: 6, erros: 0, prox: futuro },
    };
    /* o índice completo do banco diz que a de outro curso existe e a apagada não */
    const ativa = id => !!APP.porId[id] || id === deOutroCurso;
    t.igual(APP.notaRanking(ativa).pontos, 4 + 7, 'conta a do curso deixado; não conta a apagada');
    t.igual(APP.notaRanking().pontos, 4, 'sem índice, só o que está carregado');
  });

  t.teste('apelido: sem espaços sobrando e no tamanho que o servidor aceita', () => {
    t.igual(APP.limparApelido('  Chico   da  Guarda '), 'Chico da Guarda');
    t.igual(APP.limparApelido(null), '');
    t.igual(APP.limparApelido('x'.repeat(50)).length, APP.APELIDO_MAX);
    t.igual(APP.APELIDO_MAX, 20, 'o mesmo limite do check em perfis.ranking_apelido');
  });

  t.teste('pontos: cada questão vale caixa − 1, somados sem dividir pelo tamanho do curso', async () => {
    await APP.montar();
    await APP.montar({ concursos: [APP.CONCURSOS[0].id] });
    const dentro = APP.filtroInscricao();
    const [a, b, c] = APP.BANCO.filter(q => dentro(q));
    const em = dias => APP.somarDias(APP.hoje(), dias);
    APP.E.cartoes = {};
    t.igual(APP.notaRanking().pontos, 0, 'nada visto, 0 pontos');
    APP.E.cartoes = {
      [a.id]: { caixa: 8, acertos: 5, erros: 0, prox: em(10) },
      [b.id]: { caixa: 3, acertos: 2, erros: 0, prox: em(1) },
      [c.id]: { caixa: 1, acertos: 0, erros: 1, prox: em(0) },
    };
    t.igual(APP.notaRanking().pontos, 7 + 2 + 0, 'caixa 8 = 7, caixa 3 = 2, caixa 1 = 0');
    /* em que dia cada ponto vence (revisão + 7 dias), para o servidor descontar de quem parou */
    t.igual(APP.notaRanking().vence, { [em(17)]: 7, [em(8)]: 2 }, 'vence: revisão + 7 dias');
    APP.E.cartoes[a.id].prox = em(-APP.ATRASO_FORA_DO_RANKING);
    t.igual(APP.notaRanking().pontos, 2, 'a de 7 dias de atraso deixa de valer');
  });
};
