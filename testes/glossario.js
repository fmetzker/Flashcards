/* Glossário de siglas e leis (19/12): o app completa na hora de mostrar, sem
   mudar o banco nem o id. */
module.exports = function (APP, t) {
  t.grupo('glossário de siglas e leis');
  const ex = (q, m) => APP.exibicao(Object.assign({ id: 'teste' + Math.random(), m: m || 'guarda-municipal', o: [], eo: [], e: '' }, q));

  t.teste('lei ganha esfera, nº, ano e nome na primeira vez, e o banco não muda', async () => {
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    const q = { id: 'x1', m: 'guarda-municipal', q: 'Pela Lei 13.022/2014, o que a guarda faz? E a Lei 13.022/2014 de novo?', o: ['a'], eo: [], e: '' };
    const v = APP.exibicao(q);
    t.igual(v.q, 'Pela Lei federal nº 13.022/2014 (Estatuto Geral das Guardas Municipais), o que a guarda faz? E a Lei 13.022/2014 de novo?');
    t.igual(q.q, 'Pela Lei 13.022/2014, o que a guarda faz? E a Lei 13.022/2014 de novo?', 'o cartão do banco fica igual');
  });

  t.teste('lei entre parênteses depois do nome não repete o nome; sem ano ganha o ano', async () => {
    t.igual(ex({ q: 'Qual a regra do Estatuto do Desarmamento (Lei 10.826/2003)?' }).q, 'Qual a regra do Estatuto do Desarmamento (Lei federal nº 10.826/2003)?');
    t.igual(ex({ q: 'O que diz a Lei 9.605?' }).q, 'O que diz a Lei federal nº 9.605/1998 (Lei de Crimes Ambientais)?');
  });

  t.teste('norma com órgão no nome segue o modelo, e a sigla dentro dele não se repete', async () => {
    t.igual(ex({ q: 'Como a Portaria MJSP 855/2025 define desescalonamento?' }).q,
      'Como a Portaria federal nº 855/2025 do MJSP (Ministério da Justiça e Segurança Pública) define desescalonamento?');
  });

  t.teste('sigla por extenso uma vez; já explicada fica como está; fora das matérias do glossário não muda', async () => {
    t.igual(ex({ q: 'Segundo o CPP, e de novo o CPP?' }).q, 'Segundo o CPP (Código de Processo Penal), e de novo o CPP?');
    t.igual(ex({ q: 'Atendimento Pré-Hospitalar (APH) é o quê?' }, 'direito-constitucional').q, 'Atendimento Pré-Hospitalar (APH) é o quê?');
    t.igual(ex({ q: 'O MS publicou a portaria?' }, 'enfermagem').q, 'O MS publicou a portaria?', 'MS em Enfermagem é outra coisa');
    t.igual(ex({ q: 'Segundo a lei (LGPD), o que é dado?' }, 'informatica').q, 'Segundo a lei (LGPD, Lei Geral de Proteção de Dados Pessoais), o que é dado?');
  });

  t.teste('a primeira vez vale para a questão toda; alternativas nunca mudam', async () => {
    const v = ex({ q: 'O que a CF garante?', o: ['A CF diz X', 'Y'], e: 'Pela CF, X.' });
    t.igual(v.q, 'O que a CF (Constituição Federal) garante?');
    t.igual(v.e, 'Pela CF, X.');
    const w = ex({ q: 'Qual lei trata disso?', o: ['A Lei 13.022/2014', 'A Lei 9.605/1998'], e: 'É a Lei 13.022/2014.' });
    t.igual(w.o[0], 'A Lei 13.022/2014', 'alternativa fica como está');
    t.igual(w.e, 'É a Lei federal nº 13.022/2014 (Estatuto Geral das Guardas Municipais).');
  });

  t.teste('o nome não entra quando entregaria a resposta', async () => {
    const v = ex({ q: 'Qual é o objeto da Lei 4.118/1962?', o: ['Dispõe sobre a política nacional de energia nuclear e cria a Comissão Nacional de Energia Nuclear', 'Outra coisa'] });
    t.igual(v.q, 'Qual é o objeto da Lei federal nº 4.118/1962?');
  });

  t.teste('toda norma do glossário tem ano, e as de lei têm esfera e nome', async () => {
    const g = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'banco', 'glossario.json'), 'utf8'));
    Object.entries(g.normas).forEach(([k, n]) => {
      t.ok(Number.isInteger(n.ano), k + ' sem ano');
      if (!n.modelo && !/^Emenda/.test(k)) t.ok(n.esfera && n.nome, k + ' sem esfera ou nome');
    });
  });
};
