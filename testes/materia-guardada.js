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
};
