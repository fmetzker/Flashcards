/* Certo e errado (pedido do Francisco, 25/12): todo cartão novo sai também
   com a versão certo e errado (campo `ce`), e a pessoa escolhe o padrão no
   cadastro ou nos Ajustes, com múltipla escolha como predefinido. Cobra o
   motor.js (CERTO E ERRADO); o sorteio da afirmativa recebe o número para o
   teste não depender do acaso. */
module.exports = function (APP, t) {
  t.grupo('certo e errado');

  const comCE = q => Object.assign({}, q, { ce: [
    { a: 'Afirmativa verdadeira sobre o fato.', v: true, e: 'Certo: é o que diz a fonte.' },
    { a: 'Afirmativa falsa sobre o fato.', v: false, e: 'Errado: a fonte diz o contrário.' },
  ] });

  t.teste('a versão certo e errado tem duas afirmativas, uma certa e uma errada', async () => {
    await APP.montar();
    const q = APP.BANCO[0];
    t.ok(APP.temCertoErrado(comCE(q)), 'uma verdadeira e uma falsa vale');
    t.ok(!APP.temCertoErrado(q), 'cartão sem ce não tem a versão');
    const duasCertas = comCE(q); duasCertas.ce[1] = Object.assign({}, duasCertas.ce[1], { v: true });
    t.ok(!APP.temCertoErrado(duasCertas), 'duas verdadeiras não vale');
    const uma = comCE(q); uma.ce = uma.ce.slice(0, 1);
    t.ok(!APP.temCertoErrado(uma), 'uma afirmativa só não vale');
    const vazia = comCE(q); vazia.ce[0] = Object.assign({}, vazia.ce[0], { a: '  ' });
    t.ok(!APP.temCertoErrado(vazia), 'afirmativa vazia não vale');
  });

  t.teste('múltipla escolha é o predefinido, e cartão sem ce fica nela no certo e errado', async () => {
    await APP.montar();
    const q = APP.BANCO[0], ce = comCE(q);
    delete APP.E.padraoCartao;
    t.igual(APP.padraoCartao(), 'multipla', 'sem escolha nenhuma, múltipla escolha');
    t.ok(!APP.usaCertoErrado(ce), 'no predefinido, nem cartão com ce vira certo e errado');
    t.ok(APP.mudarPadraoCartao('certo-errado'));
    t.ok(typeof APP.E.padraoCartaoEm === 'string', 'guarda quando mudou, para valer o mais novo');
    t.ok(APP.usaCertoErrado(ce), 'no certo e errado, cartão com ce aparece nele');
    t.ok(!APP.usaCertoErrado(q), 'cartão sem ce segue em múltipla escolha');
    t.ok(!APP.mudarPadraoCartao('verdadeiro-falso'), 'padrão desconhecido é recusado');
    t.igual(APP.padraoCartao(), 'certo-errado', 'e não muda o que estava');
    APP.mudarPadraoCartao('multipla');
  });

  t.teste('cada vez sai uma das duas afirmativas, pelo sorteio', async () => {
    await APP.montar();
    const ce = comCE(APP.BANCO[0]);
    const a = APP.afirmativaDoCartao(ce, 0.2), b = APP.afirmativaDoCartao(ce, 0.8);
    t.igual(a.i, 0); t.igual(a.v, true); t.igual(a.a, 'Afirmativa verdadeira sobre o fato.');
    t.igual(b.i, 1); t.igual(b.v, false);
    t.igual(APP.afirmativaDoCartao(APP.BANCO[0], 0.2), null, 'sem ce não há afirmativa');
  });

  t.teste('a contagem dos Ajustes conta só o que a pessoa estuda', async () => {
    await APP.montar();
    const k = APP.CONCURSOS[0];
    await APP.montar({ concursos: [k.id] });
    const dentro = APP.filtroInscricao();
    const antes = APP.contagemCertoErrado();
    t.ok(antes.n > 0, 'o concurso do teste precisa ter questões');
    t.igual(antes.n, APP.BANCO.filter(q => dentro(q)).length);
    const i = APP.BANCO.findIndex(q => dentro(q) && !APP.temCertoErrado(q));
    const orig = APP.BANCO[i];
    APP.BANCO[i] = comCE(orig);
    t.igual(APP.contagemCertoErrado().com, antes.com + 1, 'cartão que ganha ce entra na contagem');
    APP.BANCO[i] = orig;
  });
};
