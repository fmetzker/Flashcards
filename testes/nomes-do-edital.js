/* Nome da matéria como o edital chama (pedido do Francisco, 27/12): "Deixe o
   nome das matérias iguais. Pode deixar os direitos separados" e "O especifico
   pode manter como está". concursos[].nomes troca só o nome que a pessoa vê;
   id, progresso, ordem e filas continuam os do arquivo. */
module.exports = function (APP, t) {

  const nome = m => APP.MATERIAS[m].nome;
  const DO_EDITAL = {
    'matematica': 'Raciocínio Lógico-Matemático',
    'direito-administrativo': 'Noções de Direito Administrativo',
    'direito-constitucional': 'Noções de Direito Constitucional',
    'informatica': 'Noções de Informática',
  };

  t.grupo('nomes do edital');

  t.teste('só a GCM: as matérias têm o nome do item 14.1, os Específicos ficam como estão', async () => {
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    Object.keys(DO_EDITAL).forEach(m => t.igual(nome(m), DO_EDITAL[m], m));
    t.igual(nome('portugues'), 'Língua Portuguesa');
    t.igual(nome('guarda-municipal'), 'Guarda Civil Municipal de Angra dos Reis');
    t.igual(nome('redacao'), 'Redação');
    t.ok(APP.BANCO.some(q => q.m === 'matematica'), 'o id da matéria não muda');
    t.ok(!APP.BANCO.some(q => q.m === 'Raciocínio Lógico-Matemático'));
  });

  t.teste('quem não segue a GCM vê o nome do banco', async () => {
    await APP.montar({ concursos: ['prf'] });
    t.igual(nome('matematica'), 'Matemática');
    t.igual(nome('informatica'), 'Informática');
    t.igual(nome('direito-administrativo'), 'Direito Administrativo');
    await APP.montar({ concursos: ['caaq-cdm'] });
    t.igual(nome('matematica'), 'Matemática');
  });

  t.teste('GCM com outro curso: vale o nome do curso com a prova mais próxima', async () => {
    await APP.montar({ concursos: ['angra-gcm-2026', 'caaq-cdm'] });
    t.igual(nome('matematica'), 'Raciocínio Lógico-Matemático');
    await APP.montar({ concursos: ['angra-gcm-2026', 'prf'] });
    t.igual(nome('informatica'), 'Noções de Informática');
  });

  t.teste('ao sair da GCM o nome volta ao do banco', async () => {
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    t.igual(nome('matematica'), 'Raciocínio Lógico-Matemático');
    await APP.montar({ concursos: ['prf'] });
    t.igual(nome('matematica'), 'Matemática');
  });

  t.teste('os nomes não se repetem entre as matérias que a pessoa vê', async () => {
    await APP.montar({ concursos: ['angra-gcm-2026', 'prf'] });
    const vistos = APP.materiasInscritas().map(nome);
    t.igual(new Set(vistos).size, vistos.length);
  });
};
