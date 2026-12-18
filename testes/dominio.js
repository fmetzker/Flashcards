/* Domínio por matéria (Estatísticas) — dominioDe(), motor.js. Pedido do
   Francisco, 18/12: a matéria inteira entra na conta, vista ou não. */
module.exports = function (APP, t) {
  t.grupo('dominio');

  const qs = ids => ids.map(id => ({ id }));
  const cartao = caixa => ({ caixa, acertos: 1, erros: 0, prox: APP.hoje() });

  t.teste('não visto e caixa 1 valem 0; caixa 8 vale 100%', () => {
    APP.E.cartoes = { a: cartao(1), b: cartao(8) };
    t.igual(APP.dominioDe(qs(['a'])).pct, 0, 'caixa 1');
    t.igual(APP.dominioDe(qs(['nunca'])).pct, 0, 'não visto');
    t.igual(APP.dominioDe(qs(['b'])).pct, 100, 'caixa 8');
  });

  t.teste('as caixas do meio sobem em degraus iguais', () => {
    APP.E.cartoes = { a: cartao(2), b: cartao(5) };
    t.igual(Math.round(APP.dominioDe(qs(['a'])).pct), 14, 'caixa 2');
    t.igual(Math.round(APP.dominioDe(qs(['b'])).pct), 57, 'caixa 5');
  });

  t.teste('a média conta a matéria inteira, incluindo o que nunca apareceu', () => {
    /* um cartão na caixa 8 e três nunca vistos: 25%, não 100% */
    APP.E.cartoes = { a: cartao(8) };
    const d = APP.dominioDe(qs(['a', 'x', 'y', 'z']));
    t.igual(d.pct, 25);
    t.igual([d.n, d.dominados, d.andamento, d.naoVistos], [4, 1, 0, 3]);
  });

  t.teste('dominado é caixa 5 ou mais; abaixo disso, já visto, é andamento', () => {
    APP.E.cartoes = { a: cartao(4), b: cartao(APP.CAIXA_DOMINADO), c: cartao(1) };
    t.igual(APP.CAIXA_DOMINADO, 5);
    const d = APP.dominioDe(qs(['a', 'b', 'c', 'n']));
    t.igual([d.dominados, d.andamento, d.naoVistos], [1, 2, 1]);
  });

  t.teste('conjunto vazio não divide por zero', () => {
    APP.E.cartoes = {};
    t.igual(APP.dominioDe([]).pct, 0);
  });
};
