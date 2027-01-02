#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Verifica a integridade do banco de questões e mede os vieses estatísticos.

Uso:  python3 validar.py
      python3 validar.py --rascunho rascunho.json
      python3 validar.py --patches explicacoes.json

Sai com código 1 se encontrar erro que impeça a publicação.

--rascunho avalia cartões candidatos COMO SE já estivessem no banco, sem
gravar nada. É o que permite descobrir viés, formatação proibida, id duplicado
ou fonte faltando antes de a questão existir — em vez de gravar, reprovar e
desfazer à mão. Quem grava é o incorporar-rascunho.ps1, e só depois disto
passar limpo. Exige também o campo 'eo' presente em toda questão (posição
vazia é válida — nem todo distrator merece nota, ver PADRAO-DOS-CARTOES.md
§1.4.1 — mas o campo em si precisa existir): não retroage sobre o banco já
gravado, só sobre cartão NOVO passando por aqui.

--patches aplica 'eo' (explicação por alternativa) em memória sobre cartão
que JÁ EXISTE no banco, casando por id, sem gravar nada — mesma ideia do
--rascunho, mas para editar em vez de acrescentar. Quem grava é o
explicar-alternativas.ps1, e só depois disto passar limpo.
"""
import json, re, subprocess, sys, tempfile, os, collections, hashlib

RAIZ = os.path.dirname(os.path.abspath(__file__))
HTML = os.path.join(RAIZ, 'index.html')
MOTOR = os.path.join(RAIZ, 'motor.js')
SW = os.path.join(RAIZ, 'sw.js')
BANCO_DIR = os.path.join(RAIZ, 'banco')
CONCURSOS = os.path.join(RAIZ, 'concursos.json')

erros, avisos = [], []
# Material didático nomeado no enunciado (PADRAO-DOS-CARTOES.md §1.9.5). O
# auditar-banco.py usa a mesma expressão para medir o banco antigo.
MATERIAL_NO_ENUNCIADO = re.compile(r'\bapostila\b|\bFranchi\b|\bSENAI\b', re.I)
materias = []          # [{id, nome}] na ordem de exibição
nome_materia = {}      # id -> nome


def id_questao(enunciado):
    """Id estável da questão: SHA-1 do enunciado, truncado em 10 hexadecimais.
    Precisa dar o mesmo resultado aqui, no validar.ps1 e no reescrever-questoes.ps1."""
    return hashlib.sha1(enunciado.encode('utf-8')).hexdigest()[:10]


def materias_ativas():
    """Matérias que algum concurso de concursos.json referencia em blocos[].materias,
    MAIS as marcadas "avulsa": true em banco/materias.json.

    As duas são "alguém consegue estudar hoje", só que por caminhos diferentes:
    a união das matérias dos concursos inscritos carrega o banco de quem segue
    algum concurso; `avulsa` é o mesmo carregamento para quem NÃO segue nenhum
    — E.materiasAvulsas no app, ver CLAUDE.md "Matéria, tópico e subtópico".
    A UI de matéria avulsa lista TODAS as matérias de materias.json (qualquer
    uma pode ser seguida avulsa), mas isso sozinho não bastaria pra abrir a
    porta de ESCREVER cartão novo — sem o flag, "ativa" viraria todo mundo, e
    a regra 12 perderia sentido. `avulsa: true` é o oposto: uma declaração
    explícita de que ALGUÉM VAI estudar aquela matéria por conta própria,
    agora, sem concurso — não uma possibilidade genérica que qualquer matéria
    do arquivo já tem.

    Matéria fora das duas listas continua no repositório de propósito (regra
    12 do CLAUDE.md) — o que não se faz é ESCREVER cartão novo para ela,
    porque ninguém a estuda hoje."""
    ativas = set()
    if os.path.exists(CONCURSOS):
        cfg = json.load(open(CONCURSOS, encoding='utf-8'))
        ativas |= {mid for c in cfg.get('concursos', [])
                   for bl in c.get('blocos', [])
                   for mid in bl.get('materias', [])}
        # matéria de curso (concursos[].materias) tira cartões de arquivos do
        # banco: são esses arquivos que alguém estuda, e onde se escreve
        for c in cfg.get('concursos', []):
            usados = {mid for bl in c.get('blocos', []) for mid in bl.get('materias', [])}
            for mc in c.get('materias', []) or []:
                if mc.get('id') in usados:
                    ativas |= set(mc.get('de') or [])
    caminho = os.path.join(BANCO_DIR, 'materias.json')
    if os.path.exists(caminho):
        mats = json.load(open(caminho, encoding='utf-8'))
        ativas |= {m['id'] for m in mats if m.get('avulsa')}
        # guardada (28/12): fora do app, mesmo que algo ainda a cite
        ativas -= {m['id'] for m in mats if m.get('guardada')}
    return ativas


def carrega_banco():
    """Lê o banco: um arquivo por matéria, listadas em banco/materias.json.
    Desde a Fase 0 ele não vive mais no HTML; desde a Fase 1 é por matéria."""
    global materias, nome_materia
    fonte = open(HTML, encoding='utf-8').read()

    caminho = os.path.join(BANCO_DIR, 'materias.json')
    if not os.path.exists(caminho):
        erros.append("banco/materias.json ausente")
        return None, fonte
    materias = json.load(open(caminho, encoding='utf-8'))
    nome_materia = {m['id']: m['nome'] for m in materias}

    # Matéria guardada (pedido do Francisco, 28/12: "Exclua as matérias de
    # redação e modelo de redação"): o app nem lê a entrada, então nenhum curso
    # pode usar o arquivo e ela não pode ser avulsa ao mesmo tempo.
    guardadas = {m['id'] for m in materias if m.get('guardada')}
    for m in materias:
        if m.get('guardada') and m.get('avulsa'):
            erros.append(f"materias.json: '{m['id']}' está guardada e avulsa ao mesmo tempo")
    if guardadas and os.path.exists(CONCURSOS):
        for c in json.load(open(CONCURSOS, encoding='utf-8')).get('concursos', []):
            usados = {mid for bl in c.get('blocos', []) for mid in bl.get('materias', [])}
            usados |= {a for mc in (c.get('materias') or []) for a in (mc.get('de') or [])}
            for mid in sorted(usados & guardadas):
                erros.append(f"concurso [{c.get('id')}]: usa a matéria guardada '{mid}' "
                             f"(guardada em materias.json tira a matéria do app)")

    B = []
    for m in materias:
        caminho = os.path.join(BANCO_DIR, m['id'] + '.json')
        if not os.path.exists(caminho):
            erros.append(f"arquivo ausente: banco/{m['id']}.json")
            continue
        try:
            qs = json.load(open(caminho, encoding='utf-8'))
        except Exception as e:
            erros.append(f"banco/{m['id']}.json ilegível: {e}")
            continue
        for q in qs:
            if q.get('m') != m['id']:
                erros.append(f"[{q.get('id')}] está em banco/{m['id']}.json mas diz pertencer a '{q.get('m')}'")
        B.extend(qs)

    # arquivo de matéria que não está no materias.json passaria despercebido
    for nome in sorted(os.listdir(BANCO_DIR)):
        base = os.path.splitext(nome)[0]
        if not nome.endswith('.json') or base in ('materias', 'indice-legado', 'reescritas', 'topicos', 'requisitos', 'glossario', 'versao'):
            continue
        if base not in nome_materia:
            erros.append(f"banco/{nome} não corresponde a nenhuma matéria de materias.json")

    if erros or not B:
        return None, fonte
    return B, fonte


def valida_materias_dos_cursos(B, cfg):
    """MODELO DAS MATÉRIAS (pedido do Francisco, 27/12/2026: "Crie regras para
    aplicar sempre esse modelo"; ver CLAUDE.md, "Matérias do curso").

    A questão pertence a um TÓPICO (e a um subtópico, quando há) e mora num
    arquivo do banco. O nome do tópico não se repete no banco inteiro: é ele que
    liga a questão às matérias dos cursos. Um curso pode montar as matérias do
    edital dele em concursos[].materias como lista ORDENADA de tópicos
    ("Tópico" ou "Tópico|Subtópico") tirados de arquivos do banco; a ordem é a
    fila de ensino. Curso novo reaproveita tópico que já existe: não copia
    questão (o id se repetiria) e não usa direto o arquivo que é próprio de
    outro curso (`exclusivaDe` em materias.json).

    Devolve {concurso: {matéria do curso: [cartões]}}."""
    r = {}
    # 1. tópico com o mesmo nome em dois arquivos: a matéria do curso não
    # saberia de qual é, e a escada e os resumos (pela chave do arquivo) se
    # misturariam
    arq_do_topico = {}
    for q in B:
        arq_do_topico.setdefault(q['t'], set()).add(q['m'])
    for t, arqs in sorted(arq_do_topico.items()):
        if len(arqs) > 1:
            erros.append(f"tópico '{t}' existe em mais de um arquivo do banco ({', '.join(sorted(arqs))}): "
                         "o nome do tópico não pode se repetir — dê a cada um um nome próprio")
    exclusiva = {m['id']: m.get('exclusivaDe') for m in materias if m.get('exclusivaDe')}
    ids_vistos = {}
    for c in cfg.get('concursos', []):
        rot = c.get('id', '(sem id)')
        r[rot] = {}
        de_curso = {}
        for mc in c.get('materias', []) or []:
            mid = mc.get('id')
            onde = f"concurso [{rot}], matéria do curso '{mid}'"
            if not mid or not mc.get('nome'):
                erros.append(f"concurso [{rot}]: matéria do curso sem id ou nome")
                continue
            if mid in nome_materia:
                erros.append(f"{onde}: o id já é de um arquivo do banco (materias.json) — use outro")
                continue
            if mid in ids_vistos:
                erros.append(f"{onde}: id repetido (também em [{ids_vistos[mid]}]) — cada matéria de curso tem id próprio")
                continue
            ids_vistos[mid] = rot
            de = mc.get('de') or []
            if not de:
                erros.append(f"{onde}: sem 'de' (de quais arquivos do banco vêm os tópicos)")
            for a in de:
                if a not in nome_materia:
                    erros.append(f"{onde}: arquivo '{a}' de 'de' não existe em materias.json")
            ts = mc.get('topicos') or []
            if not ts:
                erros.append(f"{onde}: lista de tópicos vazia")
            if len(set(ts)) != len(ts):
                erros.append(f"{onde}: tópico repetido na lista")
            dos_arquivos = [q for q in B if q['m'] in de]
            existentes = {q['t'] for q in dos_arquivos} | {f"{q['t']}|{q['s']}" for q in dos_arquivos if q.get('s')}
            for t in ts:
                if t.startswith('#'):
                    erros.append(f"{onde}: '{t}' — a lista é de tópicos e subtópicos; questão solta vai no "
                                 "recorte do bloco ('topicos' do bloco)")
                elif t not in existentes:
                    erros.append(f"{onde}: tópico/subtópico '{t}' não existe nos arquivos de 'de'")
                elif '|' in t and t.split('|')[0] in ts:
                    avisos.append(f"{onde}: '{t}' é redundante — o tópico inteiro já está na lista")
            cs = [q for q in dos_arquivos if q['t'] in ts or (q.get('s') and f"{q['t']}|{q['s']}" in ts)]
            r[rot][mid] = cs
            de_curso[mid] = {q['id'] for q in cs}
        # 2. no mesmo curso, uma questão fica numa matéria só
        usadas = [mid for bl in c.get('blocos', []) for mid in bl.get('materias', [])]
        dono = {}
        for mid in usadas:
            ids = de_curso.get(mid) or {q['id'] for q in B if q['m'] == mid}
            for i in ids:
                if i in dono and dono[i] != mid:
                    erros.append(f"concurso [{rot}]: a questão [{i}] está em duas matérias do curso "
                                 f"('{dono[i]}' e '{mid}') — tire o tópico de uma das listas")
                    break
                dono[i] = mid
        for mid in de_curso:
            if mid not in usadas:
                avisos.append(f"concurso [{rot}]: matéria do curso '{mid}' não está em nenhum bloco")
        # 3. arquivo próprio de outro curso não entra direto num bloco: monte a
        # matéria do curso com os tópicos dele
        for mid in usadas:
            if mid in exclusiva and exclusiva[mid] != rot:
                erros.append(f"concurso [{rot}]: usa direto '{mid}', que é a matéria própria de "
                             f"[{exclusiva[mid]}] (exclusivaDe em materias.json) — monte uma matéria do curso "
                             "em 'materias' com os tópicos que este edital pede")
        # 4. nome do edital para um arquivo usado inteiro (concursos[].nomes):
        # só o nome muda; o arquivo tem de estar num bloco deste curso e o nome
        # não pode ser o de outra matéria (MATERIAS[m].nome é sempre único)
        outros_nomes = {}
        for m in materias:
            outros_nomes[m.get('nome')] = m['id']
        for c2 in cfg.get('concursos', []):
            for mc in c2.get('materias', []) or []:
                outros_nomes[mc.get('nome')] = mc.get('id')
        for a, nm in (c.get('nomes') or {}).items():
            onde = f"concurso [{rot}], nomes['{a}']"
            if a not in nome_materia:
                erros.append(f"{onde}: '{a}' não é arquivo de materias.json")
            elif a not in usadas:
                erros.append(f"{onde}: '{a}' não está em nenhum bloco deste curso")
            if not isinstance(nm, str) or not nm.strip():
                erros.append(f"{onde}: nome vazio")
            elif nm in outros_nomes and outros_nomes[nm] != a:
                erros.append(f"{onde}: o nome '{nm}' já é de '{outros_nomes[nm]}' — o nome da matéria não pode se repetir")
    return r


def valida_concursos(B):
    """O concurso é uma receita: composição da prova e regra de aprovação.
    A questão pertence a uma matéria, nunca a um concurso."""
    if not os.path.exists(CONCURSOS):
        erros.append("concursos.json ausente — o app não tem como saber data, "
                     "composição nem regra de aprovação")
        return
    cfg = json.load(open(CONCURSOS, encoding='utf-8'))
    if not cfg.get('concursos'):
        erros.append("concursos.json não tem nenhum concurso")
        return
    por_materia = collections.Counter(q['m'] for q in B)
    cartoes_de = valida_materias_dos_cursos(B, cfg)
    for c in cfg['concursos']:
        rot = c.get('id', '(sem id)')
        # cartões de cada matéria do bloco: o arquivo inteiro, ou, na matéria do
        # curso, os tópicos da lista dela (MODELO: questão no tópico, matéria
        # do curso = lista ordenada de tópicos)
        doc = cartoes_de.get(rot, {})
        def cartoes(mid):
            return doc[mid] if mid in doc else [q for q in B if q['m'] == mid]
        def existe(mid):
            return mid in nome_materia or mid in doc
        for campo in ('id', 'cargo', 'data', 'blocos', 'aprovacao'):
            if campo not in c:
                erros.append(f"concurso [{rot}]: campo '{campo}' ausente")
        if not re.match(r'^\d{4}-\d{2}-\d{2}$', c.get('data', '')):
            erros.append(f"concurso [{rot}]: data '{c.get('data')}' fora do formato AAAA-MM-DD")
        usadas = set()
        for bl in c.get('blocos', []):
            # Bloco `discursiva` (prova de redação): não tem questão para
            # sortear nem nota a somar no simulado. Entra na meta com o peso
            # do menor bloco objetivo (blocosDaMeta, motor.js). Campo de prova
            # objetiva nele seria número que o edital não dá (regra 11).
            if bl.get('discursiva'):
                if not all(k in bl for k in ('id', 'nome')) or not bl.get('materias'):
                    erros.append(f"concurso [{rot}]: bloco discursivo incompleto (precisa de id, nome e materias)")
                for k in ('questoes', 'pontos', 'topicos', 'topicosSimulado'):
                    if k in bl:
                        erros.append(f"concurso [{rot}], bloco '{bl.get('id')}': bloco discursivo "
                                     f"não leva '{k}' — não tem questão objetiva")
                # notaMaxima: a nota da redação no edital (no GCM, 0 a 30, item
                # 15.4). Só serve ao peso do cronograma (cronPesada, motor.js).
                if 'notaMaxima' in bl and not (isinstance(bl['notaMaxima'], (int, float))
                                               and not isinstance(bl['notaMaxima'], bool) and bl['notaMaxima'] > 0):
                    erros.append(f"concurso [{rot}], bloco '{bl.get('id')}': 'notaMaxima' precisa ser número maior que zero")
                if not any(b.get('questoes', 0) > 0 for b in c.get('blocos', [])):
                    erros.append(f"concurso [{rot}]: bloco discursivo sem nenhum bloco objetivo "
                                 "para lhe dar o peso")
                for mid in bl.get('materias', []):
                    if not existe(mid):
                        erros.append(f"concurso [{rot}], bloco '{bl.get('id')}': matéria inexistente '{mid}'")
                    elif mid in usadas:
                        erros.append(f"concurso [{rot}]: matéria '{mid}' aparece em mais de um bloco")
                    usadas.add(mid)
                continue
            if not all(k in bl for k in ('id', 'nome', 'questoes')):
                erros.append(f"concurso [{rot}]: bloco incompleto (precisa de id, nome e questoes)")
                continue
            disp = 0
            for mid in bl.get('materias', []):
                if not existe(mid):
                    erros.append(f"concurso [{rot}], bloco '{bl['id']}': matéria inexistente '{mid}'")
                    continue
                if mid in usadas:
                    erros.append(f"concurso [{rot}]: matéria '{mid}' aparece em mais de um bloco")
                usadas.add(mid)
                disp += len(cartoes(mid))
            # Recorte só do simulado (opcional): a prova cobra menos do que é preciso
            # estudar para chegar nela. Grafia errada esvaziaria o simulado em silêncio.
            for t in bl.get('topicosSimulado') or []:
                if t not in {q['t'] for mid in bl.get('materias', []) if existe(mid) for q in cartoes(mid)}:
                    erros.append(f"concurso [{rot}], bloco '{bl['id']}': tópico '{t}' de "
                                 "topicosSimulado não existe no banco das matérias deste bloco")
            # Escopo de tópicos do bloco (opcional): restringe quais tópicos da
            # matéria caem NESTE concurso. Tópico escrito errado aqui não daria
            # erro visível — só sumiria em silêncio da sessão de estudo, que é
            # pior que um erro. Mesma checagem que o validar.ps1 já fazia.
            if bl.get('topicos'):
                do_bloco = [q for mid in bl.get('materias', []) if existe(mid) for q in cartoes(mid)]
                # Cada entrada é um tópico inteiro ("Álgebra"), um subtópico
                # só ("Álgebra|Equações do 2º grau") ou um cartão só ("#<id>")
                # — mesma regra de noEscopo() no motor.js; as duas precisam
                # concordar.
                existentes = {q['t'] for q in do_bloco} |                              {f"{q['t']}|{q['s']}" for q in do_bloco if q.get('s')} |                              {f"#{q['id']}" for q in do_bloco}
                topico_de = {f"#{q['id']}": q['t'] for q in do_bloco}
                for t in bl['topicos']:
                    if t not in existentes:
                        erros.append(f"concurso [{rot}], bloco '{bl['id']}': tópico/subtópico/cartão '{t}' "
                                     "não existe no banco das matérias deste bloco")
                    elif '|' in t and t.split('|')[0] in bl['topicos']:
                        avisos.append(f"concurso [{rot}], bloco '{bl['id']}': '{t}' é redundante "
                                      "— o tópico inteiro já está no escopo")
                    elif t in topico_de and topico_de[t] in bl['topicos']:
                        avisos.append(f"concurso [{rot}], bloco '{bl['id']}': '{t}' é redundante "
                                      "— o tópico inteiro do cartão já está no escopo")
                if len(set(bl['topicos'])) != len(bl['topicos']):
                    erros.append(f"concurso [{rot}], bloco '{bl['id']}': tópico repetido "
                                 "na lista de escopo")
                disp = sum(1 for q in do_bloco if q['t'] in bl['topicos']
                           or (q.get('s') and f"{q['t']}|{q['s']}" in bl['topicos'])
                           or f"#{q['id']}" in bl['topicos'])
                if disp < bl['questoes']:
                    avisos.append(f"concurso [{rot}], bloco '{bl['nome']}': dentro do escopo "
                                  f"declarado há {disp} questões para {bl['questoes']} da prova")
            if disp < bl['questoes']:
                avisos.append(f"concurso [{rot}], bloco '{bl['nome']}': o banco tem {disp} "
                              f"questões para {bl['questoes']} da prova")
        # `pontos` é quanto vale cada questão do bloco (padrão 1): com ele,
        # minimoTotal é contado em pontos, como faz finalizarSimulado()
        for bl in c.get('blocos', []):
            if 'pontos' in bl and not (isinstance(bl['pontos'], (int, float))
                                       and not isinstance(bl['pontos'], bool) and bl['pontos'] > 0):
                erros.append(f"concurso [{rot}], bloco '{bl.get('id')}': 'pontos' precisa ser "
                             "um número positivo (quanto vale cada questão)")
        total = sum(bl.get('questoes', 0) * (bl.get('pontos') or 1) for bl in c.get('blocos', [])
                    if isinstance(bl.get('pontos', 1), (int, float)))
        if c.get('aprovacao', {}).get('minimoTotal', 0) > total:
            erros.append(f"concurso [{rot}]: mínimo para aprovação "
                         f"({c['aprovacao']['minimoTotal']}) é maior que o total da prova ({total})")
    # Uma linha só para o banco inteiro, em vez de uma por concurso repetindo
    # tudo que não cai naquela prova — o que interessa é quem não cai em prova
    # NENHUMA e não é avulsa declarada: é a matéria em que não se escreve
    # cartão novo (regra 12).
    guardadas = [m['id'] for m in materias if m.get('guardada')]
    if guardadas:
        avisos.append("matéria(s) guardada(s), fora do app (materias.json): " +
                      ', '.join(f"{m} ({por_materia[m]} cartões)" for m in guardadas))
    inativas = [m for m in nome_materia if m not in materias_ativas() and m not in guardadas]
    if inativas:
        detalhe = ', '.join(f"{m} ({por_materia[m]} cartões)" for m in inativas)
        avisos.append(f"{len(inativas)} matéria(s) sem concurso ativo nem avulsa declarada, mantidas "
                      f"pela regra 12 — não escrever cartão novo para elas: {detalhe}")


def valida_migracao(B, ids):
    """O mapa índice→id é o que converte o progresso salvo antes da Fase 0."""
    caminho = os.path.join(BANCO_DIR, 'indice-legado.json')
    if not os.path.exists(caminho):
        erros.append("banco/indice-legado.json ausente — o progresso salvo por índice não seria migrado")
        return
    legado = json.load(open(caminho, encoding='utf-8'))
    orfaos = [x for x in legado if x not in ids]
    if orfaos:
        erros.append(f"indice-legado.json aponta para {len(orfaos)} id(s) que não existem mais no banco")
    if len(legado) != len(B):
        avisos.append(f"indice-legado.json tem {len(legado)} ids e o banco tem {len(B)} questões "
                      "(esperado se o banco cresceu depois da Fase 0)")


def valida_topicos(B, materias):
    """A árvore oficial do edital (opcional) precisa apontar para matéria que
    existe, senão vira tópico órfão que nunca aparece na tela. Também avisa
    quando um tópico do registro já tem cartão escrito com nome diferente —
    quase sempre é divergência de grafia, e as duas versões apareceriam
    separadas como se fossem assuntos distintos."""
    caminho = os.path.join(BANCO_DIR, 'topicos.json')
    if not os.path.exists(caminho):
        return
    reg = json.load(open(caminho, encoding='utf-8')).get('materias', {})
    ids_mat = {m['id'] for m in materias}
    for mid, dado in reg.items():
        if mid not in ids_mat:
            erros.append(f"topicos.json: matéria '{mid}' não existe em materias.json")
            continue
        oficiais = dado.get('topicos', [])
        if not oficiais:
            avisos.append(f"topicos.json: matéria '{mid}' está sem nenhum tópico")
        if len(set(oficiais)) != len(oficiais):
            erros.append(f"topicos.json: matéria '{mid}' tem tópico repetido")
        if not dado.get('fonte'):
            erros.append(f"topicos.json: matéria '{mid}' sem 'fonte' — de qual edital veio esta árvore?")
        # tópico que já existe no banco sob outro nome não é erro, mas confunde
        no_banco = {q['t'] for q in B if q.get('m') == mid}
        soltos = no_banco - set(oficiais)
        if soltos:
            avisos.append(f"topicos.json: matéria '{mid}' tem {len(soltos)} tópico(s) no banco "
                          f"fora da árvore do edital: {', '.join(sorted(soltos)[:4])}")


RESUMO_MAX_PALAVRAS = 450


def valida_glossario(B):
    """Glossário de siglas e normas (banco/glossario.json, 19/12): o app
    completa na hora de mostrar. Erro: entrada malformada. Aviso: norma citada
    no banco que não está no glossário (a tela não consegue completar), e
    menções fora do padrão "Lei federal nº 13.022/2014" acima da linha de
    base de 19/12 (563), para o banco não piorar: cartão novo já nasce no
    padrão (PADRAO-DOS-CARTOES, 1.10)."""
    p = os.path.join(BANCO_DIR, 'glossario.json')
    if not os.path.exists(p):
        return
    try:
        g = json.load(open(p, encoding='utf-8'))
    except Exception as e:
        erros.append(f"glossario.json não é JSON válido: {e}")
        return
    for k, v in (g.get('siglas') or {}).items():
        if not isinstance(v, dict) or not v.get('nome'):
            erros.append(f"glossario.json: sigla '{k}' sem nome")
    for k, n in (g.get('normas') or {}).items():
        if not isinstance(n, dict) or not isinstance(n.get('ano'), int):
            erros.append(f"glossario.json: norma '{k}' sem ano")
            continue
        if n.get('modelo'):
            if '{n}' not in n['modelo']:
                erros.append(f"glossario.json: norma '{k}': 'modelo' sem {{n}}")
        elif not k.startswith('Emenda') and (n.get('esfera') not in ('federal', 'estadual', 'municipal') or not n.get('nome')):
            erros.append(f"glossario.json: norma '{k}' sem esfera (federal, estadual ou municipal) ou sem nome")
    rx = re.compile(r'(?:^|[^\wÀ-ÿ-])(Lei|Decreto-Lei|Decreto|Portaria(?: Interministerial)?(?: [A-Z/]+)?|Resolução(?: [A-Z]+)?|Emenda Constitucional)'
                    r'(\s+(?:federal|municipal|estadual))?(\s+(?:n[º°o.]*\s*)?)(\d[\d.]*\d|\d)(/\d{2,4})?')
    faltam, fora_do_padrao = {}, 0
    for q in B:
        textos = [q.get('q', '')] + list(q.get('o', [])) + [q.get('e', '')] + [x for x in (q.get('eo') or []) if isinstance(x, str)]
        for t in textos:
            for m in rx.finditer(t or ''):
                chave = m.group(1) + ' ' + m.group(4)
                if not (m.group(2) and 'nº' in (m.group(3) or '') and m.group(5)):
                    fora_do_padrao += 1
                if chave not in g.get('normas', {}) and not m.group(1).startswith('Resolução') or \
                   (m.group(1).startswith('Resolução ') and chave not in g.get('normas', {})):
                    faltam.setdefault(chave, q['id'])
    if faltam:
        avisos.append(f"glossario.json: {len(faltam)} norma(s) citada(s) no banco sem entrada, a tela mostra como está escrita: "
                      + ", ".join(sorted(faltam)[:12]) + (" …" if len(faltam) > 12 else ""))
    if fora_do_padrao > 563:
        avisos.append(f"normas escritas fora do padrão subiram para {fora_do_padrao} (linha de base: 563, 19/12). "
                      "Cartão novo escreve \"Lei federal nº 13.022/2014 (nome)\" na primeira menção")


def valida_resumos(B, materias):
    """Resumo de estudo (banco/resumos/<matéria>.json, opcional): texto curto
    que o app mostra antes do primeiro cartão novo do tópico ou subtópico.
    Regras: o trecho tem de existir no banco (resumo de trecho sem cartão
    nunca seria mostrado), um resumo por trecho, fonte obrigatória (regra 11:
    sem fonte, não se escreve) e tamanho de resumo, não de apostila — reler é
    o jeito menos eficiente de estudar, e o texto só abre a porta para os
    cartões."""
    pasta = os.path.join(BANCO_DIR, 'resumos')
    if not os.path.isdir(pasta):
        return
    ids_mat = {m['id'] for m in materias}
    for arq in sorted(os.listdir(pasta)):
        if not arq.endswith('.json'):
            continue
        mid = arq[:-5]
        rot = f"resumos/{arq}"
        if mid not in ids_mat:
            erros.append(f"{rot}: matéria '{mid}' não existe em materias.json")
            continue
        try:
            lista = json.load(open(os.path.join(pasta, arq), encoding='utf-8'))
        except Exception as ex:
            erros.append(f"{rot}: JSON inválido ({ex})")
            continue
        topicos = {q['t'] for q in B if q.get('m') == mid}
        subs = {(q['t'], q['s']) for q in B if q.get('m') == mid and q.get('s')}
        vistos = set()
        for i, r in enumerate(lista):
            onde = f"{rot} #{i + 1} ({r.get('t')}{' | ' + r['s'] if r.get('s') else ''})"
            t, s = r.get('t'), r.get('s')
            if t not in topicos:
                erros.append(f"{onde}: tópico não existe no banco da matéria")
            elif s and (t, s) not in subs:
                erros.append(f"{onde}: subtópico não existe no banco da matéria")
            chave = (t, s or None)
            if chave in vistos:
                erros.append(f"{onde}: resumo repetido para o mesmo trecho")
            vistos.add(chave)
            texto = r.get('texto')
            if not isinstance(texto, list) or not texto or not all(isinstance(x, str) and x.strip() for x in texto):
                erros.append(f"{onde}: 'texto' precisa ser lista de linhas não vazias")
                continue
            fontes = r.get('fontes')
            if not isinstance(fontes, list) or not fontes or not all(isinstance(x, str) and x.strip() for x in fontes):
                erros.append(f"{onde}: sem 'fontes' — resumo sem fonte não entra (regra 11)")
            palavras = sum(len(x.split()) for x in texto)
            if palavras > RESUMO_MAX_PALAVRAS:
                erros.append(f"{onde}: {palavras} palavras — resumo passa de {RESUMO_MAX_PALAVRAS}; "
                             "é porta de entrada, não apostila")
            if re.search(r'<[a-zA-Z/]', ' '.join(texto)):
                erros.append(f"{onde}: 'texto' tem marcação HTML — use só '- ' para lista e **negrito**")


def valida_requisitos(B, materias):
    """A FILA de estudo (quem abre depois de quem) e o grafo conceitual que a
    justifica precisam apontar para coisa que existe, e concordar entre si.

    'requisitos' é uma corrente linear: cada tópico exige exatamente o anterior
    da fila, e por isso abre UM tópico por vez. 'requisitos_conceituais' é o
    grafo de dependência real, que o motor não lê — existe para registrar o
    porquê e para ser conferido contra a fila. Ordem de estudo é julgamento
    pedagógico, não transcrição de edital, por isso o arquivo exige 'criterio'
    e não 'fonte' (ver banco/requisitos.json).

    O que o validador cobra é coerência: tópico escrito errado aqui não daria
    erro visível — ele travaria um tópico por uma dependência inexistente, ou
    o destravaria por engano, em silêncio. E fila que contraria o conceitual
    manda estudar B antes de A tendo declarado, no mesmo arquivo, que B
    pressupõe A."""
    caminho = os.path.join(BANCO_DIR, 'requisitos.json')
    if not os.path.exists(caminho):
        return
    reg = json.load(open(caminho, encoding='utf-8')).get('materias', {})
    ids_mat = {m['id'] for m in materias}
    for mid, dado in reg.items():
        if mid not in ids_mat:
            erros.append(f"requisitos.json: matéria '{mid}' não existe em materias.json")
            continue
        if not dado.get('criterio'):
            erros.append(f"requisitos.json: matéria '{mid}' sem 'criterio' — por que esta fila, e não outra?")
        do_banco = {q['t'] for q in B if q.get('m') == mid}
        # pares (tópico, subtópico) que existem de verdade nesta matéria —
        # é contra isto que uma dependência {"t":..,"s":..} é conferida
        pares_banco = {(q['t'], q.get('s')) for q in B if q.get('m') == mid and q.get('s')}

        req = dado.get('requisitos') or {}
        req_sub = dado.get('requisitos_subtopicos') or {}
        req_conc = dado.get('requisitos_conceituais') or {}
        req_sub_conc = dado.get('requisitos_conceituais_subtopicos') or {}
        if req_conc and not dado.get('criterio_conceitual'):
            erros.append(f"requisitos.json: matéria '{mid}' tem 'requisitos_conceituais' mas sem "
                         "'criterio_conceitual' — por que cada aresta existe?")
        if req_sub and not dado.get('criterio_subtopicos'):
            erros.append(f"requisitos.json: matéria '{mid}' tem 'requisitos_subtopicos' mas "
                         "sem 'criterio_subtopicos' — por que esta ordem, e não outra?")

        # =========== checagens que valem para os DOIS grafos ===========
        # A fila e o grafo conceitual têm a mesma forma; o que muda é quem
        # trava. Errar um nome em qualquer um dos dois é igualmente invisível.
        def checa_grafo(rotulo, r, rs):
            for t, deps in r.items():
                if t not in do_banco:
                    erros.append(f"requisitos.json: matéria '{mid}': {rotulo} declarado para tópico "
                                 f"'{t}', que não existe no banco desta matéria")
                for d in deps:
                    # 'd' é string (tópico inteiro) ou {"t":..,"s":..} (só um
                    # subtópico daquele tópico) — ver '_forma_do_item' no arquivo
                    if isinstance(d, dict):
                        if (d.get('t'), d.get('s')) not in pares_banco:
                            erros.append(f"requisitos.json: matéria '{mid}', tópico '{t}' ({rotulo}): "
                                         f"pré-requisito '{d.get('t')}/{d.get('s')}' não existe no "
                                         "banco desta matéria")
                        if d.get('t') == t:
                            erros.append(f"requisitos.json: matéria '{mid}' ({rotulo}): tópico '{t}' é "
                                         "pré-requisito de um subtópico de si mesmo")
                    else:
                        if d not in do_banco:
                            erros.append(f"requisitos.json: matéria '{mid}', tópico '{t}' ({rotulo}): "
                                         f"pré-requisito '{d}' não existe no banco desta matéria")
                        if d == t:
                            erros.append(f"requisitos.json: matéria '{mid}' ({rotulo}): tópico '{t}' é "
                                         "pré-requisito de si mesmo")
            # ciclo trancaria os tópicos envolvidos para sempre, sem nenhum aviso
            # visível no app — a pessoa simplesmente nunca veria aqueles cartões.
            # O grafo de ciclo é sempre em nível de TÓPICO: uma dependência de
            # subtópico {"t":..,"s":..} vira aresta para aquele 't', porque uma
            # trava por subtópico ainda tranca o mesmo jeito se formar ciclo.
            estado = {}
            def ciclo(t, caminho_atual):
                if estado.get(t) == 'ok':
                    return None
                if estado.get(t) == 'visitando':
                    return caminho_atual[caminho_atual.index(t):] + [t]
                estado[t] = 'visitando'
                for d in r.get(t, []):
                    d_topico = d['t'] if isinstance(d, dict) else d
                    achado = ciclo(d_topico, caminho_atual + [t])
                    if achado:
                        return achado
                estado[t] = 'ok'
                return None
            for t in list(r):
                c = ciclo(t, [])
                if c:
                    # sem seta unicode: o console do Windows é cp1252 e derrubava o
                    # validador inteiro ao tentar imprimir U+2192
                    erros.append(f"requisitos.json: matéria '{mid}' ({rotulo}): ciclo de "
                                 f"pré-requisitos ({' -> '.join(c)}) — esses tópicos nunca destravariam")
                    break
            # tópico sem pré-requisito é NORMAL e necessário: se todos tivessem,
            # nada abriria no primeiro dia. Só reprova se NENHUM ficou aberto.
            raizes = [t for t in do_banco if not r.get(t)]
            if do_banco and r and not raizes:
                erros.append(f"requisitos.json: matéria '{mid}' ({rotulo}): todo tópico tem "
                             "pré-requisito — nenhum abriria no primeiro dia")

            # ---- subtópicos: mesma ideia, um nível mais fundo ----
            # chave "Tópico|Subtópico" -> lista de deps, cada uma OBRIGATORIAMENTE
            # {"t":..,"s":..} (nunca string solta — ver _forma_do_item no arquivo
            # e o comentário de requisitosPendentesSub() no index.html).
            chaves_validas = {f"{t_b}|{s_b}": (t_b, s_b) for (t_b, s_b) in pares_banco}
            for chave, deps in rs.items():
                if chave not in chaves_validas:
                    erros.append(f"requisitos.json: matéria '{mid}': {rotulo} de subtópico declarado "
                                 f"para '{chave}', que não existe como par tópico/subtópico no banco")
                    continue
                t_chave, s_chave = chaves_validas[chave]
                for d in deps:
                    if not isinstance(d, dict):
                        erros.append(f"requisitos.json: matéria '{mid}', '{chave}' ({rotulo}): dependência "
                                     "de subtópico precisa ser {\"t\":..,\"s\":..} — string solta é ambígua aqui")
                        continue
                    if (d.get('t'), d.get('s')) not in pares_banco:
                        erros.append(f"requisitos.json: matéria '{mid}', '{chave}' ({rotulo}): pré-requisito "
                                     f"'{d.get('t')}/{d.get('s')}' não existe no banco desta matéria")
                    if d.get('t') == t_chave and d.get('s') == s_chave:
                        erros.append(f"requisitos.json: matéria '{mid}' ({rotulo}): '{chave}' é "
                                     "pré-requisito de si mesmo")
            # ciclo combinado: nó de tópico ("T:x") e nó de subtópico ("S:x|y"),
            # com a aresta implícita S:t|s -> T:t (subtópico nunca abre antes do
            # próprio tópico) somada às arestas explícitas dos dois níveis.
            if rs:
                estado2 = {}
                def no_topico(t): return "T:" + t
                def no_sub(t, s): return "S:" + t + "|" + s
                def vizinhos(no):
                    if no.startswith("T:"):
                        t = no[2:]
                        return [no_topico(d) if isinstance(d, str) else no_sub(d['t'], d['s'])
                                for d in r.get(t, [])]
                    t, s = no[2:].split("|", 1)
                    viz = [no_topico(t)]
                    for d in rs.get(f"{t}|{s}", []):
                        if isinstance(d, dict) and d.get('t') and d.get('s'):
                            viz.append(no_sub(d['t'], d['s']))
                    return viz
                def ciclo2(no, caminho_atual):
                    if estado2.get(no) == 'ok':
                        return None
                    if estado2.get(no) == 'visitando':
                        return caminho_atual[caminho_atual.index(no):] + [no]
                    estado2[no] = 'visitando'
                    for viz in vizinhos(no):
                        achado = ciclo2(viz, caminho_atual + [no])
                        if achado:
                            return achado
                    estado2[no] = 'ok'
                    return None
                for chave in list(rs):
                    if chave not in chaves_validas:
                        continue
                    t_chave, s_chave = chave.split("|", 1)
                    c = ciclo2(no_sub(t_chave, s_chave), [])
                    if c:
                        erros.append(f"requisitos.json: matéria '{mid}' ({rotulo}): ciclo de "
                                     f"pré-requisitos entre subtópicos ({' -> '.join(c)}) — nunca destravariam")
                        break
                # por tópico que declara requisito de subtópico: ao menos um
                # subtópico DELE precisa ficar sem requisito (senão, mesmo com o
                # tópico aberto, nenhum subtópico jamais abriria)
                for t_pai in {chave.split("|", 1)[0] for chave in rs}:
                    subs_do_topico = {s_b for (t_b, s_b) in pares_banco if t_b == t_pai}
                    raizes_sub = [s_b for s_b in subs_do_topico if not rs.get(f"{t_pai}|{s_b}")]
                    if subs_do_topico and not raizes_sub:
                        erros.append(f"requisitos.json: matéria '{mid}' ({rotulo}), tópico '{t_pai}': "
                                     "todo subtópico tem pré-requisito — nenhum abriria")

        checa_grafo('requisitos', req, req_sub)
        if req_conc or req_sub_conc:
            checa_grafo('requisitos_conceituais', req_conc, req_sub_conc)

        # =========== trava_externa: a matéria espera a base de outra ===========
        externa = dado.get('trava_externa')
        if externa:
            alvo = externa.get('m')
            if alvo == mid or alvo not in ids_mat:
                erros.append(f"requisitos.json: matéria '{mid}': trava_externa aponta para a matéria "
                             f"'{alvo}', que não existe ou é ela mesma")
            elif externa.get('t') not in {q['t'] for q in B if q['m'] == alvo}:
                erros.append(f"requisitos.json: matéria '{mid}': trava_externa exige o tópico "
                             f"'{externa.get('t')}', que não existe em '{alvo}'")
            if not externa.get('criterio'):
                erros.append(f"requisitos.json: matéria '{mid}': trava_externa sem 'criterio' — por que "
                             f"esta matéria espera a outra?")

        # =========== a FILA precisa ser uma corrente linear ===========
        # É o que faz abrir UM tópico por vez (ver '_a_fila' no arquivo).
        # Devolve a ordem da fila, ou None se ela não for uma corrente.
        def corrente(r, universo, rotulo, onde):
            if not r:
                return None
            quebrou = False
            for chave, deps in r.items():
                if len(deps) != 1 or isinstance(deps[0], dict):
                    erros.append(f"requisitos.json: matéria '{mid}'{onde}: '{chave}' em {rotulo} tem "
                                 f"{len(deps)} dependência(s) — a fila é uma corrente, cada item exige "
                                 "exatamente o anterior, sempre pelo nome inteiro")
                    quebrou = True
            if quebrou:
                return None
            raizes = sorted(x for x in universo if not r.get(x))
            if len(raizes) != 1:
                erros.append(f"requisitos.json: matéria '{mid}'{onde}: {rotulo} tem {len(raizes)} "
                             f"começo(s) de fila ({', '.join(raizes) or 'nenhum'}) — precisa de "
                             "exatamente um")
                return None
            proximo = {}
            for chave, deps in r.items():
                ant = deps[0]
                if ant in proximo:
                    erros.append(f"requisitos.json: matéria '{mid}'{onde}: '{ant}' é o anterior de "
                                 f"'{proximo[ant]}' E de '{chave}' — a fila bifurcou")
                    return None
                proximo[ant] = chave
            ordem, x = [], raizes[0]
            while x is not None:
                ordem.append(x)
                x = proximo.get(x)
            if len(ordem) != len(universo):
                fora = sorted(set(universo) - set(ordem))
                erros.append(f"requisitos.json: matéria '{mid}'{onde}: a fila de {rotulo} não alcança "
                             f"{len(fora)} item(ns) do banco: {', '.join(fora)}")
                return None
            return {x: i for i, x in enumerate(ordem)}

        pos = corrente(req, do_banco, 'requisitos', '')
        # e a mesma corrente, um nível mais fundo, dentro de cada tópico
        pos_sub = {}
        for t_pai in {chave.split("|", 1)[0] for chave in req_sub}:
            subs_do_topico = {s_b for (t_b, s_b) in pares_banco if t_b == t_pai}
            r_t = {chave.split("|", 1)[1]: [d.get('s') for d in deps if isinstance(d, dict)]
                   for chave, deps in req_sub.items() if chave.split("|", 1)[0] == t_pai}
            p = corrente(r_t, subs_do_topico, 'requisitos_subtopicos', f", tópico '{t_pai}'")
            if p:
                pos_sub[t_pai] = p
        # tópico com vários subtópicos e sem fila abre todos de uma vez — não é
        # erro (a fila de subtópico é opcional), mas é sempre bom saber
        sem_fila = sorted({t_b for (t_b, _s) in pares_banco
                           if len({s for (tb2, s) in pares_banco if tb2 == t_b}) > 1
                           and t_b not in {c.split("|", 1)[0] for c in req_sub}})
        if sem_fila:
            avisos.append(f"requisitos.json: matéria '{mid}': {len(sem_fila)} tópico(s) com vários "
                          f"subtópicos e sem fila de subtópico — abrem todos de uma vez: "
                          f"{', '.join(sem_fila)}")

        # =========== a fila não pode contrariar o grafo conceitual ===========
        # Sem isto a fila seria opinião solta. Com isto, é uma ordem de ensino
        # provadamente compatível com o que o próprio arquivo declara sobre a
        # dependência de conceito (ver '_conceitual_vs_fila').
        if pos:
            for t, deps in req_conc.items():
                for d in deps:
                    d_topico = d['t'] if isinstance(d, dict) else d
                    if d_topico in pos and t in pos and pos[d_topico] >= pos[t]:
                        erros.append(f"requisitos.json: matéria '{mid}': a fila põe '{t}' "
                                     f"(#{pos[t] + 1}) ANTES de '{d_topico}' (#{pos[d_topico] + 1}), "
                                     "que ele exige conceitualmente")
        for chave, deps in req_sub_conc.items():
            t_pai, s_filho = chave.split("|", 1)
            p = pos_sub.get(t_pai)
            if not p:
                continue
            for d in deps:
                if not isinstance(d, dict) or d.get('t') != t_pai:
                    continue
                if d['s'] in p and s_filho in p and p[d['s']] >= p[s_filho]:
                    erros.append(f"requisitos.json: matéria '{mid}', tópico '{t_pai}': a fila põe "
                                 f"'{s_filho}' (#{p[s_filho] + 1}) ANTES de '{d['s']}' "
                                 f"(#{p[d['s']] + 1}), que ele exige conceitualmente")

        # ---- limite de ondas puladas (ver '_limite_de_ondas_puladas' no arquivo) ----
        # Vale sobre o grafo CONCEITUAL: dependência de tópico sobre {t,s} de
        # outro tópico não pode pular mais de 2 ondas restantes da escada
        # interna do exigido. A fila nunca usa {t,s}, então nada trava por
        # aqui — mas uma aresta conceitual que pula meia matéria continua sendo
        # uma afirmação errada sobre o conteúdo, e é o que esta regra pega.
        LIMITE_ONDAS = 2
        memo_prof = {}
        def profundidade_sub(t, s):
            chave_s = f"{t}|{s}"
            if chave_s in memo_prof:
                return memo_prof[chave_s]
            memo_prof[chave_s] = 0   # guarda de recursão — ciclo já é barrado acima
            prof = 0
            for d in req_sub_conc.get(chave_s, []):
                if isinstance(d, dict) and d.get('t') and d.get('s'):
                    prof = max(prof, 1 + profundidade_sub(d['t'], d['s']))
            memo_prof[chave_s] = prof
            return prof
        for t, deps in req_conc.items():
            for d in deps:
                if not isinstance(d, dict):
                    continue
                alvo_t, alvo_s = d.get('t'), d.get('s')
                if not alvo_t or not alvo_s:
                    continue
                prof_alvo = profundidade_sub(alvo_t, alvo_s)
                subs_do_alvo = {s_b for (t_b, s_b) in pares_banco if t_b == alvo_t}
                prof_max = max((profundidade_sub(alvo_t, s_b) for s_b in subs_do_alvo), default=0)
                ondas_puladas = prof_max - prof_alvo
                if ondas_puladas > LIMITE_ONDAS:
                    erros.append(f"requisitos.json: matéria '{mid}': '{t}' exige só "
                                 f"'{alvo_t}/{alvo_s}', que pula {ondas_puladas} onda(s) restante(s) "
                                 f"da escada de '{alvo_t}' (limite {LIMITE_ONDAS}) — vire dependência "
                                 f"do tópico '{alvo_t}' inteiro (ver _limite_de_ondas_puladas)")
    # matéria ativa sem fila declarada: nenhum tópico dela trava
    declaradas = set(reg)
    ativas = materias_ativas()
    faltando = sorted(m['id'] for m in materias if m['id'] in ativas and m['id'] not in declaradas)
    if faltando:
        avisos.append(f"requisitos.json: {len(faltando)} matéria(s) ativa(s) sem fila de estudo "
                      f"declarada: {', '.join(faltando)}")



def valida_escadas(B):
    """A escada de níveis dentro de cada tópico precisa ter o primeiro degrau.

    O app libera o nível k+1 de um tópico quando todo cartão de nível k já foi
    acertado. Tópico que só tem cartão de nível 2 para cima libera tudo de
    cara — a condição 'todo cartão do nível 1' é vacuamente verdadeira — então
    a escada existe no papel e não segura nada na prática.

    Isso não é erro: é exatamente o estado do banco enquanto os cartões de
    definição não forem escritos. O aviso é a lista de trabalho: diz onde
    falta o degrau de baixo."""
    por_topico = collections.defaultdict(set)
    for q in B:
        por_topico[(q['m'], q['t'])].add(q.get('n', 1))
    sem_base, com_buraco = [], []
    for (mid, t), niveis in sorted(por_topico.items()):
        if max(niveis) == 1:
            continue                      # tópico ainda sem escada: nada a conferir
        if 1 not in niveis:
            sem_base.append(f"{mid}/{t}")
        faltando = set(range(1, max(niveis) + 1)) - niveis
        if faltando - {1}:
            com_buraco.append(f"{mid}/{t} (sem nível {sorted(faltando - {1})[0]})")
    if sem_base:
        avisos.append(f"{len(sem_base)} tópico(s) com nível 2+ mas sem nenhum cartão de nível 1 — "
                      f"a escada não segura nada até o degrau de baixo existir: {', '.join(sem_base[:4])}")
    if com_buraco:
        avisos.append(f"{len(com_buraco)} tópico(s) com buraco na escada de níveis: "
                      f"{', '.join(com_buraco[:4])}")


def valida_js(fonte):
    """Confere a sintaxe de todo o JavaScript do app — inline e motor.js."""
    scripts = re.findall(r'<script>(.*?)</script>', fonte, re.S)
    if not scripts:
        erros.append("nenhum bloco <script> encontrado")
        return
    codigo = scripts[-1]
    # motor.js entra junto: é carregado por <script src> e é metade do app
    if os.path.exists(MOTOR):
        with open(MOTOR, encoding='utf-8') as f:
            codigo = f.read() + chr(10) + codigo
    else:
        erros.append("motor.js ausente — o index.html o carrega por <script src>")
    with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as f:
        f.write(codigo)
        tmp = f.name
    try:
        r = subprocess.run(['node', '--check', tmp], capture_output=True, text=True)
        if r.returncode != 0:
            erros.append("erro de sintaxe no JS do app: " + r.stderr.strip()[:300])
    except FileNotFoundError:
        # sem node instalado não dá para conferir a sintaxe — avisar e seguir,
        # em vez de derrubar o validador inteiro e deixar o banco sem checagem
        # nenhuma. O validar.ps1 não depende de node e cobre todo o resto.
        avisos.append("node não encontrado: sintaxe do JS do index.html NÃO foi conferida")
    finally:
        os.unlink(tmp)


def valida_motor(rascunho=None):
    """Roda testar.js — a CONDUTA do motor, não só a sintaxe.

    Leitner, grafo de pré-requisito, escada de nível, meta do dia e fuso de
    Brasília eram verificados só à mão, no navegador. Cada caso de testar.js
    é uma regra do CLAUDE.md em forma executável; regra em prosa envelhece
    calada, teste que falha não. Ele carrega o PRÓPRIO index.html dentro do
    node (não há cópia do motor que possa divergir) e roda contra o banco
    real de banco/*.json.
    """
    if not os.path.exists('testar.js'):
        avisos.append("testar.js ausente: a conduta do motor NÃO foi conferida")
        return
    # em --rascunho, o motor roda com os candidatos dentro do banco, como o
    # resto desta validação (ver lerDados() no testar.js)
    env = dict(os.environ)
    if rascunho:
        env['TESTAR_RASCUNHO'] = rascunho
    try:
        r = subprocess.run(['node', 'testar.js'], capture_output=True, text=True,
                           encoding='utf-8', errors='replace', env=env)
    except FileNotFoundError:
        avisos.append("node não encontrado: a conduta do motor NÃO foi conferida")
        return
    saida = ((r.stdout or '') + (r.stderr or '')).strip()
    if r.returncode != 0:
        # as linhas de falha do testar.js já dizem qual regra quebrou —
        # repassar inteiras vale mais que um resumo
        falhas = [l.strip() for l in saida.split('\n')
                  if 'FALHOU' in l or l.strip().startswith('esperava')
                  or l.strip().startswith('não ')]
        erros.append("testar.js reprovou (a conduta do motor mudou):\n      "
                     + "\n      ".join(falhas[:20] or [saida[-500:]]))
        return
    ultima = [l for l in saida.split('\n') if 'testes passaram' in l]
    if ultima:
        print("  " + ultima[-1].strip())


# Enunciado que aponta para "a palavra/termo citado" pressupõe que ALGUMA
# alternativa (ou o próprio enunciado) nomeia essa palavra isolada — senão
# ninguém tem como saber qual é. É a mesma classe de bug do 318e2b6619 e do
# d9b183b33d/afd023d7c0 (CLAUDE.md, "Não inventar conteúdo de edital" não se
# aplica aqui — o defeito é formatação de destaque perdida na transcrição,
# não conteúdo inventado): a prova impressa sublinhava/grifava a palavra, e
# a marcação não sobrevive ao texto plano. "a seguir"/"acima" ficam de fora
# do gatilho de propósito — aí a lista de palavras já vem explícita, sem
# referência a destaque nenhum (ex.: "Das palavras a seguir, qual é..." com
# as próprias palavras como alternativas).
_GATILHO_PALAVRA_CITADA = re.compile(
    r'(palavra|termo|vocábulo|expressão)s?\s+(citad|indicad|destacad|grifad|sublinhad)[oa]s?\b',
    re.IGNORECASE)
# span curto entre aspas — um span aspas-a-aspas de até 30 caracteres é
# plausivelmente UMA palavra/expressão isolada nomeada (ex.: 'devagar'), não
# um trecho inteiro citado (esses passam de 30 na prática, ver PADRAO-DOS-
# CARTOES.md). Presença em QUALQUER alternativa OU no próprio enunciado já
# resolve — ambos são lugares válidos para nomear a palavra-alvo.
_ASPAS_CURTAS = re.compile(r'[\'"‘’“”]([^\'"‘’“”]{1,30})[\'"‘’“”]')


def valida_questoes(B):
    v, ids = set(), set()
    for q in B:
        rot = q.get('id', '(sem id)')
        for campo in ('id', 'm', 't', 'q', 'o', 'c', 'e', 'f'):
            if campo not in q:
                erros.append(f"[{rot}] campo '{campo}' ausente")
        if q.get('m') not in nome_materia:
            erros.append(f"[{rot}] matéria inexistente: {q.get('m')}")
        # o subtópico é opcional, mas quando existe não pode repetir o tópico
        if q.get('s') and q.get('s') == q.get('t'):
            erros.append(f"[{rot}] subtópico é cópia do tópico: '{q.get('t')}'")
        if len(q.get('o', [])) != 5:
            erros.append(f"[{rot}] não tem exatamente 5 alternativas")
        if not isinstance(q.get('c'), int) or not 0 <= q.get('c', -1) <= 4:
            erros.append(f"[{rot}] índice da correta inválido: {q.get('c')}")
        if len(set(q.get('o', []))) != len(q.get('o', [])):
            erros.append(f"[{rot}] alternativas repetidas dentro da questão")
        if not q.get('f'):
            erros.append(f"[{rot}] sem fonte")
        # 'eo' (explicação por alternativa, PADRAO-DOS-CARTOES.md §1.4.1) —
        # quando existe, precisa cobrir toda alternativa em posição (vazio =
        # "sem nota pra esta", não elemento faltando). Cartão NOVO (checado
        # em carrega_rascunho, não aqui) é obrigado a trazer o campo — mas
        # pode ser vazio em TODA posição de propósito (ex.: tabuada, onde
        # nenhum distrator representa erro conceitual — ver §1.4.1): isso é
        # a forma de registrar "decidi conscientemente que nenhuma merece
        # nota", não um descuido, então só vira aviso, nunca erro.
        if 'eo' in q:
            eo = q.get('eo')
            if not isinstance(eo, list) or len(eo) != len(q.get('o', [])):
                erros.append(f"[{rot}] 'eo' precisa ter o mesmo tamanho de 'o' — uma posição por "
                              "alternativa (string vazia pula, mas a posição tem que existir)")
            elif not any(isinstance(x, str) and x.strip() for x in eo):
                avisos.append(f"[{rot}] 'eo' presente mas vazio em todas as alternativas — "
                              "ok se foi decisão consciente (ex.: memorização pura, sem erro "
                              "conceitual a explicar); revise se não foi")
            else:
                # A nota diz qual é a certa, e 'c' também — os dois têm de
                # concordar. Já houve cartão com a nota "Correta" e a conta do
                # 'e' na alternativa 0 e 'c' apontando para a 1: o app aceitava
                # a resposta errada como certa, para todo mundo.
                c = q.get('c')
                diz_certa = [i for i, x in enumerate(eo) if isinstance(x, str) and x.strip().startswith('Correta')]
                if (diz_certa and c not in diz_certa) or \
                   (isinstance(c, int) and 0 <= c < len(eo) and str(eo[c]).strip().startswith('Errada')):
                    erros.append(f"[{rot}] 'eo' e 'c' discordam sobre qual é a correta: 'c' = {c}, "
                                 f"nota \"Correta\" em {diz_certa or 'nenhuma'} — confira qual "
                                 "alternativa é a certa antes de corrigir um dos dois")
        # 'ce' (versão certo e errado, PADRAO-DOS-CARTOES.md §1.11): duas
        # afirmativas sobre o MESMO fato do cartão, uma verdadeira e uma
        # falsa, cada uma com a explicação. O app sorteia uma por vez
        # (motor.js, afirmativaDoCartao) e trata como múltipla escolha o
        # cartão em que esta checagem falharia — aqui ela reprova antes.
        if 'ce' in q:
            erros.extend(f"[{rot}] {m}" for m in problemas_ce(q))
        # "a palavra citada" sem a palavra em lugar nenhum do cartão —
        # formatação de destaque (grifo/sublinhado) que existia na prova
        # impressa e não sobrevive à transcrição. Ver os regex acima.
        if _GATILHO_PALAVRA_CITADA.search(q.get('q', '')):
            textos = [q.get('q', '')] + q.get('o', [])
            if not any(_ASPAS_CURTAS.search(t) for t in textos):
                avisos.append(f"[{rot}] enunciado aponta para \"a palavra/termo citado\", mas "
                              "nenhuma alternativa (nem o enunciado) nomeia uma palavra isolada "
                              "entre aspas — sem saber QUAL palavra, a questão é inrespondível "
                              "(ver 318e2b6619/afd023d7c0 no HISTORICO.md)")
        # 'n' é o nível do cartão DENTRO do tópico (definição → aplicação →
        # síntese), e é o que o app usa para travar o nível seguinte enquanto
        # o anterior não foi acertado. É a ÚNICA noção de nível do app: o
        # que separa tópicos é o grafo de banco/requisitos.json, não um
        # nível. Ausente vale 1: cartão sem nível nunca
        # pode ficar travado, senão ligar o recurso trancaria o banco inteiro.
        if 'n' in q:
            n = q.get('n')
            if not isinstance(n, int) or isinstance(n, bool) or not 1 <= n <= 9:
                erros.append(f"[{rot}] 'n' inválido: {n!r} — nível do cartão é inteiro de 1 a 9")
        # o id precisa continuar derivando do enunciado, senão o progresso
        # salvo deixa de encontrar a questão
        esperado = id_questao(q.get('q', ''))
        if q.get('id') != esperado:
            erros.append(f"[{rot}] id não corresponde ao enunciado (esperado {esperado})")
        if q.get('q') in v:
            erros.append(f"[{rot}] enunciado duplicado")
        v.add(q.get('q'))
        if q.get('id') in ids:
            erros.append(f"[{rot}] id duplicado")
        ids.add(q.get('id'))
        texto = (q.get('q', '') + ' '.join(q.get('o', [])) + q.get('e', '')
                  + ' '.join(x for x in q.get('eo', []) if isinstance(x, str))
                  + ' '.join(str(x.get('a', '')) + ' ' + str(x.get('e', ''))
                             for x in (q.get('ce') if isinstance(q.get('ce'), list) else []) if isinstance(x, dict)))
        # "destacado" é legítimo em cartão com figura: o destaque existe, é o
        # fundo que desenho.destaque() põe atrás do elemento (§1.8). Grifo,
        # sublinhado e negrito continuam falando do TEXTO, que não tem nada disso.
        proibido = r'grifad|sublinhad|em negrito' if q.get('img') else r'destacad|grifad|sublinhad|em negrito'
        if re.search(proibido, texto, re.I):
            erros.append(f"[{rot}] refere-se a formatação que não existe no texto puro")
    return ids


CE_MAX = 300   # mesmo teto do enunciado (PADRAO-DOS-CARTOES.md §1.7)


def problemas_ce(q):
    """O que está errado no campo 'ce' de um cartão (lista vazia = ok)."""
    ce = q.get('ce')
    if not isinstance(ce, list) or len(ce) != 2:
        return ["'ce' precisa de exatamente 2 afirmativas, uma certa e uma errada"]
    p = []
    for i, x in enumerate(ce):
        if not isinstance(x, dict) or set(x) - {'a', 'v', 'e'}:
            p.append(f"'ce'[{i}] precisa ser {{\"a\": afirmativa, \"v\": true/false, \"e\": explicação}}")
            continue
        a, v, e = x.get('a'), x.get('v'), x.get('e')
        if not isinstance(a, str) or not a.strip():
            p.append(f"'ce'[{i}] sem afirmativa ('a')")
        elif len(a) > CE_MAX:
            p.append(f"'ce'[{i}] afirmativa com {len(a)} caracteres — o teto é {CE_MAX}, o mesmo do enunciado")
        elif a.rstrip().endswith('?'):
            p.append(f"'ce'[{i}] é pergunta — a afirmativa se julga, não se responde")
        if not isinstance(v, bool):
            p.append(f"'ce'[{i}] 'v' precisa ser true (certa) ou false (errada)")
        if not isinstance(e, str) or not e.strip():
            p.append(f"'ce'[{i}] sem explicação ('e') — no certo e errado ela é a única que aparece")
        elif isinstance(v, bool):
            ini = e.strip().split(':')[0].strip().lower()
            if (ini == 'certo' and not v) or (ini == 'errado' and v):
                p.append(f"'ce'[{i}] explicação começa com \"{e.strip().split(':')[0]}\" mas 'v' = {str(v).lower()}")
    if not p:
        if ce[0]['v'] == ce[1]['v']:
            p.append("'ce' precisa de uma afirmativa certa e uma errada (veio "
                     + ("duas certas" if ce[0]['v'] else "duas erradas") + ")")
        if ce[0]['a'].strip() == ce[1]['a'].strip():
            p.append("'ce' repete a mesma afirmativa")
    return p


# Cartão com imagem (PADRAO-DOS-CARTOES.md §1.8). 'img' é o caminho RELATIVO a
# banco/ ("img/<matéria>/<nome>.svg"), porque o app busca "banco/" + img e o
# service worker guarda tudo debaixo de banco/ no CACHE_BANCO. 'alt' descreve
# a figura em texto: acessibilidade, e o que aparece se a imagem não carregar.
IMG_EXTS = ('.svg', '.png', '.webp')
IMG_MAX_BYTES = 150 * 1024
_IMG_CAMINHO = re.compile(r'^img/([a-z0-9-]+)/[a-z0-9][a-z0-9-]*\.(svg|png|webp)$')
# SVG entra por <img> (no app) e por data URI (no offline.html): script não
# roda em nenhum dos dois, mas referência externa também não carrega — e sem
# rede, nem no PWA. A figura tem de ser autossuficiente.
_SVG_PROIBIDO = re.compile(r"""<script|\son[a-z]+\s*=|(?:xlink:)?href\s*=\s*["'](?!#)|@import|url\((?!#)""", re.I)


def valida_imagens(B):
    # Os scripts que REGRAVAM a linha do cartão montam o objeto campo a campo;
    # campo que eles não listam some em silêncio. Já apagou 'eo' e depois 'n'
    # (HISTORICO.md) — aqui a lista é conferida, não lembrada.
    for script in ('incorporar-rascunho.ps1', 'explicar-alternativas.ps1', 'reescrever-questoes.ps1'):
        texto = open(os.path.join(RAIZ, script), encoding='utf-8-sig').read()
        if '$obj.img' not in texto or '$obj.alt' not in texto:
            erros.append(f"{script} regrava o cartão sem 'img'/'alt' — a figura do enunciado sumiria")
        if '$obj.ce' not in texto:
            erros.append(f"{script} regrava o cartão sem 'ce' — a versão certo e errado sumiria")
    # Figura gerada por código (figuras/*.py + desenho.py) não pode divergir do
    # SVG em disco: quem corrige o símbolo no código e esquece de regerar
    # publicaria o desenho velho sem perceber.
    gerador = os.path.join(RAIZ, 'desenhar-figuras.py')
    if os.path.exists(gerador):
        r = subprocess.run([sys.executable, gerador, '--conferir'], capture_output=True,
                           text=True, encoding='utf-8', errors='replace')
        if r.returncode != 0:
            for linha in (r.stdout + r.stderr).strip().splitlines()[-10:]:
                erros.append(f"figuras: {linha}")
    usadas = set()
    for q in B:
        rot = q.get('id', '(sem id)')
        tem_img, tem_alt = 'img' in q, 'alt' in q
        if tem_alt and not tem_img:
            erros.append(f"[{rot}] 'alt' sem 'img' — descrição de imagem que não existe")
        if not tem_img:
            continue
        img, alt = q.get('img'), q.get('alt')
        if not isinstance(alt, str) or len(alt.strip()) < 10:
            erros.append(f"[{rot}] 'img' exige 'alt' descrevendo a figura (10+ caracteres) — "
                         "é o que aparece se ela não carregar, e o que o leitor de tela lê")
        m = _IMG_CAMINHO.match(img) if isinstance(img, str) else None
        if not m:
            erros.append(f"[{rot}] 'img' inválido: {img!r} — formato img/<matéria>/<nome>.svg|png|webp, "
                         "minúsculas, hífen, sem acento nem espaço")
            continue
        if m.group(1) != q.get('m'):
            erros.append(f"[{rot}] 'img' está na pasta da matéria '{m.group(1)}', mas o cartão é de '{q.get('m')}'")
        caminho = os.path.join(BANCO_DIR, *img.split('/'))
        usadas.add(os.path.normcase(os.path.normpath(caminho)))
        if not os.path.isfile(caminho):
            erros.append(f"[{rot}] imagem não encontrada: banco/{img}")
            continue
        tam = os.path.getsize(caminho)
        if tam > IMG_MAX_BYTES:
            erros.append(f"[{rot}] banco/{img} tem {tam//1024} KB — limite {IMG_MAX_BYTES//1024} KB "
                         "(vai para o cache de todo aparelho e embutido no offline.html)")
        if img.endswith('.svg'):
            try:
                svg = open(caminho, encoding='utf-8').read()
            except Exception as e:
                erros.append(f"[{rot}] banco/{img} ilegível como UTF-8: {e}")
                continue
            if '<svg' not in svg:
                erros.append(f"[{rot}] banco/{img} não parece SVG")
            elif _SVG_PROIBIDO.search(svg):
                erros.append(f"[{rot}] banco/{img} tem script, evento ou referência externa — "
                             "a figura precisa ser autossuficiente (offline e sem código)")
    # imagem que nenhum cartão usa vai para o cache de todo mundo à toa;
    # aviso, não erro: no fluxo normal ela existe ANTES de o cartão ser incorporado
    pasta = os.path.join(BANCO_DIR, 'img')
    if os.path.isdir(pasta):
        for raiz_dir, _, arquivos in os.walk(pasta):
            for nome in arquivos:
                c = os.path.join(raiz_dir, nome)
                if os.path.normcase(os.path.normpath(c)) not in usadas:
                    rel = os.path.relpath(c, BANCO_DIR).replace(os.sep, '/')
                    avisos.append(f"banco/{rel} não é usada por nenhum cartão")


def mede_vies(B):
    def d(q):
        c = len(q['o'][q['c']])
        outros = [len(x) for j, x in enumerate(q['o']) if j != q['c']]
        return c - max(outros)

    difs = [d(q) for q in B]
    n = len(B)
    mais_longa = sum(1 for x in difs if x > 0)
    print(f"  correta é a mais longa:        {mais_longa}/{n} ({mais_longa/n*100:.1f}%)   [ideal ~20%]")
    print(f"  excede a 2ª maior em >20 char: {sum(1 for x in difs if x > 20)}")
    print(f"  excede em >40 char:            {sum(1 for x in difs if x > 40)}")
    # Linha de base do 3º passe: zero questão acima de 20 chars de folga.
    # Se algum destes voltar a subir, o viés de comprimento regrediu.
    if sum(1 for x in difs if x > 40) > 0:
        erros.append("viés de comprimento regrediu: há questão excedendo a 2ª maior em +40 chars (linha de base: 0)")
    if sum(1 for x in difs if x > 20) > 0:
        erros.append("viés de comprimento regrediu: há questão excedendo a 2ª maior em +20 chars (linha de base: 0)")
    if mais_longa > 240:
        avisos.append(f"'correta é a mais longa' subiu para {mais_longa} (linha de base: 228, todas com folga <= 10 chars)")

    # A pista só é explorável quando existe UMA alternativa visivelmente mais longa.
    # Nesses casos ela deve ser a correta em no máximo ~20% das vezes (acaso).
    com_pista = acertos = 0
    for q in B:
        tam = [len(x) for x in q['o']]
        maior = max(tam)
        idx = tam.index(maior)
        segundo = max(t for j, t in enumerate(tam) if j != idx)
        if maior - segundo > 10:
            com_pista += 1
            acertos += (idx == q['c'])
    taxa = (acertos / com_pista * 100) if com_pista else 0.0
    print(f"  pista 'mais longa' existe em:  {com_pista} questões; acerta {taxa:.1f}%   [acaso 20%]")
    if taxa > 40:
        erros.append(f"chutar na alternativa mais longa acerta {taxa:.1f}% das vezes (acaso = 20%)")

    # ...e a MESMA conta por matéria, que é onde ela significa alguma coisa.
    # O número do banco inteiro é média de coisas opostas e engana: já esteve em
    # 18% — dentro do acaso — com TODA matéria ativa em 0% e as duas inativas em
    # 59%. Zero por cento não é neutro, é a pista invertida ("a mais longa nunca
    # é a certa"), que elimina uma alternativa de graça. Quem estuda vê uma
    # matéria, não o banco.
    ativas = materias_ativas()
    por_m = {}
    for q in B:
        tam = [len(x) for x in q['o']]
        maior = max(tam)
        idx = tam.index(maior)
        segundo = max(t for j, t in enumerate(tam) if j != idx)
        if maior - segundo > 10:
            p, a = por_m.get(q['m'], (0, 0))
            por_m[q['m']] = (p + 1, a + (idx == q['c']))
    print("  por matéria (só as com 20+ questões de pista):")
    for mid in sorted(por_m):
        p, a = por_m[mid]
        if p < 20:
            continue
        r = a / p * 100
        flag = '' if 5 <= r <= 40 else '  <-- fora da faixa'
        print(f"    {mid:<22} {a:>3}/{p:<4} {r:>5.1f}%{flag}")
        # Amostra pequena não diz nada: só matéria com 20+ questões de pista.
        if mid not in ativas:
            continue
        if r > 40:
            erros.append(f"{mid}: a alternativa mais longa é a correta em {r:.1f}% "
                         f"das {p} questões com pista (acaso = 20%)")
        elif r < 5:
            avisos.append(f"{mid}: a mais longa quase nunca é a correta ({a} de {p}) — "
                          "pista invertida, dá pra eliminar uma alternativa de graça. "
                          "Corrigir enxugando o distrator que se destaca, não alongando a correta")

    # A forma também entrega resposta. A conta é a mesma da pista de comprimento:
    # entre os cartões em que só UMA alternativa tem a marca, quantas vezes ela é
    # a correta (acaso = 20%). Um cartão sozinho com a marca não é erro, por isso
    # só avisa, e a lista é para ler cartão a cartão.
    marcas = (('travessão', r'[—–]'), ('parênteses', r'\('), ('dois-pontos', r':'),
              ('ponto e vírgula', r';'), ('exemplo', r'(?i)\b(como em|por exemplo|ex\.)'))
    print("  marca que só uma alternativa tem (é a correta em quantas):")
    for nome, padrao in marcas:
        por_m = {}
        for q in B:
            tem = [bool(re.search(padrao, x)) for x in q['o']]
            if sum(tem) == 1:
                p, a = por_m.get(q['m'], (0, 0))
                por_m[q['m']] = (p + 1, a + tem[q['c']])
        p = sum(v[0] for v in por_m.values())
        a = sum(v[1] for v in por_m.values())
        print(f"    {nome:<22} {a:>3}/{p:<4} {(a / p * 100) if p else 0:>5.1f}%")
        altas = [f"{mid} {v[1]}/{v[0]}" for mid, v in sorted(por_m.items())
                 if mid in ativas and v[0] >= 10 and v[1] / v[0] >= 0.5]
        if altas:
            avisos.append(f"{nome} entrega a correta (só ela tem a marca): {', '.join(altas)} "
                          "— ver PADRAO-DOS-CARTOES.md §1.3.1")

    # Palavra absoluta é a pista invertida: quem marca "nunca é a que tem apenas"
    # elimina alternativa sem saber o conteúdo.
    absolutas = r'(?i)\b(apenas|somente|exclusivamente|nunca|sempre)\b'
    por_m = {}
    for q in B:
        for j, x in enumerate(q['o']):
            if re.search(absolutas, x):
                p, a = por_m.get(q['m'], (0, 0))
                por_m[q['m']] = (p + 1, a + (j == q['c']))
    p = sum(v[0] for v in por_m.values())
    a = sum(v[1] for v in por_m.values())
    print(f"  alternativa com palavra absoluta: {a}/{p} são a correta   [acaso 20%]")
    baixas = [f"{mid} {v[1]}/{v[0]}" for mid, v in sorted(por_m.items())
              if mid in ativas and v[0] >= 20 and v[1] / v[0] < 0.05]
    if baixas:
        avisos.append(f"palavra absoluta quase nunca é a correta: {', '.join(baixas)} "
                      "— ver PADRAO-DOS-CARTOES.md §1.3.1")
    altas = [f"{mid} {v[1]}/{v[0]}" for mid, v in sorted(por_m.items())
             if mid in ativas and v[0] >= 10 and v[1] / v[0] >= 0.5]
    if altas:
        avisos.append(f"palavra absoluta virou sinal da correta: {', '.join(altas)} "
                      "— ver PADRAO-DOS-CARTOES.md §1.3.1")

    # o viés de letra só importa se o embaralhamento for removido
    fonte = open(HTML, encoding='utf-8').read()
    if 'embaralhaOrdem' not in fonte:
        erros.append("função embaralhaOrdem ausente — o viés de posição da correta volta a valer")
    if 'const BANCO = [' in fonte:
        erros.append("index.html ainda tem o array BANCO embutido — o banco agora vive em banco/*.json")


def confere_versao():
    sw = open(SW, encoding='utf-8').read()
    m = re.search(r'const VERSAO = "([^"]+)"', sw)
    if not m:
        erros.append("VERSAO não encontrada em sw.js")
        return
    print(f"  versão do service worker:      {m.group(1)}")
    avisos.append(f"confirme que a VERSAO ({m.group(1)}) mudou desde a última publicação")
    # os arquivos de matéria entram no cache a partir do materias.json,
    # então basta conferir os fixos
    for a in ('concursos.json', 'supabase.json', 'banco/materias.json', 'banco/indice-legado.json'):
        if a not in sw:
            erros.append(f"sw.js não guarda {a} no cache")


def confere_supabase():
    caminho = os.path.join(RAIZ, 'supabase.json')
    if not os.path.exists(caminho):
        erros.append("supabase.json ausente — a Fase 3b lê a URL e a chave anon dali")
        return
    try:
        supa = json.load(open(caminho, encoding='utf-8'))
    except Exception as e:
        erros.append(f"supabase.json não é JSON válido: {e}")
        return
    if not supa.get('url') or not supa.get('anonKey'):
        erros.append("supabase.json precisa dos campos 'url' e 'anonKey'")
    elif 'SEU-PROJETO' in supa['url']:
        # desde que o login passou a ser obrigatório, isto não é mais "sem
        # sincronizar" — é "ninguém consegue nem abrir o app"
        erros.append("supabase.json ainda tem a URL de exemplo — como o login é obrigatório, "
                     "publicar assim tranca todo mundo pra fora do app")


def papel_do_jwt(jwt):
    """Decodifica o miolo de um JWT (formato antigo de chave do Supabase) pra achar 'role'."""
    partes = jwt.split('.')
    if len(partes) < 2:
        return ''
    p = partes[1].replace('-', '+').replace('_', '/')
    p += '=' * (-len(p) % 4)
    try:
        import base64
        return base64.b64decode(p).decode('utf-8', errors='replace')
    except Exception:
        return ''


def confere_chave_secreta():
    """A chave pública (anon / sb_publishable_...) pode ficar no repositório; a
    secreta (service_role / sb_secret_...) ignora toda a RLS. Dois formatos:
    o novo já denuncia pelo prefixo; o antigo é JWT e exige decodificar."""
    exts = ('.html', '.js', '.json', '.ps1', '.py', '.sql', '.md')
    for raiz_dir, dirs, arquivos in os.walk(RAIZ):
        if os.path.normpath(raiz_dir).startswith(os.path.normpath(BANCO_DIR)):
            continue
        for nome in arquivos:
            if not nome.endswith(exts) or nome == 'offline.html':
                continue
            caminho = os.path.join(raiz_dir, nome)
            try:
                texto = open(caminho, encoding='utf-8').read()
            except Exception:
                continue
            if re.search(r'sb_secret_[A-Za-z0-9_-]{10,}', texto):
                erros.append(f"chave secreta do Supabase (sb_secret_...) encontrada em {nome} — "
                             "ela ignora a RLS; use a sb_publishable_ e regenere esta no painel")
            for m in re.finditer(r'eyJ[A-Za-z0-9_-]{5,}\.eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}', texto):
                if 'service_role' in papel_do_jwt(m.group(0)):
                    erros.append(f"chave service_role do Supabase encontrada em {nome} — "
                                 "ela ignora a RLS; use a chave anon e revogue esta no painel")


VAZIAS = {'a', 'o', 'as', 'os', 'um', 'uma', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na',
          'nos', 'nas', 'e', 'ou', 'que', 'com', 'para', 'por', 'ao', 'aos', 'se', 'sua', 'seu',
          'suas', 'seus', 'qual', 'é', 'ser', 'não', 'sobre', 'entre', 'como', 'mais', 'menos',
          'pelo', 'pela', 'pelos', 'pelas'}


def _tokens(t):
    """Número nunca é descartado por tamanho, mesmo com 1-2 dígitos: em questão
    de aritmética é o número que distingue um fato do outro ("3 × 4" vs
    "3 × 8"). Cortá-los pela mesma regra de tamanho das palavras (>2
    caracteres) fazia toda questão de Tabuada colapsar no mesmo token só
    ("quanto"), tratando dezenas de fatos aritméticos diferentes como se
    fossem a mesma pergunta repetida."""
    limpo = re.sub(r'[^\w\s]', ' ', t.lower(), flags=re.UNICODE)
    return {p for p in limpo.split() if p.isdigit() or (len(p) > 2 and p not in VAZIAS)}


def _norm_resp(t):
    """Caixa, pontuação e espaço não distinguem um fato de outro."""
    return re.sub(r'\s+', ' ', re.sub(r'[^\w\s]', '', t.lower(), flags=re.UNICODE)).strip()


def valida_redundancia(B):
    """Princípio 1.5: dois cartões que cobram o MESMO FATO competem entre si.

    Os limiares saíram de medição no banco de 946 questões, não de chute:

    - "mesma resposta correta" sozinho dá 10 pares, TODOS legítimos — sen(30°)
      e cos(60°) valem 1/2, atropina é antídoto de organofosforado E droga da
      bradicardia. Sozinho é 100% ruído e não serve de regra.
    - "enunciado parecido" sozinho também não serve: fórmula repetida de
      enunciado ("regência do verbo assistir/visar/aspirar") é boa prática.

    Sobra a combinação, que hoje não ocorre nenhuma vez no banco. Por isso é
    aviso, nunca erro: quando dispara, pede olho humano; não pode incomodar.
    """
    meta = {q['id']: (_tokens(q.get('q', '')), _norm_resp(q['o'][q['c']]))
            for q in B if q.get('o') and isinstance(q.get('c'), int)}
    grupos = collections.defaultdict(list)
    for q in B:
        if q['id'] in meta:
            grupos[(q.get('m'), q.get('t'))].append(q)

    for itens in grupos.values():
        for i in range(len(itens)):
            for j in range(i + 1, len(itens)):
                ta, ca = meta[itens[i]['id']]
                tb, cb = meta[itens[j]['id']]
                if not ta or not tb:
                    continue
                sim = len(ta & tb) / len(ta | tb)
                par = f"[{itens[i]['id']}] e [{itens[j]['id']}]"
                if sim >= 0.85 and ca == cb:
                    avisos.append(f"redundância provável {par}: enunciados {sim*100:.0f}% parecidos "
                                  "E mesma resposta certa. Testam o mesmo fato? Ver princípio 1.5")
                elif sim >= 0.90:
                    avisos.append(f"{par}: enunciados {sim*100:.0f}% parecidos (respostas diferentes). "
                                  "Confirme que o fato cobrado é outro")


def carrega_rascunho(B, caminho):
    """Junta cartões candidatos ao banco em memória, sem gravar nada.

    Existe para que toda regra deste arquivo — viés, formatação, id duplicado,
    fonte, matéria — alcance a questão ANTES de ela ser gravada. A ordem antiga
    era escrever no banco e só então descobrir o que o validador reprova; o
    desfazer manual disso já corrompeu o banco por encoding uma vez."""
    if not os.path.exists(caminho):
        print(f"ERRO: rascunho não encontrado: {caminho}")
        sys.exit(1)
    cands = json.load(open(caminho, encoding='utf-8')) or []
    if isinstance(cands, dict):
        cands = [cands]
    ativas = materias_ativas()
    for q in cands:
        if q.get('id'):
            erros.append("rascunho: questão não deve trazer 'id' — ele é calculado do enunciado ao incorporar")
        else:
            q['id'] = id_questao(q.get('q', ''))
        # Cartão novo só entra em matéria que alguém pode estudar hoje. A regra
        # é sobre ESCREVER, não sobre guardar: o banco de matéria sem concurso
        # ativo nem avulsa declarada fica intacto (regra 12), mas escrever mais
        # para ela é trabalho que ninguém vê — enquanto matéria ativa tem item
        # de edital sem cartão.
        if q.get('m') and ativas and q['m'] not in ativas:
            erros.append(f"rascunho: matéria '{q['m']}' não é referenciada por nenhum concurso de "
                         "concursos.json nem marcada \"avulsa\": true em banco/materias.json — "
                         "cartão novo só entra em matéria ativa (regra 12). Se o concurso vai "
                         "voltar, cadastre-o primeiro; se é conteúdo avulso de propósito, marque "
                         "\"avulsa\": true na matéria")
        # 'eo' passou de sempre-que-possível pra passo obrigatório do processo
        # de escrever cartão NOVO (PADRAO-DOS-CARTOES.md §1.4.1): não precisa
        # ter nota em toda posição (posição vazia continua válida — nem todo
        # distrator merece explicação), mas o campo precisa EXISTIR, provando
        # que quem escreveu decidiu conscientemente, alternativa por
        # alternativa, em vez de esquecer o passo inteiro. Não retroage — só
        # roda em --rascunho, nunca contra o banco já gravado (regra 9).
        if 'eo' not in q:
            erros.append(f"rascunho: questão '{q.get('q','?')[:50]}...' sem 'eo' — decida por "
                         "alternativa se vale nota (\"\" é válido pra quem não merece), mas o "
                         "campo precisa existir. Ver PADRAO-DOS-CARTOES.md §1.4.1")
        # Todo cartão NOVO sai nos dois padrões (pedido dele, 25/12: "todo
        # cartão criado a partir de agora seja feito em dois padrões. O atual e
        # o de certo e errado"). Como o 'eo', não retroage: só roda em
        # --rascunho; o banco anterior segue em múltipla escolha até ganhar o
        # 'ce' por patch (explicar-alternativas.ps1). PADRAO-DOS-CARTOES §1.11.
        if 'ce' not in q:
            erros.append(f"rascunho: questão '{q.get('q','?')[:50]}...' sem 'ce' — todo cartão novo "
                         "sai também em certo e errado: duas afirmativas sobre o mesmo fato, uma "
                         "certa e uma errada. Ver PADRAO-DOS-CARTOES.md §1.11")
        # Quem diz de onde vem o fato é o 'f'. No enunciado, "segundo a
        # apostila" vira parte do que se decora e não vale nada fora do curso;
        # fato de norma cita a norma (PADRAO-DOS-CARTOES.md §1.9.5). Só para
        # cartão novo: o banco antigo é corrigido por reescrever-questoes.ps1.
        m_mat = MATERIAL_NO_ENUNCIADO.search(q.get('q', ''))
        if m_mat:
            erros.append(f"rascunho: questão '{q.get('q','?')[:50]}...' cita o material didático "
                         f"no enunciado (\"{m_mat.group(0)}\") — a fonte vai no 'f'; se o fato é "
                         "de norma, cite a norma. Ver PADRAO-DOS-CARTOES.md §1.9.5")
        # Nota igual em duas alternativas erradas não explica nenhuma das duas
        # ("Errada: não é o motivo." três vezes). Vazio continua valendo.
        notas = [n.strip() for i, n in enumerate(q.get('eo') or []) if i != q.get('c') and n and n.strip()]
        repetidas = sorted({n for n in notas if notas.count(n) > 1})
        if repetidas:
            erros.append(f"rascunho: questão '{q.get('q','?')[:50]}...' repete a mesma nota em "
                         f"alternativas diferentes (\"{repetidas[0][:40]}\") — diga o que cada "
                         "uma é de verdade, ou deixe \"\". Ver PADRAO-DOS-CARTOES.md §1.9.3")
        B.append(q)
    print(f"Rascunho: {len(cands)} candidato(s) avaliados junto do banco (nada foi gravado)\n")
    return B


def so_pontuacao_mudou(antes, depois):
    """True se a correta segue a mesma, a menos de travessão e de vírgula, ponto
    e vírgula ou dois-pontos. Entre dígitos a marca fica, porque ali ela é parte
    do valor: "1,5" e "15" são respostas diferentes, e "3:4" é uma razão. Hífen e
    meia-risca também ficam, porque em Matemática são sinal de menos."""
    def nucleo(texto):
        if not isinstance(texto, str):
            return None
        sem_marca = re.sub(r'—|(?<!\d)[,;:]|[,;:](?!\d)', ' ', texto)
        return ' '.join(sem_marca.split())
    return nucleo(antes) == nucleo(depois)


def carrega_patches(B, caminho):
    """Aplica em memória, sobre cartão que JÁ EXISTE no banco, os campos que
    não entram no id: 'eo' (explicação por alternativa), 'n' (nível do cartão
    dentro do tópico), 'o' (as alternativas), 's' (subtópico), 'c' (índice da
    correta), 'e' (explicação principal), 't' (tópico), 'f' (fonte) e
    'img'/'alt' (figura do enunciado) — usado por
    explicar-alternativas.ps1.

    Mesmo motivo do carrega_rascunho: toda regra deste arquivo precisa
    alcançar a mudança ANTES dela ser gravada. Diferença aqui é que a questão
    já existe — o patch só altera campos de um objeto que valida_questoes já
    vai conferir do mesmo jeito que confere qualquer outro cartão.

    Os sete campos passam pelo mesmo caminho de propósito: é isso que evita
    um QUINTO script de gravação, que a regra 9 do CLAUDE.md proíbe. Cada
    patch traz um ou mais desses campos; campo ausente não mexe no cartão.
    's' e 't' não têm checagem própria aqui além da de 't': valida_questoes já
    confere 's' != 't' em qualquer cartão do banco, incluindo o patchado.

    'o' tem um perigo que 'eo' e 'n' não têm: 'c' é o ÍNDICE da correta, não o
    texto dela. Um patch que reordene as alternativas, ou que reescreva a
    correta, muda silenciosamente qual resposta o app considera certa — para
    todo mundo, sem nada no diff que grite. Por isso a regra abaixo, que é
    mecânica e não documental: SE o patch não traz 'c' também, ele precisa
    devolver a correta IDÊNTICA e na MESMA posição — sobra exatamente o que a
    seção de viés do CLAUDE.md manda fazer, reescrever distrator, nunca
    encurtar a correta. A única folga é a pontuação (so_pontuacao_mudou):
    travessão só na correta também entrega a resposta. Quando a auditoria confirma que a resposta MARCADA
    está errada (não é viés, é erro de fato), 'c' pode ser corrigido — mas só
    junto com 'e' nova: a explicação antiga quase certamente não justifica a
    resposta nova, e um 'c' trocado sem 'e' reescrita vira cartão que aponta
    pra resposta certa com explicação da errada."""
    if not os.path.exists(caminho):
        print(f"ERRO: patches não encontrado: {caminho}")
        sys.exit(1)
    patches = json.load(open(caminho, encoding='utf-8')) or []
    if isinstance(patches, dict):
        patches = [patches]
    por_id = {q['id']: q for q in B}
    aplicados = 0
    campos_validos = ('eo', 'n', 'o', 's', 'c', 'e', 't', 'f', 'img', 'alt', 'ce')
    for p in patches:
        pid = p.get('id')
        if not pid or pid not in por_id:
            erros.append(f"patches: id '{pid}' não existe no banco")
            continue
        if not any(k in p for k in campos_validos):
            erros.append(f"patches: id '{pid}' não traz nenhum campo aplicável "
                         f"({', '.join(campos_validos)}) — nada a aplicar")
            continue
        falhou = False
        if 'o' in p:
            atual, novo = por_id[pid]['o'], p.get('o')
            if not isinstance(novo, list) or len(novo) != len(atual):
                erros.append(f"patches: id '{pid}': 'o' precisa ter as mesmas "
                             f"{len(atual)} alternativas (veio {len(novo) if isinstance(novo, list) else type(novo).__name__})")
                falhou = True
            elif 'c' not in p:
                c = por_id[pid]['c']
                if not so_pontuacao_mudou(atual[c], novo[c]):
                    erros.append(f"patches: id '{pid}': a alternativa correta (índice {c}) "
                                 "mudou de texto ou de posição — patch de 'o' sem 'c' só pode "
                                 "reescrever distrator ou trocar pontuação da correta")
                    falhou = True
            if not falhou:
                por_id[pid]['o'] = novo
        if falhou:
            continue
        if 'c' in p:
            novo_c = p.get('c')
            o_final = por_id[pid]['o']
            if not isinstance(novo_c, int) or isinstance(novo_c, bool) or novo_c < 0 or novo_c >= len(o_final):
                erros.append(f"patches: id '{pid}': 'c' precisa ser um índice inteiro entre 0 e {len(o_final)-1}")
                continue
            if 'e' not in p:
                erros.append(f"patches: id '{pid}': patch de 'c' precisa vir junto com 'e' — "
                             "a explicação antiga não justifica a resposta nova")
                continue
            por_id[pid]['c'] = novo_c
        if 'e' in p:
            por_id[pid]['e'] = p.get('e')
        if 't' in p:
            novo_t = p.get('t')
            if not isinstance(novo_t, str) or not novo_t.strip():
                erros.append(f"patches: id '{pid}': 't' não pode ser vazio")
                continue
            por_id[pid]['t'] = novo_t
        if 'f' in p:
            # 'f' é obrigatório no cartão (CLAUDE.md, "Formato do banco"), então
            # patch que a esvazie é erro aqui e não só lá adiante: a mensagem
            # fica no campo certo em vez de sair como "[id] sem fonte"
            nova_f = p.get('f')
            if not isinstance(nova_f, str) or not nova_f.strip():
                erros.append(f"patches: id '{pid}': 'f' não pode ser vazio — fonte é obrigatória")
                continue
            por_id[pid]['f'] = nova_f
        if 'eo' in p:
            por_id[pid]['eo'] = p.get('eo')
        if 'n' in p:
            por_id[pid]['n'] = p.get('n')
        if 'ce' in p:
            por_id[pid]['ce'] = p.get('ce')
        if 's' in p:
            por_id[pid]['s'] = p.get('s')
        # 'img'/'alt' (§1.8): trocar a figura é correção livre, como trocar
        # alternativa — não entra no id. 'img' vazio/null REMOVE a figura e o
        # 'alt' junto; valida_imagens confere o resultado como qualquer cartão.
        if 'img' in p:
            if p.get('img'):
                por_id[pid]['img'] = p.get('img')
            else:
                por_id[pid].pop('img', None)
                por_id[pid].pop('alt', None)
        if 'alt' in p and p.get('img', True):
            por_id[pid]['alt'] = p.get('alt')
        aplicados += 1
    print(f"Patches: {aplicados} de {len(patches)} aplicado(s) em memória (nada foi gravado)\n")
    return B


def grava_versao():
    """banco/versao.json: impressão de cada arquivo de dados. O app compara com
    o que leu e avisa quando chega questão nova (index.html, AVISO DE QUESTÕES
    NOVAS). É SHA-1 do texto sem \\r, 10 hex, igual ao impressao() de lá."""
    with open(os.path.join(BANCO_DIR, 'materias.json'), encoding='utf-8-sig') as f:
        guardadas = {m['id'] + '.json' for m in json.load(f) if m.get('guardada')}
    nomes = ['concursos.json']
    for pasta in ('banco', 'banco/resumos'):
        for nome in os.listdir(os.path.join(os.path.dirname(BANCO_DIR), pasta)):
            if nome.endswith('.json') and nome not in guardadas and nome != 'versao.json':
                nomes.append(pasta + '/' + nome)
    arquivos = {}
    for nome in sorted(nomes):
        with open(os.path.join(os.path.dirname(BANCO_DIR), nome), 'rb') as f:
            texto = f.read().decode('utf-8-sig').replace('\r', '')
        arquivos[nome] = hashlib.sha1(texto.encode('utf-8')).hexdigest()[:10]
    novo = json.dumps({'arquivos': arquivos}, indent=1) + '\n'
    destino = os.path.join(BANCO_DIR, 'versao.json')
    antigo = None
    if os.path.exists(destino):
        with open(destino, encoding='utf-8') as f:
            antigo = f.read().replace('\r', '')
    if novo != antigo:
        with open(destino, 'w', encoding='utf-8', newline='\n') as f:
            f.write(novo)
        print("banco/versao.json atualizado: inclua no mesmo commit.")


def main():
    B, fonte = carrega_banco()
    if B is None:
        for e in erros:
            print("ERRO:", e)
        sys.exit(1)

    # --rascunho <arquivo>: avalia candidatos como se já estivessem no banco
    rascunho = None
    if '--rascunho' in sys.argv:
        i = sys.argv.index('--rascunho')
        alvo = sys.argv[i + 1] if i + 1 < len(sys.argv) else 'rascunho.json'
        if not os.path.isabs(alvo):
            alvo = os.path.join(os.path.dirname(os.path.abspath(__file__)), alvo)
        B = carrega_rascunho(B, alvo)
        rascunho = alvo

    # --patches <arquivo>: aplica eo em memória sobre cartão existente
    if '--patches' in sys.argv:
        i = sys.argv.index('--patches')
        alvo = sys.argv[i + 1] if i + 1 < len(sys.argv) else 'explicacoes.json'
        if not os.path.isabs(alvo):
            alvo = os.path.join(os.path.dirname(os.path.abspath(__file__)), alvo)
        B = carrega_patches(B, alvo)

    valida_js(fonte)
    valida_motor(rascunho)
    ids = valida_questoes(B)
    valida_imagens(B)
    valida_migracao(B, ids)
    valida_topicos(B, materias)
    valida_resumos(B, materias)
    valida_glossario(B)
    valida_requisitos(B, materias)
    valida_escadas(B)
    valida_redundancia(B)
    valida_concursos(B)

    print(f"\nBanco: {len(B)} questões em {len(materias)} matérias")
    for m in materias:
        qs = [q for q in B if q['m'] == m['id']]
        tops = collections.Counter(q['t'] for q in qs)
        subs = {q['s'] for q in qs if q.get('s')}
        print(f"  {len(qs):4}q  {len(tops):3} tópicos  {len(subs):3} subtópicos   {m['nome']}")
        for t, n in tops.most_common():
            ns = len({q['s'] for q in qs if q['t'] == t and q.get('s')})
            print(f"        {n:4}  {t}" + (f"  ({ns} subtópicos)" if ns else ""))
    print("\nVieses:")
    mede_vies(B)
    confere_versao()
    confere_supabase()
    confere_chave_secreta()

    print()
    for a in avisos:
        print("aviso:", a)
    if erros:
        for e in erros[:40]:
            print("ERRO:", e)
        if len(erros) > 40:
            print(f"... e mais {len(erros)-40} erros")
        print(f"\n{len(erros)} erro(s). Não publicar.")
        sys.exit(1)
    # rascunho e patches só existem em memória: a impressão é do que está no disco
    if '--rascunho' not in sys.argv and '--patches' not in sys.argv:
        grava_versao()
    print("Sem erros. Pode publicar.")


if __name__ == '__main__':
    main()
