/* Leva de pedidos de 19/12 (plano aprovado por ele: "Sim, com A e
   glossário"): peso da prova no cronograma, dia com um total só, Modelo de
   redação somando por cima (desfeito em 27/12: virou matéria normal) e Direito
   separado em duas matérias. */
module.exports = function (APP, t) {

  const cfg = (c) => { APP.E.cronograma = Object.assign({ versao: 1 }, c); APP.limparCacheCronograma(); };
  const gcm = () => APP.CONCURSOS.find(c => c.id === 'angra-gcm-2026');
  const comData = () => { const c = gcm(); return c && c.data > APP.hoje(); };

  t.grupo('cronograma — peso da prova (opção A)');

  t.teste('pontos do bloco: questões × pontos, redação pela nota máxima do edital', async () => {
    const c = gcm(); if (!c) return;
    const pts = id => APP.pontosDoBloco(c.blocos.find(b => b.id === id), c);
    t.igual(pts('esp'), 40, 'Específicos: 20 questões de 2 pontos');
    t.igual(pts('dir'), 20);
    t.igual(pts('lp'), 10);
    t.igual(pts('red'), 30, 'redação de 0 a 30 (item 15.4)');
  });

  t.teste('matéria de mais peso termina as novas antes; as outras até a data de sempre', async () => {
    if (!comData()) return;
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    cfg({});
    const cr = APP.cronogramaHoje();
    const fim = m => cr.linhas.find(l => l.m === m).fim;
    ['guarda-municipal', 'direito-administrativo', 'direito-constitucional', 'redacao'].forEach(m => {
      t.ok(APP.cronPesada(m), m + ' devia ser de mais peso');
      t.igual(fim(m), APP.somarDias(cr.fim, -10), m + ' termina 10 dias antes');
    });
    ['portugues', 'matematica', 'informatica'].forEach(m => {
      t.ok(!APP.cronPesada(m), m + ' não é de mais peso');
      t.igual(fim(m), cr.fim);
    });
    cfg({ antecipa: 0 });
    t.igual(APP.cronogramaHoje().linhas.find(l => l.m === 'guarda-municipal').fim, cr.fim, 'antecipa 0 desliga');
  });

  t.grupo('cronograma — o dia tem um total só');

  t.teste('questão nova de qualquer matéria desconta do total do dia', async () => {
    if (!comData()) return;
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    cfg({});
    const antes = APP.cronogramaHoje();
    const l = antes.linhas.find(x => x.m === 'guarda-municipal');
    const plano = APP.cronCartoes(l.m, APP.cronMaterias().find(b => b.m === l.m).topicos);
    const n = l.cota + 3;
    plano.filter(id => !APP.E.cartoes[id]).slice(0, n)
      .forEach(id => { APP.E.cartoes[id] = { caixa: 2, acertos: 1, erros: 0, prox: APP.somarDias(APP.hoje(), 1) }; });
    const depois = APP.cronogramaHoje();
    t.igual(depois.feitos, n);
    t.igual(depois.resta, Math.max(0, antes.cota - n), 'o total do dia baixou pelo que foi feito a mais');
    t.igual(depois.linhas.find(x => x.m === l.m).resta, 0, 'a matéria estudada a mais não pede mais nada hoje');
    t.igual(depois.linhas.reduce((s, x) => s + x.resta, 0), depois.resta, 'o resto do dia fica com as outras');
  });

  /* 27/12, pedido dele: "Deixe o modelo de redação como uma matéria normal.
     Quero poder selecionar quando aprender ele" — não soma mais por cima
     (era a escolha de 19/12) e entra na ordem do modo uma matéria por vez. */
  t.teste('Modelo de redação é matéria normal: entra no rateio e na ordem', async () => {
    if (!comData() || !APP.MATERIAS['modelo-redacao']) return;
    await APP.montar({ concursos: ['angra-gcm-2026'], avulsas: ['modelo-redacao'] });
    cfg({});
    const cr = APP.cronogramaHoje();
    const mod = cr.linhas.find(l => l.m === 'modelo-redacao');
    t.ok(mod, 'Modelo de redação está no cronograma');
    t.ok(!mod.porFora, 'não soma por fora');
    t.ok(!APP.MATERIAS['modelo-redacao'].metaPorFora, 'materias.json sem metaPorFora');
    t.ok(APP.cronOrdem().indexOf('modelo-redacao') >= 0, 'está na ordem do modo uma por vez');
    cfg({ modo: 'uma', ordem: ['modelo-redacao'] });
    t.igual(APP.cronogramaHoje().atual, 'modelo-redacao', 'pode ser a primeira da ordem');
  });

  t.grupo('Direito separado');

  t.teste('os cartões de Direito estão nas duas matérias novas, com o mesmo id', async () => {
    await APP.montar({ materias: ['direito-administrativo', 'direito-constitucional'] });
    t.ok(APP.BANCO.filter(q => q.m === 'direito-administrativo').length >= 119, 'nenhum cartão de Administrativo se perdeu');
    t.igual(APP.BANCO.filter(q => q.m === 'direito-constitucional').length, 117);
    t.igual(APP.porId['190a9895a8'] && APP.porId['190a9895a8'].m, 'direito-constitucional', 'princípios fundamentais ficam em Constitucional');
    t.ok(!APP.BANCO.some(q => q.m === 'direito-adm-const'), 'nenhum ficou na matéria antiga');
  });

  t.teste('migração muda só as chaves com o nome da matéria, uma vez', async () => {
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    const v = JSON.stringify(APP.E);
    try {
      APP.E.direitoSeparado = false;
      APP.E.escada = { 'direito-adm-const|Poder de polícia|': 2, 'direito-adm-const|Princípios fundamentais|': 3, 'portugues|Crase|': 1 };
      APP.E.resumosLidos = { 'direito-adm-const|Atos administrativos': '2026-12-01' };
      APP.E.resumosRevisao = {};
      APP.E.diasMateria = { '2026-12-18': { 'direito-adm-const': 10, portugues: 4 } };
      t.ok(APP.migrarDireitoSeparado(), 'muda');
      t.igual(APP.E.escada['direito-administrativo|Poder de polícia|'], 2);
      t.igual(APP.E.escada['direito-constitucional|Princípios fundamentais|'], 3);
      t.igual(APP.E.escada['portugues|Crase|'], 1, 'outra matéria não muda');
      t.ok(!Object.keys(APP.E.escada).some(k => k.startsWith('direito-adm-const')), 'nada com o nome antigo');
      t.igual(APP.E.resumosLidos['direito-administrativo|Atos administrativos'], '2026-12-01');
      const d = APP.E.diasMateria['2026-12-18'];
      t.igual(d['direito-administrativo'] + d['direito-constitucional'], 10, 'a contagem do dia se mantém');
      t.igual(d.portugues, 4);
      t.ok(!APP.migrarDireitoSeparado(), 'segunda vez não faz nada');
    } finally { Object.assign(APP.E, JSON.parse(v)); }
  });
};
