/**
 * Palpite DAE de Jundiaí - back-end (Google Apps Script, web app).
 * Cada pessoa envia um palpite (número inteiro). O servidor grava o horário de Brasília,
 * com milésimos, e monta a aba "Ranking dos palpites".
 * O número real NUNCA passa pelo site: a organização digita na célula B1 da aba "Ranking dos palpites".
 */
const PLANILHA_ID = '1cPGKgPPLC2tN32Kmy3CtWtXDHui5TqzfEpdbwaXNzag';
const FUSO = 'America/Sao_Paulo';
const MAX_TEXTO = 60;            // nome e setor
const PALPITE_MIN = 0;
const PALPITE_MAX = 1000000;
const BLOQUEAR_APARELHO = true;  // false = só bloqueia por nome+setor (útil em testes)

const ABA_PALPITES = 'Palpites';
const ABA_RANKING = 'Ranking dos palpites';
const COLUNAS_PALPITES = ['horário (Brasília)', 'nome', 'setor', 'palpite', 'chave_nome', 'device_id', 'sessao_id', 'epoch_ms'];

/* ---------- entrada web ---------- */

function doGet() {
  return json_({ ok: true, servico: 'palpite-dae-jundiai' });
}

function doPost(e) {
  let d;
  try {
    d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, erro: 'json_invalido' });
  }
  if (!d || typeof d !== 'object') return json_({ ok: false, erro: 'json_invalido' });
  if (d.acao !== 'palpitar') return json_({ ok: false, erro: 'acao_invalida' });
  try {
    return json_(comTrava_(function () { return palpitar_(d); }));
  } catch (err) {
    return erroInterno_(err);
  }
}

/* ---------- ação ---------- */

function palpitar_(d) {
  const nome = limpaTexto_(d.nome), setor = limpaTexto_(d.setor);
  if (!nome) return { ok: false, erro: 'nome_invalido', mensagem: 'Digite seu nome (2 a ' + MAX_TEXTO + ' letras).' };
  if (!setor) return { ok: false, erro: 'setor_invalido', mensagem: 'Digite seu setor (2 a ' + MAX_TEXTO + ' letras).' };
  const palpite = d.palpite;
  if (!Number.isInteger(palpite) || palpite < PALPITE_MIN || palpite > PALPITE_MAX) {
    return { ok: false, erro: 'palpite_invalido', mensagem: 'Digite um número inteiro entre ' + PALPITE_MIN + ' e ' + PALPITE_MAX + '.' };
  }
  const dev = String(d.deviceId || '');
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(dev)) return { ok: false, erro: 'aparelho_invalido' };
  const chave = chave_(nome, setor);

  const linhas = lerPalpites_();
  for (let i = 0; i < linhas.length; i++) {
    const r = linhas[i];
    const mesmaChave = r[4] === chave;
    const mesmoAparelho = BLOQUEAR_APARELHO && r[5] === dev;
    if (!mesmaChave && !mesmoAparelho) continue;
    // mesma pessoa, no mesmo aparelho: devolve o palpite que já está gravado (rede que caiu na volta)
    if (mesmaChave && r[5] === dev) {
      return { ok: true, repetido: true, palpite: Number(r[3]), horario: horaCurta_(Number(r[7])) };
    }
    return { ok: false, erro: 'ja_palpitou' };
  }

  const agora = Date.now();
  getAba_(ABA_PALPITES).appendRow([formataHorario_(agora), nome, setor, palpite, chave, dev, Utilities.getUuid(), agora]);
  atualizarRanking_();
  return { ok: true, repetido: false, palpite: palpite, horario: horaCurta_(agora) };
}

/* ---------- ranking (aba da planilha) ---------- */

/**
 * Reescreve a aba "Ranking dos palpites" (dados a partir da linha 4). A célula B1 guarda o número real,
 * digitado pela organização. Sem número real: ordem de chegada. Com número real: menor diferença
 * primeiro e, no empate, quem enviou antes.
 */
function atualizarRanking_() {
  const sh = getAbaRanking_();
  const real = numeroReal_(sh);
  const linhas = lerPalpites_().map(function (r, i) {
    const palpite = Number(r[3]);
    return { horario: String(r[0]), nome: String(r[1]), setor: String(r[2]), palpite: palpite,
      epoch: Number(r[7]), ord: i, dif: real === null ? null : Math.abs(palpite - real) };
  });
  linhas.sort(function (a, b) {
    return (real === null ? 0 : a.dif - b.dif) || a.epoch - b.epoch || a.ord - b.ord;
  });
  const saida = linhas.map(function (x, i) {
    let obs = '';
    if (real !== null && i > 0 && linhas[i - 1].dif === x.dif) {
      obs = (linhas[i - 1].palpite === x.palpite ? 'mesmo palpite' : 'mesma distância') + ': vale quem enviou antes';
    }
    if (real !== null && x.dif === 0 && !obs) obs = 'acertou o número';
    return [i + 1, x.horario, x.nome, x.setor, x.palpite, x.dif === null ? '' : x.dif, obs];
  });
  sh.getRange(4, 1, Math.max(sh.getMaxRows() - 3, 1), 7).clearContent();
  if (saida.length) {
    sh.getRange(4, 1, saida.length, 7).setValues(saida);
    sh.getRange(4, 2, saida.length, 1).setNumberFormat('@');
  }
}

function numeroReal_(sh) {
  const v = sh.getRange(1, 2).getValue();
  if (v === '' || v === null) return null;
  const n = Number(String(v).replace(',', '.'));
  return isFinite(n) ? n : null;
}

/** Gatilho instalável: reordena o ranking quando a organização digita ou muda o número real em B1. */
function aoEditar(e) {
  const r = e && e.range;
  if (!r || r.getSheet().getName() !== ABA_RANKING) return;
  if (r.getRow() > 2) return; // só B1 (e linha 2 por segurança) interessa
  comTrava_(function () { atualizarRanking_(); });
}

/* ---------- apoio ---------- */

function formataHorario_(ms) {
  return Utilities.formatDate(new Date(ms), FUSO, 'dd/MM/yyyy HH:mm:ss.SSS');
}
function horaCurta_(ms) {
  return Utilities.formatDate(new Date(ms), FUSO, 'HH:mm:ss');
}

function limpaTexto_(s) {
  if (typeof s !== 'string') return null;
  const t = s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length >= 2 && t.length <= MAX_TEXTO ? t : null;
}
function norm_(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
function chave_(nome, setor) { return norm_(nome) + '|' + norm_(setor); }

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function erroInterno_(err) {
  console.error(err && err.stack ? err.stack : err);
  const ocupado = String(err && err.message).indexOf('lock') >= 0;
  return json_({ ok: false, erro: ocupado ? 'ocupado' : 'interno' });
}

function comTrava_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { return fn(); } finally { lock.releaseLock(); }
}

let planilha_ = null;
function abrir_() {
  if (!planilha_) planilha_ = SpreadsheetApp.openById(PLANILHA_ID);
  return planilha_;
}
function getAba_(nome) {
  const p = abrir_();
  let sh = p.getSheetByName(nome);
  if (!sh) {
    sh = p.insertSheet(nome);
    sh.getRange(1, 1, 1, COLUNAS_PALPITES.length).setValues([COLUNAS_PALPITES]);
    sh.setFrozenRows(1);
  }
  return sh;
}
function getAbaRanking_() {
  const p = abrir_();
  let sh = p.getSheetByName(ABA_RANKING);
  if (!sh) { sh = p.insertSheet(ABA_RANKING, 0); montaCabecalho_(sh); }
  return sh;
}
function montaCabecalho_(sh) {
  sh.getRange(1, 1, 1, 2).setValues([['Número real:', '']]);
  sh.getRange(1, 3).setValue('← digite o número real aqui quando souber. O ranking se reordena sozinho.');
  sh.getRange(3, 1, 1, 7).setValues([['posição', 'horário (Brasília)', 'nome', 'setor', 'palpite', 'diferença', 'observação']]);
  sh.setFrozenRows(3);
  sh.getRange(1, 1).setFontWeight('bold');
  sh.getRange(3, 1, 1, 7).setFontWeight('bold');
  sh.setColumnWidth(2, 190);
  sh.setColumnWidth(7, 220);
}

function lerPalpites_() {
  const sh = getAba_(ABA_PALPITES);
  const n = sh.getLastRow();
  return n < 2 ? [] : sh.getRange(2, 1, n - 1, 8).getValues();
}

/**
 * Rode UMA vez no editor (Executar > prepararPlanilha): cria as abas "Palpites" e
 * "Ranking dos palpites", formata o texto e instala o gatilho que reordena o ranking
 * quando a organização digita o número real. Não mexe nas abas do quiz.
 */
function prepararPlanilha() {
  const p = getAba_(ABA_PALPITES);
  p.getRange(1, 1, 1, COLUNAS_PALPITES.length).setValues([COLUNAS_PALPITES]);
  p.getRange(1, 1, p.getMaxRows(), 3).setNumberFormat('@'); // horário, nome, setor como texto
  getAbaRanking_();
  const ja = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'aoEditar'; });
  if (!ja) ScriptApp.newTrigger('aoEditar').forSpreadsheet(abrir_()).onEdit().create();
}

/** Se quiser reordenar à mão: Executar > reordenarRanking. */
function reordenarRanking() {
  comTrava_(function () { atualizarRanking_(); });
}
