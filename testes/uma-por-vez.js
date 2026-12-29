/* Cronograma: uma matéria por vez (27/12). Pedidos dele: "escolher a forma
   convencional ou focar em uma matéria por vez. E depois seguir com as
   revisões e fazer a segunda e assim por diante"; "o usuário tem que poder
   decidir a ordem"; "todos os cartões vistos [...] matéria vista"; "Teria que
   escolher apenas um modo, mas a pessoa organiza as matérias como quiser";
   "Sempre que aparecer mais questões de uma matéria. Ela tem que voltar a ser
   a prioridade caso seja prioridade". */
module.exports = function (APP, t) {

  const daqui = n => APP.somarDias(APP.hoje(), n);
  const ver = (ids) => { ids.forEach(id => { APP.E.cartoes[id] = { caixa: 2, acertos: 1, erros: 0, prox: daqui(1) }; }); };
  const cfg = (c) => { APP.E.cronograma = Object.assign({ versao: 1 }, c); APP.E.cronDia = null; APP.limparCacheCronograma(); };
  const linha = (cr, m) => cr.linhas.find(l => l.m === m);
  const idsDe = m => APP.cronCartoes(m, APP.cronMaterias().find(b => b.m === m).topicos);

  t.grupo('cronograma — uma matéria por vez');

  t.teste('sem escolha, continua o modo de todas juntas', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(40) });
    const cr = APP.cronogramaHoje();
    t.igual(cr.modoEstudo, 'juntas');
    t.igual(cr.atual, null);
  });

  t.teste('o total do dia é o mesmo, e vai todo para a primeira da ordem', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(40) });
    const juntas = APP.cronogramaHoje().cota;
    cfg({ dataAlvo: daqui(40), modo: 'uma', ordem: ['matematica', 'portugues'] });
    const cr = APP.cronogramaHoje();
    t.igual(cr.cota, juntas, 'mesmo total de novas do dia');
    const mat = linha(cr, 'matematica'), por = linha(cr, 'portugues');
    t.igual(mat.cota, Math.min(juntas, mat.ini), 'a primeira da ordem leva o total');
    t.igual(por.cota, juntas - mat.cota, 'a segunda só leva o que a primeira não tem');
    t.igual(cr.atual, 'matematica');
  });

  t.teste('a ordem é da pessoa: trocar a ordem troca a matéria atual', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(40), modo: 'uma', ordem: ['portugues', 'matematica'] });
    t.igual(APP.cronogramaHoje().atual, 'portugues');
    t.igual(APP.cronOrdem().join(','), 'portugues,matematica');
  });

  t.teste('mudar só a ordem mantém o retrato do dia (o que já saiu hoje continua contando)', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(40), modo: 'uma', ordem: ['portugues', 'matematica'] });
    const v = APP.cronCfg().versao;
    APP.mudarCronograma({ ordem: ['matematica', 'portugues'] }, true);
    t.igual(APP.cronCfg().versao, v, 'ordem não sobe a versão');
    APP.mudarCronograma({ modo: 'juntas' });
    t.igual(APP.cronCfg().versao, v + 1, 'trocar de modo refaz o retrato');
  });

  t.teste('matéria vista passa a vez; se ganhar questão nova e vier antes, volta a ser a atual', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(40), modo: 'uma', ordem: ['portugues', 'matematica'] });
    const ids = idsDe('portugues');
    ver(ids);
    let cr = APP.cronogramaHoje();
    t.ok(linha(cr, 'portugues').vista, 'todos os cartões vistos = matéria vista');
    t.igual(cr.atual, 'matematica');
    /* questão nova publicada em Português: um cartão do plano sem estado */
    delete APP.E.cartoes[ids[0]];
    APP.E.cronDia = null;
    cr = APP.cronogramaHoje();
    t.igual(cr.atual, 'portugues', 'voltou a ser a prioridade');
    t.ok(!linha(cr, 'portugues').vista);
  });

  t.teste('matéria que entra depois (curso ou avulsa nova) vai para o fim e aparece como nova', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(40), modo: 'uma', ordem: ['portugues'] });
    t.igual(APP.cronOrdem().join(','), 'portugues,matematica');
    t.igual(APP.cronMateriasNovasNaOrdem().join(','), 'matematica');
    cfg({ dataAlvo: daqui(40), modo: 'uma', ordem: [] });
    t.igual(APP.cronMateriasNovasNaOrdem().length, 0, 'sem ordem gravada, nenhuma é nova');
  });

  t.teste('a sessão traz as novas da matéria atual antes das outras', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    APP.abrirEscada();
    cfg({ dataAlvo: daqui(40), modo: 'uma', ordem: ['matematica', 'portugues'] });
    const cr = APP.cronogramaHoje();
    const plano = APP.cronIdsNoPlano();
    const abertas = APP.fila().novas.filter(id => plano.has(id) && APP.porId[id].m === 'matematica').length;
    const lote = APP.montarLoteSessao('normal', null, new Set());
    const novas = lote.filter(id => !APP.E.cartoes[id]);
    t.ok(novas.length > 0, 'devia ter novas');
    if (abertas >= cr.resta) novas.forEach(id => t.igual(APP.porId[id].m, 'matematica', 'nova de outra matéria antes da hora'));
  });

  t.teste('trava segurando a atual: as novas do dia param, a próxima não completa', async () => {
    /* Francisco, 27/12: "Está aparecendo questões novas de redação antes de concluir guarda municipal" */
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(40), modo: 'uma', ordem: ['matematica', 'portugues'] });
    const plano = APP.cronIdsNoPlano();
    /* erra tudo que está aberto em Matemática até a trava segurar */
    for (let i = 0; i < 30; i++) {
      APP.limparCacheGrau();
      const abertas = APP.fila().novas.filter(id => plano.has(id) && APP.porId[id].m === 'matematica');
      if (!abertas.length) break;
      abertas.forEach(id => { APP.E.cartoes[id] = { caixa: 1, acertos: 0, erros: 1, prox: daqui(1) }; });
    }
    APP.limparCacheGrau(); APP.E.cronDia = null;
    const cr = APP.cronogramaHoje();
    t.igual(cr.atual, 'matematica', 'Matemática ainda tem cartão novo, segue a atual');
    const lote = APP.montarLoteSessao('normal', null, new Set());
    t.ok(!lote.some(id => !APP.E.cartoes[id] && APP.porId[id].m === 'portugues'), 'nenhuma nova de Português antes de Matemática ficar vista');
  });

  t.teste('aviso de matéria vista: sai uma vez, com a próxima da ordem, e volta se ganhar questão nova', async () => {
    /* Francisco, 27/12: "Deixe um aviso quando visualizar uma matéria toda" */
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(40), modo: 'uma', ordem: ['portugues', 'matematica'] });
    t.igual(APP.materiasVistasNovas().length, 0, 'primeira olhada só anota');
    const ids = idsDe('portugues');
    ver(ids);
    let v = APP.materiasVistasNovas();
    t.igual(v.length, 1);
    t.igual(v[0].m, 'portugues');
    t.ok(v[0].proxima && /Matem/.test(v[0].proxima), 'diz a próxima: ' + v[0].proxima);
    t.igual(APP.materiasVistasNovas().length, 0, 'não repete');
    delete APP.E.cartoes[ids[0]];
    t.igual(APP.materiasVistasNovas().length, 0, 'ganhou questão nova: sai da lista');
    ver([ids[0]]);
    t.igual(APP.materiasVistasNovas().length, 1, 'avisa de novo ao ficar vista');
  });

  t.teste('quem já tinha matéria vista não recebe aviso velho', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(40) });
    ver(idsDe('portugues'));
    t.igual(APP.materiasVistasNovas().length, 0);
    t.ok(APP.E.materiasVistas.indexOf('portugues') >= 0, 'anotada em silêncio');
  });

  t.teste('a antecipação das matérias de mais peso não entra nesse modo', async () => {
    await APP.montar({ concursos: ['cfaq-moc-mom'] });
    cfg({ dataAlvo: daqui(40), modo: 'uma', antecipa: 10 });
    APP.cronMaterias().forEach(b => t.igual(APP.cronFimDaMateria(b.m), APP.cronFimNovos(b.m)));
  });

  t.teste('ordem que põe prova mais distante antes da mais perto avisa que não fecha', async () => {
    await APP.montar({ concursos: ['caaq-cdm', 'ason'] });
    /* 60 dias antes deixa a prova mais perto com poucos dias de novas, para a
       diferença entre as duas datas pesar na conta */
    cfg({ modo: 'uma', diasAntes: 60, ordem: ['ingles', 'fisica', 'portugues', 'matematica'] });
    let cr = APP.cronogramaHoje();
    if (!linha(cr, 'matematica') || !linha(cr, 'ingles') || linha(cr, 'matematica').modo !== 'prazo') return;   // calendário
    t.ok(linha(cr, 'matematica').naoFecha, 'Matemática (prova mais perto) termina depois do prazo dela');
    cfg({ modo: 'uma', diasAntes: 60, ordem: ['portugues', 'matematica', 'ingles', 'fisica'] });
    cr = APP.cronogramaHoje();
    cr.linhas.filter(l => l.modo === 'prazo').forEach(l => t.ok(!l.naoFecha, `${l.m} não devia avisar na ordem das datas`));
  });
  t.teste('a tela mostra as novas do dia inteiro, não só o que a trava já abriu (29/12)', async () => {
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    cfg({ dataAlvo: daqui(33), modo: 'uma', ordem: ['direito-administrativo'] });
    const cr = APP.cronogramaHoje();
    const aberto = APP.montarLoteSessao('normal', null, new Set()).length;
    t.ok(aberto < cr.resta, 'no começo da matéria só o primeiro degrau está aberto');
    t.igual(APP.__ctx.novasQueFaltamHoje(), cr.resta);
    /* acertando, a sessão se reabastece até a parte do dia */
    const ja = new Set();
    while (APP.cronogramaHoje().resta > 0) {
      const lote = APP.montarLoteSessao('normal', null, ja).filter(id => !APP.E.cartoes[id]);
      if (!lote.length) break;
      lote.forEach(id => { ja.add(id); ver([id]); });
    }
    t.igual(ja.size, cr.cota, 'as novas anunciadas cabem no mesmo dia');
  });
};
