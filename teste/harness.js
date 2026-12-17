// Roda o Codigo.gs de verdade no Node, com planilha/trava falsos em memória.
// Uso: node teste/harness.js  -> API local em http://localhost:8787/exec
const fs = require('fs'), vm = require('vm'), path = require('path'), http = require('http');

function criar() {
  let offset = 0;
  const RealDate = Date;
  class FDate extends RealDate {
    constructor(...a) { a.length ? super(...a) : super(RealDate.now() + offset); }
    static now() { return RealDate.now() + offset; }
  }
  const abas = {};
  const mkAba = (nome) => {
    const dados = [];
    const set = (r, c, x) => { (dados[r - 1] = dados[r - 1] || [])[c - 1] = x; };
    return {
      nome, dados,
      getLastRow: () => dados.length,
      getMaxRows: () => 1000,
      appendRow: (l) => { dados.push(l.slice()); },
      setFrozenRows() {}, setColumnWidth() {}, getName: () => nome,
      getRange(r, c, nr = 1, nc = 1) {
        return {
          getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (dados[r - 1 + i] || [])[c - 1 + j] ?? '')),
          getValue: () => (dados[r - 1] || [])[c - 1] ?? '',
          setValues: (v) => v.forEach((lin, i) => lin.forEach((x, j) => set(r + i, c + j, x))),
          setValue: (x) => set(r, c, x),
          clearContent: () => { for (let i = 0; i < nr; i++) if (dados[r - 1 + i]) for (let j = 0; j < nc; j++) dados[r - 1 + i][c - 1 + j] = ''; },
          setNumberFormat() {}, setFormula() {}, setFontWeight() {}
        };
      }
    };
  };
  const planilha = {
    getSheetByName: (n) => abas[n] || null,
    insertSheet: (n) => (abas[n] = mkAba(n))
  };
  const gatilhos = [];
  let ocupado = false;
  const fuso = (d, tz) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(d).map((x) => [x.type, x.value]));
    return { dd: p.day, MM: p.month, yyyy: p.year, HH: p.hour, mm: p.minute, ss: p.second, SSS: String(d.getTime() % 1000).padStart(3, '0') };
  };
  const ctx = {
    Date: FDate, console, JSON, Math, Number, String, Object, Array, Boolean, Error, isFinite, Intl,
    SpreadsheetApp: { openById: () => planilha },
    ScriptApp: { getProjectTriggers: () => gatilhos,
      newTrigger: (fn) => ({ forSpreadsheet() { return this; }, onEdit() { return this; }, create() { gatilhos.push({ getHandlerFunction: () => fn }); } }) },
    LockService: { getScriptLock: () => ({
      waitLock() { if (ocupado) throw new Error('Could not obtain lock'); ocupado = true; },
      releaseLock() { ocupado = false; } }) },
    Utilities: {
      getUuid: () => require('crypto').randomUUID(),
      formatDate: (d, tz, f) => { const x = fuso(d, tz); return f.replace('yyyy', x.yyyy).replace('dd', x.dd).replace('MM', x.MM).replace('HH', x.HH).replace('mm', x.mm).replace('ss', x.ss).replace('SSS', x.SSS); }
    },
    ContentService: { MimeType: { JSON: 'json' },
      createTextOutput: (t) => ({ t, setMimeType() { return this; }, getContent() { return t; } }) }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Codigo.gs'), 'utf8')
    + '\n;globalThis.__api={doGet,doPost,prepararPlanilha,aoEditar};', ctx);
  const api = ctx.__api;
  return {
    abas, api, gatilhos,
    avancar: (ms) => { offset += ms; },
    post: (obj) => JSON.parse(api.doPost({ postData: { contents: typeof obj === 'string' ? obj : JSON.stringify(obj) } }).getContent()),
    get: () => JSON.parse(api.doGet({ parameter: {} }).getContent())
  };
}

function servir(porta = 8787) {
  const s = criar();
  const srv = http.createServer((req, res) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Content-Type': 'application/json' };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/__dump') { res.writeHead(200, cors); return res.end(JSON.stringify(Object.fromEntries(Object.entries(s.abas).map(([k, v]) => [k, v.dados])))); }
    if (req.method === 'GET') { res.writeHead(200, cors); return res.end(JSON.stringify(s.get())); }
    let corpo = ''; req.on('data', (c) => (corpo += c));
    req.on('end', () => { res.writeHead(200, cors); res.end(JSON.stringify(s.post(corpo))); });
  });
  return new Promise((ok) => srv.listen(porta, () => ok({ srv, s })));
}

module.exports = { criar, servir };
if (require.main === module) servir().then(() => console.log('API de teste em http://localhost:8787/exec'));
