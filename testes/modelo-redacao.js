/* Modelo de redação separado de Redação, como matéria avulsa (19/12). */
module.exports = function (APP, t) {

  t.grupo('modelo de redação avulso');

  t.teste('quem estudava Redação pelo concurso passa a seguir o modelo, uma vez só', async () => {
    const c = APP.CONCURSOS.find(k => k.blocos.some(b => b.materias.includes('redacao')));
    t.ok(c, 'precisa de um concurso com Redação');
    if (!c || !APP.MATERIAS['modelo-redacao']) return;
    await APP.montar({ concursos: [c.id] });
    const v = { a: APP.E.materiasAvulsas, f: APP.E.modeloRedacaoSeparado };
    try {
      APP.E.materiasAvulsas = []; APP.E.modeloRedacaoSeparado = false;
      t.ok(APP.migrarModeloRedacao(), 'muda');
      t.igual(APP.E.materiasAvulsas.join(), 'modelo-redacao', 'passa a seguir a avulsa');
      APP.E.materiasAvulsas = [];
      t.ok(!APP.migrarModeloRedacao(), 'segunda vez não faz nada');
      t.igual(APP.E.materiasAvulsas.length, 0, 'quem tirou depois não ganha de volta');
    } finally { APP.E.materiasAvulsas = v.a; APP.E.modeloRedacaoSeparado = v.f; }
  });

  t.teste('quem não estudava Redação não ganha a avulsa', async () => {
    const c = APP.CONCURSOS.find(k => !k.blocos.some(b => b.materias.includes('redacao')));
    if (!c) return;
    await APP.montar({ concursos: [c.id] });
    const v = { a: APP.E.materiasAvulsas, f: APP.E.modeloRedacaoSeparado };
    try {
      APP.E.materiasAvulsas = []; APP.E.modeloRedacaoSeparado = false;
      t.ok(!APP.migrarModeloRedacao(), 'não muda');
      t.igual(APP.E.materiasAvulsas.length, 0, 'continua sem avulsa');
    } finally { APP.E.materiasAvulsas = v.a; APP.E.modeloRedacaoSeparado = v.f; }
  });

  t.teste('os 32 cartões do modelo estão na matéria nova, com o mesmo id', async () => {
    await APP.montar({ materias: ['redacao', 'modelo-redacao'] });
    const mod = APP.BANCO.filter(q => q.m === 'modelo-redacao');
    t.igual(mod.length, 32, '32 cartões no modelo');
    t.ok(!APP.BANCO.some(q => q.m === 'redacao' && /^Modelo/.test(q.s || '')), 'nenhum ficou em Redação');
    t.ok(APP.porId['f2381546fd'] && APP.porId['f2381546fd'].m === 'modelo-redacao', 'id de exemplo mudou de matéria, não de id');
  });

  t.teste('meta de 53: o modelo soma por cima e as outras matérias não mudam', async () => {
    const c = APP.CONCURSOS.find(k => k.blocos.some(b => b.materias.includes('redacao')));
    if (!c || !APP.MATERIAS['modelo-redacao']) return;
    await APP.montar({ concursos: [c.id] });
    const sem = APP.blocosDaMeta(APP.INSCRITOS).map(b => b.materias[0] + ':' + b.questoes);
    APP.E.materiasAvulsas = ['modelo-redacao'];
    try {
      APP.aplicarFoco(null);
      const com = APP.BLOCOS_META;
      const outras = com.filter(b => b.materias[0] !== 'modelo-redacao').map(b => b.materias[0] + ':' + b.questoes);
      t.igual(outras.join(), sem.join(), 'Português, Direito, GCM e as outras ficam iguais');
      const mod = com.find(b => b.materias[0] === 'modelo-redacao');
      t.ok(mod && mod.questoes > 0 && mod.porFora, 'o modelo tem cota própria, somada');
      t.igual(APP.E.meta, APP.META_DIARIA + mod.questoes, 'meta do dia = 50 + a cota do modelo');
      t.igual(com.reduce((n, b) => n + b.questoes, 0), APP.E.meta, 'a soma das cotas bate com a meta');
      APP.aplicarFoco(c.id);   // estudar só para o GCM (escopo) segue igual
      const foco = APP.BLOCOS_META.find(b => b.materias[0] === 'modelo-redacao');
      t.igual(foco && foco.questoes, mod.questoes, 'no escopo do concurso o modelo mantém a cota');
      t.igual(APP.BLOCOS_META.filter(b => !b.porFora).reduce((n, b) => n + b.questoes, 0), APP.META_DIARIA, 'as outras somam 50');
    } finally { APP.E.materiasAvulsas = []; APP.aplicarFoco(null); }
  });

  t.teste('quem segue só o modelo tem meta 50, e quem não segue não muda', async () => {
    if (!APP.MATERIAS['modelo-redacao']) return;
    await APP.montar({ avulsas: ['modelo-redacao'] });
    t.igual(APP.E.meta, APP.META_DIARIA, 'sozinho, ele fica com a meta inteira');
    const outro = APP.CONCURSOS.find(k => !k.blocos.some(b => b.materias.includes('redacao')));
    await APP.montar({ concursos: [outro.id] });
    t.igual(APP.E.meta, APP.META_DIARIA, 'conta sem o modelo segue em 50');
  });
};
