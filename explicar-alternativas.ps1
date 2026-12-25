# Grava 'eo' (explicação por alternativa), 'n' (nível), 'o' (alternativas,
# para corrigir viés), 's' (subtópico), 'c' (índice da correta), 'e'
# (explicação principal), 't' (tópico), 'f' (fonte) e/ou 'img'/'alt' (figura
# do enunciado) em cartão que JÁ EXISTE no banco,
# casando por id — só se o validador passar. Terceiro e último script
# autorizado a escrever em banco/*.json (regra 9 do CLAUDE.md); os outros
# dois (incorporar-rascunho.ps1, incorporar-propostas.ps1) ACRESCENTAM
# questão nova, este só ACRESCENTA/ALTERA CAMPOS de uma que já existe.
#
# A disciplina é a mesma dos outros dois:
#   1. NADA é gravado antes de `validar.ps1 -Patches` passar limpo, com o
#      patch aplicado em memória contra o banco inteiro. `validar.ps1` é só
#      o invólucro do `validar.py`, então o gate é o validador inteiro, não
#      uma cópia enfraquecida das regras.
#   2. Casa por id: id que não existe no banco é erro, não é silenciosamente
#      ignorado.
#   3. Não faz commit nem mexe em VERSAO — as duas etapas continuam manuais.
#
# Uso:
#   .\explicar-alternativas.ps1 -DryRun     mostra o que faria, não grava
#   .\explicar-alternativas.ps1             grava, se o validador passar
#   .\explicar-alternativas.ps1 -Arquivo outro.json
#   .\explicar-alternativas.ps1 -DoSupabase puxa as correções APROVADAS na
#       caixa de entrada do app (tabela `correcoes`, schema.sql 8.5), escreve
#       em explicacoes.json e segue pelo caminho normal. Pede a chave SECRETA,
#       igual ao incorporar-propostas.ps1, e marca `incorporada_em` no fim.
#
#       Antes de aceitar cada uma, confere o `antes` que o editor guardou
#       contra o banco de HOJE: campo que mudou no meio do caminho é recusado
#       e segue pendente no servidor, em vez de desfazer em silêncio o que
#       outra pessoa corrigiu.
#
# Formato de explicacoes.json: array de {id, ...}, com um ou mais destes:
#   eo  array do mesmo tamanho de 'o' (string vazia pula a posição).
#       Ver PADRAO-DOS-CARTOES.md seção 1.4.1.
#   n   nível do cartão dentro do tópico (1 a 9).
#   o   as alternativas, para corrigir viés de comprimento reescrevendo
#       DISTRATOR. Sem 'c' no mesmo patch, a correta tem de vir igual e na
#       mesma posição, a menos de pontuação (travessão, vírgula, ponto e
#       vírgula, dois-pontos): 'c' é índice, não texto, e trocar a ordem mudaria a
#       resposta certa sem aparecer no diff. Quem reprova isso é o
#       validar.py — mexeu na correta sem avisar, não grava. Mandando 'o',
#       mande o 'eo' junto: eo[i] explica o[i], e distrator novo com
#       explicação velha vira cartão que ensina errado.
#   s   subtópico (substitui o que o cartão já tinha; string vazia REMOVE o
#       subtópico). Não pode repetir o 't' do cartão — quem reprova é o
#       validar.py de sempre (valida_questoes), nenhuma checagem nova aqui.
#   c   índice da alternativa correta — só para quando a AUDITORIA confirma
#       que a resposta marcada está factualmente errada (não é viés de
#       comprimento, é erro de fato). Exige 'e' no mesmo patch: a explicação
#       antiga quase certamente não justifica a resposta nova, e 'c' sem 'e'
#       reescrita vira cartão que aponta pra resposta certa com explicação da
#       errada. validar.py recusa 'c' sem 'e' junto.
#   e   explicação principal (substitui a que o cartão já tinha).
#   f   fonte (substitui a que o cartão já tinha). Não pode ficar vazia — a
#       fonte é obrigatória, e o validar.py recusa patch que a esvazie.
#   t   tópico (substitui o que o cartão já tinha) — para corrigir cartão
#       classificado no tópico errado (ex.: rótulo que devia ser subtópico
#       virou tópico, ou tópico que não existe na árvore do banco). Mesma
#       checagem de sempre contra 's' != 't', nenhuma nova aqui.
#   img caminho da figura do enunciado, relativo a banco/
#       ("img/<matéria>/<nome>.svg"). Não entra no id: trocar a figura é
#       correção livre. String vazia REMOVE a figura e o 'alt' junto.
#   alt descrição da figura em texto — obrigatória quando há 'img'.
#       Ver PADRAO-DOS-CARTOES.md §1.8.
#
# Rodar de novo com o mesmo id SUBSTITUI o 'eo' anterior (idempotente) — útil
# na calibração, quando a nota de uma alternativa precisa ser reescrita antes
# de fechar o lote.
#
# ATENÇÃO ao editar: arquivos .ps1 com acentos precisam de UTF-8 COM BOM,
# senão o PowerShell 5.1 os lê como ANSI e o parser quebra (regra 6).

param(
  [switch]$DryRun,
  [switch]$DoSupabase,
  [string]$Arquivo = 'explicacoes.json'
)

$ErrorActionPreference = 'Stop'
$raiz = $PSScriptRoot
$dir  = Join-Path $raiz 'banco'

$arqP = if ([System.IO.Path]::IsPathRooted($Arquivo)) { $Arquivo } else { Join-Path $raiz $Arquivo }

# ---- 0. -DoSupabase: puxa as correcoes aprovadas e monta o arquivo de patches ----
#
# So monta o ARQUIVO; dai pra frente o caminho e o mesmo de sempre (validador,
# gravacao, esvaziar). Reaproveitar em vez de duplicar e o que mantem uma
# unica porta de escrita — a regra 9 segue com tres scripts.
$idsCorrecao = @()
if ($DoSupabase) {
  $supaJson = Join-Path $raiz 'supabase.json'
  if (-not (Test-Path $supaJson)) { throw "supabase.json nao encontrado" }
  $supa = Get-Content $supaJson -Raw | ConvertFrom-Json
  if (-not $supa.url -or $supa.url -like '*SEU-PROJETO*') {
    throw "supabase.json ainda nao tem a URL de verdade"
  }

  $chave = $env:SUPABASE_SERVICE_ROLE
  if (-not $chave) {
    $segura = Read-Host "Cole a chave SECRETA do Supabase (sb_secret_...)" -AsSecureString
    $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($segura)
    $chave = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
  if ($chave -notlike 'sb_secret_*') {
    throw "isso nao parece a chave secreta (sb_secret_...) — confira se nao colou a publica"
  }
  $headers = @{ apikey = $chave; Authorization = "Bearer $chave" }

  $url = $supa.url.TrimEnd('/') + '/rest/v1/correcoes?status=eq.aprovada&incorporada_em=is.null&select=*'
  $correcoes = @(Invoke-RestMethod -Uri $url -Headers $headers -Method Get)
  if ($correcoes.Count -eq 0) {
    Write-Host "Nenhuma correcao aprovada pendente de incorporacao."
    exit 0
  }
  Write-Host "$($correcoes.Count) correcao(oes) aprovada(s) para incorporar.`n"

  # indice id -> cartao, pra conferir o `antes` contra o banco de HOJE
  $porIdBanco = @{}
  foreach ($m in (Get-Content (Join-Path $dir 'materias.json') -Raw | ConvertFrom-Json)) {
    $arqM = Join-Path $dir "$($m.id).json"
    if (-not (Test-Path $arqM)) { continue }
    foreach ($q in (Get-Content $arqM -Raw | ConvertFrom-Json)) { $porIdBanco[$q.id] = $q }
  }

  # Compara por JSON compacto: cobre array ('o', 'eo') e escalar do mesmo
  # jeito, sem uma regra por tipo.
  function Mesmo-Valor($a, $b) {
    $ja = if ($null -eq $a) { 'null' } else { $a | ConvertTo-Json -Compress -Depth 5 }
    $jb = if ($null -eq $b) { 'null' } else { $b | ConvertTo-Json -Compress -Depth 5 }
    return $ja -eq $jb
  }

  $aceitos = @(); $recusados = 0
  foreach ($cor in $correcoes) {
    $q = $porIdBanco[$cor.questao_id]
    if (-not $q) {
      Write-Host "  PULANDO [$($cor.questao_id)]: id nao existe no banco atual (removido, ou enunciado reescrito)" -ForegroundColor Yellow
      $recusados++; continue
    }

    # DERIVA: o `antes` guardado na edicao tem de bater com o banco de agora.
    # Se nao bate, alguem mexeu no cartao no meio do caminho e aplicar por cima
    # desfaria aquilo em silencio — recusa e deixa pra decisao humana.
    $divergiu = $null
    foreach ($campo in $cor.antes.PSObject.Properties.Name) {
      $atual = if ($q.PSObject.Properties.Name -contains $campo) { $q.$campo } else { $null }
      # 's' e 'n' ausentes no cartao valem "" e null, como o editor registrou
      if ($campo -eq 's' -and $null -eq $atual) { $atual = '' }
      if (-not (Mesmo-Valor $atual $cor.antes.$campo)) { $divergiu = $campo; break }
    }
    if ($divergiu) {
      Write-Host "  PULANDO [$($cor.questao_id)]: o campo '$divergiu' mudou no banco desde a correcao" -ForegroundColor Yellow
      Write-Host "     esperado: $($cor.antes.$divergiu | ConvertTo-Json -Compress -Depth 5)"
      Write-Host "     no banco: $((if ($q.PSObject.Properties.Name -contains $divergiu) { $q.$divergiu } else { $null }) | ConvertTo-Json -Compress -Depth 5)"
      $recusados++; continue
    }

    $aceitos += $cor.patch
    $idsCorrecao += $cor.id
  }

  if ($aceitos.Count -eq 0) {
    Write-Host "`nNenhuma correcao aplicavel ($recusados recusada(s) por divergencia). Nada gravado."
    exit 1
  }
  if ($recusados -gt 0) {
    Write-Host "`n$recusados correcao(oes) recusada(s) por divergencia — seguem pendentes no servidor.`n"
  }

  # grava no arquivo de patches e segue pelo caminho normal
  $json = if ($aceitos.Count -eq 1) { "[`n" + ($aceitos[0] | ConvertTo-Json -Compress -Depth 5) + "`n]" }
          else { $aceitos | ConvertTo-Json -Depth 5 }
  [System.IO.File]::WriteAllText($arqP, $json + "`n", (New-Object System.Text.UTF8Encoding $false))
  Write-Host "$($aceitos.Count) correcao(oes) escrita(s) em $Arquivo.`n"
}

if (-not (Test-Path $arqP)) { throw "patches não encontrado: $arqP" }

$raw = [System.IO.File]::ReadAllText($arqP, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
# @(...) por fora do if inteiro: com EXATAMENTE um patch, o próprio
# if/elseif/else desembrulha o array pra um objeto solto (pipeline do
# PowerShell 5.1), e $patches.Count usado abaixo viraria $null — ver
# incorporar-rascunho.ps1 pro mesmo caso.
$patches = @( if ($null -eq $raw) { @() } elseif ($raw -is [Array]) { $raw } else { @($raw) } )
if ($patches.Count -eq 0) {
  Write-Host "explicacoes.json vazio — nada a incorporar."
  exit 0
}

# ids repetidos no próprio arquivo são erro de digitação do lote, não do
# banco — pegar aqui evita um patch pisar no outro em silêncio
$vistos = @{}
foreach ($p in $patches) {
  if ($vistos.ContainsKey($p.id)) { throw "id '$($p.id)' aparece duas vezes em $Arquivo" }
  $vistos[$p.id] = $true
}

# ---- 1. o validador de verdade decide -----------------------------------------
Write-Host "Rodando validar.ps1 -Patches $Arquivo ...`n"
$saida = & powershell -ExecutionPolicy Bypass -File (Join-Path $raiz 'validar.ps1') -Patches $Arquivo 2>&1
$codigo = $LASTEXITCODE
$saida | ForEach-Object { Write-Host $_ }

if ($codigo -ne 0) {
  Write-Host "`nNADA foi gravado: o validador reprovou os patches acima."
  Write-Host "Corrija $Arquivo e rode de novo."
  exit 1
}

if ($DryRun) {
  Write-Host "`n-DryRun: $($patches.Count) cartão(ões) seria(m) alterado(s). Nada gravado."
  exit 0
}

# ---- 2. acha em qual banco/<matéria>.json cada id mora ------------------------
$materias = [System.IO.File]::ReadAllText((Join-Path $dir 'materias.json'), [System.Text.Encoding]::UTF8) | ConvertFrom-Json
# Um patch traz 'eo', 'n', 'o', 's', 'c', 'e', 't', 'f', 'img', 'alt', 'ce', ou uma combinação. Guardo
# em mapas separados porque campo ausente no patch NÃO pode apagar o que o
# cartão já tem — quem só define 'n' não deve perder o 'eo' escrito antes, e
# vice-versa.
#
# 'o' (as alternativas) entra por aqui para corrigir viés de comprimento:
# reescrever distrator curto demais, que denuncia a correta por ser a única
# frase longa. 'c' entra para corrigir resposta marcada errada de fato (não
# viés). Quem garante que o patch de 'o' sem 'c' não troca a correta de
# lugar, e que todo patch de 'c' vem com 'e' nova junto, é o validar.py, que
# roda logo acima — este script não reimplementa essa checagem (regra 9).
$eoPorId = @{}; $nPorId = @{}; $oPorId = @{}; $sPorId = @{}; $cPorId = @{}; $ePorId = @{}; $tPorId = @{}; $fPorId = @{}; $imgPorId = @{}; $altPorId = @{}; $cePorId = @{}; $alvos = @{}
foreach ($p in $patches) {
  $campos = $p.PSObject.Properties.Name
  if ($campos -contains 'eo') { $eoPorId[$p.id] = @($p.eo) }
  if ($campos -contains 'n')  { $nPorId[$p.id]  = [int]$p.n }
  if ($campos -contains 'o')  { $oPorId[$p.id]  = @($p.o) }
  if ($campos -contains 's')  { $sPorId[$p.id]  = [string]$p.s }
  if ($campos -contains 'c')  { $cPorId[$p.id]  = [int]$p.c }
  if ($campos -contains 'e')  { $ePorId[$p.id]  = [string]$p.e }
  if ($campos -contains 't')  { $tPorId[$p.id]  = [string]$p.t }
  if ($campos -contains 'f')  { $fPorId[$p.id]  = [string]$p.f }
  if ($campos -contains 'img') { $imgPorId[$p.id] = [string]$p.img }
  if ($campos -contains 'alt') { $altPorId[$p.id] = [string]$p.alt }
  if ($campos -contains 'ce')  { $cePorId[$p.id]  = @($p.ce) }   # versão certo e errado (PADRAO §1.11)
  $alvos[$p.id] = $true
}

$alterados = 0
foreach ($m in $materias) {
  $arq = Join-Path $dir "$($m.id).json"
  if (-not (Test-Path $arq)) { continue }
  $linhas = [System.IO.File]::ReadAllLines($arq, [System.Text.Encoding]::UTF8)
  $mudouArquivo = $false

  for ($i = 0; $i -lt $linhas.Count; $i++) {
    $l = $linhas[$i].Trim().TrimEnd(',')
    if (-not $l.StartsWith('{')) { continue }
    $q = $l | ConvertFrom-Json
    if (-not $alvos.ContainsKey($q.id)) { continue }

    # regrava na MESMA ordem de campos do banco, com 'n' e 'eo' por último — é
    # o mesmo padrão de reescrever-questoes.ps1, pelo mesmo motivo: garante
    # formatação previsível em vez de depender da ordem que ConvertFrom-Json
    # devolveu as propriedades
    $campoQ = $q.PSObject.Properties.Name
    $tFinal = if ($tPorId.ContainsKey($q.id)) { $tPorId[$q.id] } else { $q.t }
    $obj = [ordered]@{ id = $q.id; m = $q.m; t = $tFinal }
    if ($sPorId.ContainsKey($q.id)) {
      if ($sPorId[$q.id]) { $obj.s = $sPorId[$q.id] }   # string vazia = remove
    } elseif ($campoQ -contains 's' -and $q.s) { $obj.s = $q.s }
    $obj.q = $q.q
    # figura do enunciado: patch substitui, 'img' vazio remove figura e 'alt'
    # juntos, ausência preserva — mesma regra de 's'
    $imgFinal = if ($imgPorId.ContainsKey($q.id)) { $imgPorId[$q.id] } elseif ($campoQ -contains 'img') { $q.img } else { '' }
    if ($imgFinal) {
      $obj.img = $imgFinal
      $obj.alt = if ($altPorId.ContainsKey($q.id)) { $altPorId[$q.id] } else { $q.alt }
    }
    if ($oPorId.ContainsKey($q.id)) { $obj.o = $oPorId[$q.id] } else { $obj.o = @($q.o) }
    $obj.c = if ($cPorId.ContainsKey($q.id)) { $cPorId[$q.id] } else { [int]$q.c }
    $obj.e = if ($ePorId.ContainsKey($q.id)) { $ePorId[$q.id] } else { $q.e }
    $obj.f = if ($fPorId.ContainsKey($q.id)) { $fPorId[$q.id] } else { $q.f }
    # o que o patch não trouxe é preservado do cartão original
    if ($nPorId.ContainsKey($q.id))      { $obj.n = $nPorId[$q.id] }
    elseif ($campoQ -contains 'n')       { $obj.n = [int]$q.n }
    if ($eoPorId.ContainsKey($q.id))     { $obj.eo = $eoPorId[$q.id] }
    elseif ($campoQ -contains 'eo')      { $obj.eo = @($q.eo) }
    if ($cePorId.ContainsKey($q.id))     { $obj.ce = $cePorId[$q.id] }
    elseif ($campoQ -contains 'ce')      { $obj.ce = @($q.ce) }

    $virgula = if ($linhas[$i].TrimEnd().EndsWith(',')) { ',' } else { '' }
    $linhas[$i] = ($obj | ConvertTo-Json -Compress -Depth 5) + $virgula
    $mudouArquivo = $true
    $alterados++
    $vistos.Remove($q.id)
    Write-Host "  [$($q.id)] $($m.id)/$($q.t)"
  }

  if ($mudouArquivo) {
    [System.IO.File]::WriteAllText($arq, ($linhas -join "`n") + "`n", (New-Object System.Text.UTF8Encoding $false))
  }
}

# não deveria sobrar nenhum — o validador já confere id contra o banco, mas
# confere de novo aqui porque é o passo que decide gravar ou não
if ($vistos.Count -gt 0) {
  throw "id(s) aprovados no validador mas não encontrados na hora de gravar: $($vistos.Keys -join ', ')"
}

Write-Host "`n$alterados cartão(ões) alterado(s)."

# esvazia o arquivo de trabalho: o que foi incorporado não pode ser incorporado de novo
[System.IO.File]::WriteAllText($arqP, "[`n]`n", (New-Object System.Text.UTF8Encoding $false))
Write-Host "$Arquivo esvaziado."

# marca no servidor o que ja virou cartao — sem isso a proxima execucao
# puxaria as mesmas correcoes de novo. So depois de gravar de verdade: se a
# gravacao tivesse falhado, elas precisam continuar pendentes.
if ($DoSupabase -and $idsCorrecao.Count -gt 0) {
  $agora = (Get-Date).ToUniversalTime().ToString('o')
  $marcados = 0
  foreach ($idc in $idsCorrecao) {
    $u = $supa.url.TrimEnd('/') + "/rest/v1/correcoes?id=eq.$idc"
    try {
      Invoke-RestMethod -Uri $u -Headers ($headers + @{ 'Content-Type' = 'application/json'; Prefer = 'return=minimal' }) `
        -Method Patch -Body (@{ incorporada_em = $agora } | ConvertTo-Json -Compress) | Out-Null
      $marcados++
    } catch {
      Write-Host "  AVISO: nao consegui marcar a correcao $idc como incorporada: $($_.Exception.Message)" -ForegroundColor Yellow
    }
  }
  Write-Host "$marcados correcao(oes) marcada(s) como incorporada(s) no servidor."
}

Write-Host "Falta, à mão: validar.ps1, gerar-offline.ps1, VERSAO no sw.js, commit."
