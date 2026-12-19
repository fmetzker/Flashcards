/* Acesso por pessoa (pedido do Francisco, 19/12): a conta só vê e só segue
   os concursos e matérias que o administrador liberou. Cobra receberAcesso()
   e o corte de concursosLiberados()/materiasLiberadas(), no motor.js. */
module.exports = function (APP, t) {

  t.grupo('acesso por pessoa');

  const antes = () => ({ c: APP.E.concursos, a: APP.E.materiasAvulsas, x: APP.E.acessos });
  const volta = v => { APP.E.concursos = v.c; APP.E.materiasAvulsas = v.a; APP.E.acessos = v.x; };

  t.teste('sem lista (administrador, offline.html, conta antiga) não corta nada', async () => {
    await APP.montar();
    t.igual(APP.concursosLiberados(null).length, APP.CONCURSOS.length, 'todos os concursos');
    t.igual(APP.materiasLiberadas(null).length, APP.ORDEM_MATERIAS.length, 'todas as matérias');
  });

  t.teste('com lista, a tela só oferece o que foi liberado', async () => {
    await APP.montar();
    const k = APP.CONCURSOS[0], m = APP.ORDEM_MATERIAS[0];
    const ac = { concursos: [k.id], materias: [m] };
    t.igual(APP.concursosLiberados(ac).map(c => c.id).join(), k.id, 'só o concurso liberado');
    t.igual(APP.materiasLiberadas(ac).join(), m, 'só a matéria liberada');
    t.igual(APP.concursosLiberados({ concursos: [], materias: [] }).length, 0, 'lista vazia não mostra nada');
  });

  t.teste('primeira lista: quem não seguia nada passa a seguir tudo o que tem liberado', async () => {
    await APP.montar();
    const v = antes();
    try {
      const k = APP.CONCURSOS[0].id, m = APP.ORDEM_MATERIAS[0];
      APP.E.concursos = []; APP.E.materiasAvulsas = []; APP.E.acessos = null;
      const mudou = APP.receberAcesso({ concursos: [k, 'nao-existe'], materias: [m] });
      t.ok(mudou, 'avisa que mudou');
      t.igual(APP.E.concursos.join(), k, 'concurso liberado entra; id que não existe não');
      t.igual(APP.E.materiasAvulsas.join(), m, 'matéria liberada entra como avulsa');
    } finally { volta(v); }
  });

  t.teste('primeira lista: quem já seguia algo só perde o que não está liberado', async () => {
    await APP.montar();
    const v = antes();
    try {
      const [k1, k2] = APP.CONCURSOS.map(c => c.id);
      const [m1, m2] = APP.ORDEM_MATERIAS;
      APP.E.concursos = [k1, k2]; APP.E.materiasAvulsas = [m1]; APP.E.acessos = null;
      APP.E.escopoEstudo = k2;
      APP.receberAcesso({ concursos: [k1], materias: [m1, m2] });
      t.igual(APP.E.concursos.join(), k1, 'o concurso não liberado sai');
      t.igual(APP.E.materiasAvulsas.join(), m1, 'a matéria liberada que ela não seguia não entra sozinha');
      t.igual(APP.E.escopoEstudo, null, 'escopo que apontava para o concurso tirado volta para todos');
    } finally { volta(v); APP.E.escopoEstudo = null; }
  });

  t.teste('liberado depois entra já seguido; o que ela desmarcou fica desmarcado', async () => {
    await APP.montar();
    const v = antes();
    try {
      const [k1, k2] = APP.CONCURSOS.map(c => c.id);
      const [m1] = APP.ORDEM_MATERIAS;
      // tinha k1 e m1 liberados, e desmarcou m1 em Ajustes
      APP.E.acessos = { concursos: [k1], materias: [m1] };
      APP.E.concursos = [k1]; APP.E.materiasAvulsas = [];
      const mudou = APP.receberAcesso({ concursos: [k1, k2], materias: [m1] });
      t.ok(mudou, 'avisa que mudou');
      t.igual(APP.E.concursos.join(), [k1, k2].join(), 'k2, liberado agora, entra seguido');
      t.igual(APP.E.materiasAvulsas.length, 0, 'm1 não volta: ela tirou de propósito');
      t.ok(!APP.receberAcesso({ concursos: [k1, k2], materias: [m1] }), 'mesma lista de novo não muda nada');
    } finally { volta(v); }
  });

  t.teste('tirar o acesso não apaga o progresso dos cartões', async () => {
    await APP.montar();
    const v = antes(), cartoes = APP.E.cartoes;
    try {
      const k = APP.CONCURSOS[0].id;
      APP.E.cartoes = { abc1234567: { caixa: 5, prox: '2027-01-01', acertos: 4, erros: 0 } };
      APP.E.acessos = { concursos: [k], materias: [] };
      APP.E.concursos = [k]; APP.E.materiasAvulsas = [];
      APP.receberAcesso({ concursos: [], materias: [] });
      t.igual(APP.E.concursos.length, 0, 'concurso tirado sai do que ela segue');
      t.igual(APP.E.cartoes.abc1234567.caixa, 5, 'o cartão continua na caixa 5');
    } finally { volta(v); APP.E.cartoes = cartoes; }
  });
};
