/* Cronograma (19/12) — substitui a meta fixa de 50. Pedidos dele:
   "transforma em um cronograma [...] onde é possível ajustar a quantidade de
   questões para conseguir ver tudo até a data estipulada"; "quero que
   recalcule automaticamente. Caso eu estude mais uma que outra"; "manter o
   bloqueio dos topicos. O cronograma tem que ir abrindo os tópicos". */
module.exports = function (APP, t) {

  const daqui = n => APP.somarDias(APP.hoje(), n);
  const ver = (ids) => { ids.forEach(id => { APP.E.cartoes[id] = { caixa: 2, acertos: 1, erros: 0, prox: daqui(1) }; }); };
  const cfg = (c) => { APP.E.cronograma = Object.assign({ versao: 1 }, c); APP.limparCacheCronograma(); };
  const linha = (cr, m) => cr.linhas.find(l => l.m === m);

  t.grupo('cronograma — a conta do dia');

  t.teste('sem prova com data: entram os novos por dia escolhidos, divididos pelas matérias', async () => {
    await APP.montar({ concursos: ['vr-enf-2026'] });   // prova de 29/11/2026, já passou
    cfg({ novosSemPrazo: 12 });
    const cr = APP.cronogramaHoje();
    if (cr.alvo) return;                               // calendário: só vale enquanto não houver data futura
    t.igual(cr.modo, 'livre');
    t.igual(cr.cota, Math.min(12, cr.falta), 'a parte do dia é o número escolhido');
    cr.linhas.forEach(l => t.ok(l.cota <= l.falta, `${l.m}: parte maior que o que falta`));
  });

  t.teste('com data: novos do dia = o que falta ÷ dias até (data − dias antes − 1)', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(31), diasAntes: 5 });
    const cr = APP.cronogramaHoje();
    t.igual(cr.modo, 'prazo');
    t.igual(cr.fim, daqui(25), 'novos param 5 dias antes, no dia anterior à janela');
    t.igual(cr.dias, 26, 'de hoje até o fim, inclusive');
    t.igual(cr.cota, Math.ceil(cr.falta / 26), 'arredonda para cima, para terminar a tempo');
    t.igual(cr.linhas.reduce((n, l) => n + l.cota, 0), cr.cota, 'a soma das matérias bate com o total');
  });

  t.teste('dia sem estudo sai da divisão, e hoje marcado como sem estudo não tem novos', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(31), diasAntes: 5, folgas: [daqui(3), daqui(4)] });
    t.igual(APP.cronogramaHoje().dias, 24);
    cfg({ dataAlvo: daqui(31), diasAntes: 5, folgas: [APP.hoje()] });
    const cr = APP.cronogramaHoje();
    t.igual(cr.cota, 0, 'hoje é dia sem estudo');
    t.ok(cr.folgaHoje);
  });

  t.teste('depois do fim dos novos, só revisão', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(3), diasAntes: 5 });
    const cr = APP.cronogramaHoje();
    t.igual(cr.modo, 'fim');
    t.igual(cr.cota, 0);
  });

  t.teste('o que já saiu hoje desconta da parte do dia, sem mudar a parte', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(40) });
    const antes = APP.cronogramaHoje();
    const l = antes.linhas.find(x => x.cota >= 2);
    t.ok(l, 'preciso de uma matéria com parte de 2 ou mais');
    const plano = APP.cronCartoes(l.m, APP.cronMaterias().find(b => b.m === l.m).topicos);
    ver(plano.filter(id => !APP.E.cartoes[id]).slice(0, 2));
    const depois = linha(APP.cronogramaHoje(), l.m);
    t.igual(depois.cota, l.cota, 'a parte do dia não encolhe no meio do dia');
    t.igual(depois.feitos, 2);
    t.igual(depois.resta, l.cota - 2);
  });

  t.teste('estudar mais uma matéria baixa a parte DELA no dia seguinte; as outras quase não mudam', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(40) });
    const antes = APP.cronogramaHoje();
    const [a] = antes.linhas.slice().sort((x, y) => y.falta - x.falta);
    const plano = APP.cronCartoes(a.m, APP.cronMaterias().find(b => b.m === a.m).topicos);
    ver(plano.filter(id => !APP.E.cartoes[id]).slice(0, Math.floor(a.falta / 2)));
    APP.E.cronDia = null;   // o dia seguinte refaz o retrato
    const depois = APP.cronogramaHoje();
    t.ok(linha(depois, a.m).cota < a.cota, 'a matéria estudada a mais devia ter parte menor');
    antes.linhas.filter(l => l.m !== a.m).forEach(l => {
      t.ok(Math.abs(linha(depois, l.m).cota - l.cota) <= 1, `${l.m} mudou de ${l.cota} para ${linha(depois, l.m).cota}`);
    });
  });

  t.teste('seguindo duas provas, cada matéria divide até a prova mais próxima que a cobra', async () => {
    await APP.montar({ concursos: ['caaq-elt', 'ason'] });   // 07/03 e 28/03/2027
    const cr = APP.cronogramaHoje();
    const port = linha(cr, 'portugues'), fis = linha(cr, 'fisica');
    if (!port || !fis || !port.alvo || !fis.alvo) return;     // calendário: depois das provas não há o que medir
    t.igual(port.alvo, '2027-03-07', 'Português cai nas duas: vale a mais próxima');
    t.igual(fis.alvo, '2027-03-28', 'Física só cai na ASON');
    t.ok(fis.dias > port.dias, 'Física tem mais dias para dividir');
  });

  t.grupo('cronograma — corte e tópicos desligados');

  t.teste('o percentual corta níveis altos e nunca o nível básico de cada trecho', async () => {
    await APP.montar({ avulsas: ['matematica'] });
    const topicos = APP.cronMaterias().find(b => b.m === 'matematica').topicos;
    const tudo = APP.cronCartoes('matematica', topicos);
    cfg({ corte: { matematica: 50 } });
    const metade = APP.cronCartoes('matematica', topicos);
    t.ok(metade.length < tudo.length, 'o corte não tirou nada');
    t.ok(metade.length >= Math.ceil(tudo.length / 2), 'cortou além do pedido');
    const menor = {};
    tudo.forEach(id => { const q = APP.porId[id]; const k = q.t + '|' + (q.s || ''); menor[k] = Math.min(menor[k] || 99, APP.grauDe(q)); });
    const fica = new Set(metade);
    tudo.forEach(id => { const q = APP.porId[id];
      if (APP.grauDe(q) === menor[q.t + '|' + (q.s || '')]) t.ok(fica.has(id), `cortou o nível básico de ${q.t}`); });
  });

  t.teste('tópico desligado sai do plano e o seguinte passa a depender do anterior a ele', async () => {
    await APP.montar({ avulsas: ['matematica'] });
    t.igual(APP.requisitosDaFila('matematica', 'Funções'), ['Álgebra'], 'pré-condição: Funções vem depois de Álgebra');
    cfg({ fora: { matematica: ['Álgebra'] } });
    APP.limparCacheGrau();
    t.igual(APP.requisitosDaFila('matematica', 'Funções'), ['Aritmética'], 'Álgebra desligada é pulada na trava');
    const plano = APP.cronIdsNoPlano();
    t.ok(!APP.BANCO.some(q => q.m === 'matematica' && q.t === 'Álgebra' && plano.has(q.id)), 'Álgebra continuou no plano');
  });

  t.teste('cartão já visto de tópico desligado continua sendo revisado', async () => {
    await APP.montar({ avulsas: ['matematica'] });
    const q = APP.BANCO.find(x => x.m === 'matematica' && x.t === 'Aritmética');
    APP.E.cartoes[q.id] = { caixa: 3, acertos: 2, erros: 0, prox: APP.hoje() };
    APP.abrirEscada();
    cfg({ fora: { matematica: ['Aritmética'] } });
    APP.limparCacheGrau();
    t.ok(APP.montarLoteSessao('normal', null, new Set()).includes(q.id), 'a revisão sumiu');
  });

  t.grupo('cronograma — sessão');

  t.teste('revisão vencida vem toda e antes; cartão novo não passa do que resta hoje e é só do plano', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(40), corte: { matematica: 60 } });
    APP.abrirEscada();
    const venc = APP.cronCartoes('portugues', APP.cronMaterias().find(b => b.m === 'portugues').topicos).slice(0, 30);
    venc.forEach(id => { APP.E.cartoes[id] = { caixa: 3, acertos: 2, erros: 0, prox: APP.hoje() }; });
    APP.limparCacheGrau();
    const lote = APP.montarLoteSessao('normal', null, new Set());
    const primeiroNovo = lote.findIndex(id => !APP.E.cartoes[id]);
    venc.forEach(id => t.ok(lote.includes(id), 'revisão vencida faltando'));
    t.ok(primeiroNovo < 0 || lote.slice(primeiroNovo).every(id => !APP.E.cartoes[id]), 'cartão novo antes de revisão');
    const cr = APP.cronogramaHoje(), plano = APP.cronIdsNoPlano();
    /* o dia tem um total só (19/12): uma matéria pode passar da sugestão
       dela quando outra não tem tópico aberto, mas o dia não passa do total */
    const novos = lote.filter(id => !APP.E.cartoes[id]).length;
    t.ok(novos <= cr.resta, `${novos} novos para ${cr.resta} de hoje`);
    lote.filter(id => !APP.E.cartoes[id]).forEach(id => t.ok(plano.has(id), 'cartão novo fora do plano'));
  });

  t.teste('a trava dos tópicos continua: cartão novo só do que está aberto', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(40) });
    const lote = APP.montarLoteSessao('normal', null, new Set());
    lote.filter(id => !APP.E.cartoes[id]).forEach(id => t.ok(APP.grauAberto(APP.porId[id]), 'cartão novo de tópico fechado'));
  });

  t.teste('aviso de cronograma feito sai uma vez por dia', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(40), folgas: [APP.hoje()] });
    const avisos = []; APP.__ctx.mostrarToast = m => avisos.push(m);
    APP.E.diasTotal[APP.hoje()] = 3;
    APP.checarCronogramaFeito(); APP.checarCronogramaFeito();
    t.igual(avisos.length, 1);
  });

  t.grupo('cronograma — simulação da tela de ajuste');

  t.teste('quem aguenta muito vê tudo; quem aguenta pouco vê parte, e a conta fecha', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(30) });
    const folgado = APP.simularCronograma({ aguento: 5000, acerto: 0.85 });
    t.igual(folgado.ficamFora, 0);
    t.igual(folgado.novosVistos, folgado.falta);
    const apertado = APP.simularCronograma({ aguento: 20, acerto: 0.85 });
    t.ok(apertado.ficamFora > 0, 'com 20 por dia devia sobrar');
    t.igual(apertado.novosVistos + apertado.ficamFora, apertado.falta);
    apertado.dias.forEach(d => t.ok(d.folga || d.total <= 20 || d.novos === 0, `${d.dia}: ${d.total} passou do que aguenta com novos`));
  });
};
