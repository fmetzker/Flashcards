/* Matérias do curso (pedido do Francisco, 27/12): "Não tem como deixar uma
   questão vinculada a um tópico e a matéria ser apenas o conjunto de tópicos
   ordenados? Assim seria possível sempre deixar as matérias do jeito que fala
   no edital, mas cobrando apenas o que o edital pede", "Faça com muito
   cuidado" e "Não deixa quem já estuda perder o progresso". A PRF monta as
   disciplinas do edital com tópicos do arquivo guarda-municipal, que a GCM
   segue usando inteiro. Cobra registrarMateriasDosCursos, atribuirMaterias,
   a fila da matéria do curso e as chaves pelo arquivo. */
module.exports = function (APP, t) {

  const DA_PRF = ['legislacao-transito', 'direito-penal', 'direito-processual-penal', 'legislacao-especial', 'direitos-humanos', 'etica-cidadania', 'geopolitica', 'informatica-prf', 'fisica-prf', 'direito-administrativo-prf', 'direito-constitucional-prf'];
  const conc = id => APP.CONCURSOS.find(c => c.id === id);
  /* os 243 cartões que a PRF cobrava pelo bloco antigo (recorte de
     guarda-municipal), contados pelo recorte dos blocos novos, mais os 2 de
     homicídio culposo (art. 121, §§ 4º e 5º) que entraram em 28/12 */
  const recortePrf = () => {
    const ids = new Set();
    conc('prf').blocos.forEach(b => b.materias.forEach(m => {
      if (DA_PRF.indexOf(m) < 0) return;
      APP.BANCO.filter(q => q.m === m && APP.noEscopo(b.topicos, q)).forEach(q => ids.add(q.id));
    }));
    return ids;
  };

  t.grupo('matérias do curso');

  t.teste('a PRF declara as matérias do edital e não usa a matéria da GCM direto', async () => {
    await APP.montar();
    const prf = conc('prf');
    t.igual((prf.materias || []).map(m => m.id).join(), DA_PRF.join());
    t.ok(!prf.blocos.some(b => b.materias.indexOf('guarda-municipal') >= 0), 'nenhum bloco com guarda-municipal');
    DA_PRF.forEach(m => t.ok(APP.ehMateriaDoCurso(m), m + ' registrada'));
    t.igual(APP.MATERIAS['direito-penal'].nome, 'Direito Penal');
    t.igual(APP.arquivosDe('direito-penal').join(), (conc('prf').materias.find(m => m.id === 'direito-penal').de).join());
    t.igual(APP.arquivosDe('portugues').join(), 'portugues');
  });

  t.teste('só a PRF: os cartões contam nas matérias do edital, os antigos mais os novos dos mesmos tópicos', async () => {
    await APP.montar({ concursos: ['prf'] });
    t.ok(!APP.BANCO.some(q => q.m === 'guarda-municipal'), 'nada fica na matéria da GCM');
    t.ok(APP.BANCO.filter(q => q.arq === 'guarda-municipal').every(q => DA_PRF.indexOf(q.m) >= 0), 'todo cartão do arquivo que entrou está numa matéria da PRF');
    t.igual(APP.BANCO.filter(q => DA_PRF.indexOf(q.m) >= 0).length, 1040, 'os cartões dos tópicos da PRF');
    t.igual(recortePrf().size, 943, 'o recorte dos blocos da PRF');
    t.igual(APP.porId['535a5348dd'], undefined, 'Estatuto Geral das Guardas, que a PRF não cobra, fica de fora');
    t.igual(APP.porId['b882e6b4b3'].m, 'legislacao-transito');
    t.igual(APP.porId['b882e6b4b3'].arq, 'guarda-municipal');
    t.ok(APP.arquivosInscritos().indexOf('guarda-municipal') >= 0, 'o Painel continua recebendo o arquivo');
    const cr = APP.cronogramaHoje();
    DA_PRF.forEach(m => t.ok(cr.linhas.some(l => l.m === m), m + ' no cronograma'));
  });

  t.teste('só a GCM: nada muda, a matéria dela tem o arquivo inteiro', async () => {
    await APP.montar({ concursos: ['angra-gcm-2026'] });
    const n = APP.BANCO.filter(q => q.arq === 'guarda-municipal').length;
    t.ok(n >= 437, 'arquivo inteiro carregado');
    t.igual(APP.BANCO.filter(q => q.m === 'guarda-municipal').length, n, 'todos contam na matéria da GCM');
    t.ok(!APP.BANCO.some(q => DA_PRF.indexOf(q.m) >= 0));
  });

  t.teste('GCM e PRF juntas: cada questão uma vez só, na prova futura mais próxima', async () => {
    const gcm = conc('angra-gcm-2026');
    await APP.montar({ concursos: ['angra-gcm-2026', 'prf'] });
    const ids = APP.BANCO.map(q => q.id);
    t.igual(new Set(ids).size, ids.length, 'nenhum cartão duas vezes no banco');
    if (gcm.data >= APP.hoje() && gcm.data < conc('prf').data) {
      t.ok(APP.BANCO.filter(q => q.arq === 'guarda-municipal').every(q => q.m === 'guarda-municipal'), 'a GCM, de prova antes, fica com eles');
      t.ok(!APP.BANCO.some(q => DA_PRF.indexOf(q.m) >= 0 && ['guarda-municipal', 'direito-administrativo', 'direito-constitucional', 'informatica'].indexOf(q.arq) >= 0), 'nenhum cartão que a GCM também tem fica na matéria da PRF');
    }
    /* passada a prova da GCM, a PRF passa a pegar os tópicos dela */
    const data = gcm.data;
    try {
      gcm.data = APP.somarDias(APP.hoje(), -1);
      APP.aplicarFoco(null);
      t.igual(APP.porId['b882e6b4b3'].m, 'legislacao-transito', 'trânsito vai para a PRF');
      t.igual(APP.porId['535a5348dd'].m, 'guarda-municipal', 'o que a PRF não cobra fica na GCM');
    } finally { gcm.data = data; APP.aplicarFoco(null); }
  });

  t.teste('a fila da matéria do curso é a ordem da lista', async () => {
    await APP.montar({ concursos: ['prf'] });
    const def = conc('prf').materias.find(m => m.id === 'direito-penal');
    t.igual(APP.REQUISITOS['direito-penal|' + def.topicos[1]].join(), def.topicos[0]);
    t.igual(APP.REQUISITOS['direito-penal|' + def.topicos[0]], undefined, 'o primeiro abre logo');
  });

  t.teste('escada e resumos ficam pela chave do arquivo: trocar de curso não perde nada', async () => {
    await APP.montar({ concursos: ['prf'] });
    const q = APP.porId['b882e6b4b3'];
    t.igual(APP.chaveEscada(q), 'guarda-municipal|' + q.t + '|' + (q.s || ''));
    t.igual(APP.chaveResumo('direito-penal', 'Fato típico'), 'guarda-municipal|Fato típico');
    t.igual(APP.chaveResumo('portugues', 'Crase'), 'portugues|Crase');
  });

  t.teste('ordem gravada com a matéria da GCM põe as da PRF logo depois', async () => {
    await APP.montar({ concursos: ['prf'] });
    const ordem = ['guarda-municipal', 'redacao'], lista = ['redacao', 'direito-penal', 'legislacao-transito', 'portugues'];
    const ord = lista.slice().sort((a, b) => APP.posNaOrdem(ordem, lista, a) - APP.posNaOrdem(ordem, lista, b));
    t.igual(ord.join(), 'direito-penal,legislacao-transito,redacao,portugues');
  });

  t.teste('matéria do curso que entra já vista não dá aviso velho', async () => {
    await APP.montar({ concursos: ['prf'] });
    const v = JSON.stringify(APP.E.cartoes);
    try {
      APP.BANCO.filter(q => q.m === 'legislacao-transito').forEach(q => { APP.E.cartoes[q.id] = { caixa: 2, acertos: 1, erros: 0, prox: APP.somarDias(APP.hoje(), 3) }; });
      APP.E.materiasVistas = []; APP.E.materiasDoCursoNoPlano = []; APP.E.cronDia = null; APP.limparCacheCronograma();
      t.igual(APP.materiasVistasNovas().length, 0, 'sem aviso');
      t.ok(APP.E.materiasVistas.indexOf('legislacao-transito') >= 0, 'anotada como vista');
    } finally { APP.E.cartoes = JSON.parse(v); APP.E.materiasVistas = null; }
  });
};
