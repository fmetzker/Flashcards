/* Matéria guardada (28/12, pedido do Francisco: "Exclua as matérias de
   redação e modelo de redação. Não está ajudando em nada"). "guardada": true
   em materias.json tira a matéria do app; o arquivo e o progresso ficam. */
module.exports = function (APP, t) {

  const GUARDADAS = ['redacao', 'modelo-redacao'];

  t.grupo('matéria guardada');

  t.teste('Redação e Modelo de redação não existem para o app', async () => {
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    GUARDADAS.forEach(m => {
      t.ok(!APP.MATERIAS[m], m + ' fora de MATERIAS');
      t.ok(APP.ORDEM_MATERIAS.indexOf(m) < 0, m + ' fora da lista de avulsas e do painel');
      t.ok(!APP.CONCURSOS.some(c => c.blocos.some(b => b.materias.indexOf(m) >= 0)), m + ' fora dos cursos');
    });
    t.ok(!APP.BANCO.some(q => GUARDADAS.indexOf(q.m) >= 0), 'nenhum cartão delas na sessão');
    t.ok(APP.cronOrdem().every(m => GUARDADAS.indexOf(m) < 0), 'fora da ordem do modo uma por vez');
  });

  t.teste('quem seguia o Modelo como avulsa deixa de seguir, sem perder o resto', async () => {
    const outra = APP.avulsasDeTeste()[0];
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    const v = APP.E.materiasAvulsas;
    try {
      APP.E.materiasAvulsas = ['modelo-redacao'].concat(outra ? [outra] : []);
      await APP.carregarConfig();
      t.igual(APP.E.materiasAvulsas.join(), outra || '', 'só a guardada saiu');
      t.ok(!APP.migrarModeloRedacao(), 'a migração de 19/12 não devolve o modelo');
    } finally { APP.E.materiasAvulsas = v; }
  });

  t.teste('o progresso dos cartões guardados fica, mas não conta pontos', async () => {
    const amanha = APP.somarDias(APP.hoje(), 1);
    await APP.montar({
      concursos: ['angra-gcm-2026'],
      cartoes: { 'f2381546fd': { caixa: 5, acertos: 4, erros: 0, prox: amanha } },
    });
    t.ok(APP.E.cartoes['f2381546fd'], 'progresso continua guardado no aparelho');
    t.igual(APP.notaRanking().pontos, 0, 'questão fora do app não soma no ranking');
  });

  t.grupo('Redação oficial em Português');

  const oficiais = () => APP.BANCO.filter(q => q.t === 'Redação oficial');

  t.teste('as 24 questões estão em Português, com o mesmo id, na guarda e na PRF', async () => {
    for (const c of ['angra-gcm-2026', 'prf']) {
      await APP.montar({ concursos: [c] });
      const ro = oficiais();
      t.igual(ro.length, 24, c + ': 24 questões');
      t.ok(ro.every(q => q.m === 'portugues'), c + ': contam em Português');
      t.ok(APP.porId['ed4e25da4d'] && APP.porId['ed4e25da4d'].t === 'Redação oficial', c + ': id de exemplo igual');
      const f = APP.filtroInscricao();
      t.ok(ro.every(q => f(q)), c + ': dentro do recorte do edital');
    }
  });

  t.teste('quem estuda pelos editais que não citam Redação oficial não recebe essas questões', async () => {
    for (const c of ['caaq-cdm', 'caaq-elt', 'ason', 'vr-enf-2026', 'cfaq-moc-mom']) {
      if (!APP.CONCURSOS.some(k => k.id === c)) continue;
      await APP.montar({ concursos: [c] });
      const f = APP.filtroInscricao();
      t.ok(!oficiais().some(q => f(q)), c + ': fora do recorte');
    }
  });

  t.teste('a escada, o resumo lido e o tópico desligado passam para Português', async () => {
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    const v = { e: APP.E.escada, l: APP.E.resumosLidos, r: APP.E.resumosRevisao, c: APP.E.cronograma, f: APP.E.redacaoOficialMovida };
    try {
      APP.E.redacaoOficialMovida = false;
      APP.E.escada = { 'redacao|Redação oficial|': 2, 'redacao|Critérios de correção|': 9 };
      APP.E.resumosLidos = { 'redacao|Redação oficial': '2026-12-20' };
      APP.E.resumosRevisao = { 'redacao|Redação oficial': { caixa: 2, prox: '2026-12-30' } };
      APP.E.cronograma = { versao: 1, fora: { redacao: ['Redação oficial'] } };
      t.ok(APP.migrarRedacaoOficial(), 'muda');
      t.igual(APP.E.escada['portugues|Redação oficial|'], 2);
      t.igual(APP.E.escada['redacao|Critérios de correção|'], 9, 'o resto da Redação fica como estava');
      t.igual(APP.E.resumosLidos['portugues|Redação oficial'], '2026-12-20');
      t.ok(APP.E.resumosRevisao['portugues|Redação oficial'], 'agenda do resumo');
      t.igual(APP.E.cronograma.fora.portugues.join(), 'Redação oficial');
      t.ok(!APP.migrarRedacaoOficial(), 'segunda vez não faz nada');
    } finally {
      APP.E.escada = v.e; APP.E.resumosLidos = v.l; APP.E.resumosRevisao = v.r; APP.E.cronograma = v.c; APP.E.redacaoOficialMovida = v.f;
    }
  });
};
