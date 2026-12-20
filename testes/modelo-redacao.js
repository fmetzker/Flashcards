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

  t.teste('os 32 cartões da separação estão na matéria nova, com o mesmo id', async () => {
    await APP.montar({ materias: ['redacao', 'modelo-redacao'] });
    const mod = APP.BANCO.filter(q => q.m === 'modelo-redacao');
    t.ok(mod.length >= 32, 'os 32 da separação seguem no modelo (cartões novos somam por cima)');
    t.ok(!APP.BANCO.some(q => q.m === 'redacao' && /^Modelo/.test(q.s || '')), 'nenhum ficou em Redação');
    t.ok(APP.porId['f2381546fd'] && APP.porId['f2381546fd'].m === 'modelo-redacao', 'id de exemplo mudou de matéria, não de id');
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
