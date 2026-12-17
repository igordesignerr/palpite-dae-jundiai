// Testes das regras: horário de Brasília, bloqueios, validação, ranking e desempate.
const assert = require('assert');
const { criar } = require('./harness');
let ok = 0; const t = (nome, fn) => { fn(); ok++; console.log('ok  ' + nome); };

const s = criar();
s.api.prepararPlanilha();
const dev = (n) => 'dispositivo-' + n + '-xxxxxxxx';
const pal = (nome, setor, palpite, n) => s.post({ acao: 'palpitar', nome, setor, palpite, deviceId: dev(n) });
const rk = () => s.abas['Ranking dos palpites'].dados.slice(3).filter((l) => l && l[0] !== '' && l[0] !== undefined);

t('prepararPlanilha cria as abas e instala o gatilho uma vez só', () => {
  s.api.prepararPlanilha();
  assert(s.abas['Palpites'] && s.abas['Ranking dos palpites']);
  assert.strictEqual(s.gatilhos.length, 1);
});
t('grava palpite e devolve horário HH:MM:SS de Brasília', () => {
  s.avancar(1000);
  const r = pal('Ana Souza', 'Comunicação', 1200, 1);
  assert(r.ok && !r.repetido && r.palpite === 1200);
  assert(/^\d\d:\d\d:\d\d$/.test(r.horario), r.horario);
  const h = s.abas['Palpites'].dados[1][0];
  assert(/^\d\d\/\d\d\/\d{4} \d\d:\d\d:\d\d\.\d{3}$/.test(h), h);
});
t('horário usa o fuso de Brasília (UTC-3)', () => {
  pal('Hora Certa', 'TI', 5, 20);
  const linha = s.abas['Palpites'].dados.find((l) => l[1] === 'Hora Certa');
  assert.strictEqual(Number(linha[0].slice(11, 13)), (new Date(linha[7]).getUTCHours() + 21) % 24);
});
t('bloqueia mesmo nome+setor (acento/caixa/espaços) e mesmo aparelho', () => {
  assert.strictEqual(pal('  ANA   souza ', 'comunicaçao', 7, 9).erro, 'ja_palpitou');
  assert.strictEqual(pal('Outra Pessoa', 'RH', 7, 1).erro, 'ja_palpitou');
});
t('repetir o envio no mesmo aparelho devolve o palpite gravado (não duplica)', () => {
  const n = s.abas['Palpites'].dados.length;
  const r = pal('Ana Souza', 'Comunicação', 9999, 1);
  assert(r.ok && r.repetido && r.palpite === 1200);
  assert.strictEqual(s.abas['Palpites'].dados.length, n);
});
t('valida palpite, nome, setor e aparelho', () => {
  assert.strictEqual(pal('Beto', 'RH', -1, 3).erro, 'palpite_invalido');
  assert.strictEqual(pal('Beto', 'RH', 1.5, 3).erro, 'palpite_invalido');
  assert.strictEqual(pal('Beto', 'RH', '12', 3).erro, 'palpite_invalido');
  assert.strictEqual(pal('Beto', 'RH', 1000001, 3).erro, 'palpite_invalido');
  assert.strictEqual(pal('B', 'RH', 5, 3).erro, 'nome_invalido');
  assert.strictEqual(pal('Beto', '', 5, 3).erro, 'setor_invalido');
  assert.strictEqual(s.post({ acao: 'palpitar', nome: 'Beto', setor: 'RH', palpite: 5, deviceId: 'x' }).erro, 'aparelho_invalido');
  assert.strictEqual(s.post({ acao: 'outra' }).erro, 'acao_invalida');
  assert.strictEqual(s.post('{quebrado').erro, 'json_invalido');
});
t('resposta nunca traz número real nem dados de outras pessoas', () => {
  const txt = JSON.stringify(pal('Carla Dias', 'RH', 800, 4)) + JSON.stringify(s.get());
  assert(!/Ana Souza|real|1200/.test(txt));
});
t('sem número real: ranking na ordem de chegada', () => {
  const r = rk();
  assert.deepStrictEqual(r.map((l) => l[2]), ['Ana Souza', 'Hora Certa', 'Carla Dias']);
  assert.strictEqual(r[0][5], '');
});
t('com número real: menor diferença primeiro; empate de palpite vale quem enviou antes', () => {
  s.avancar(5000); pal('Dora Reis', 'Obras', 1000, 5);
  s.avancar(5000); pal('Edu Lima', 'Obras', 1000, 6);
  s.avancar(5000); pal('Fabi Nunes', 'RH', 1400, 7);
  s.abas['Ranking dos palpites'].dados[0][1] = 1000;
  s.api.aoEditar({ range: { getRow: () => 1, getSheet: () => ({ getName: () => 'Ranking dos palpites' }) } });
  const r = rk();
  assert.deepStrictEqual(r.slice(0, 2).map((l) => l[2]), ['Dora Reis', 'Edu Lima']);
  assert.strictEqual(r[0][5], 0); assert.strictEqual(r[0][6], 'acertou o número');
  assert.strictEqual(r[1][6], 'mesmo palpite: vale quem enviou antes');
  assert.strictEqual(r[0][0], 1); assert.strictEqual(r[1][0], 2);
});
t('empate em distância (900 e 1100 para real 1000): quem enviou antes fica na frente', () => {
  pal('Gil Prado', 'TI', 900, 8); s.avancar(1000); pal('Hana Cruz', 'TI', 1100, 9);
  const r = rk(); const i = r.findIndex((l) => l[2] === 'Gil Prado'), j = r.findIndex((l) => l[2] === 'Hana Cruz');
  assert(i < j);
});
t('novo palpite depois do número real entra no ranking já ordenado', () => {
  s.avancar(1000); pal('Ivo Melo', 'TI', 1001, 10);
  const r = rk(); assert.strictEqual(r.length, 9);
  assert.deepStrictEqual(r.slice(0, 3).map((l) => l[2]), ['Dora Reis', 'Edu Lima', 'Ivo Melo']);
});
t('editar outra célula do ranking não dispara reordenação; B1 apagado volta à ordem de chegada', () => {
  s.abas['Ranking dos palpites'].dados[0][1] = '';
  s.api.aoEditar({ range: { getRow: () => 1, getSheet: () => ({ getName: () => 'Ranking dos palpites' }) } });
  assert.strictEqual(rk()[0][2], 'Ana Souza');
});
t('carga: 200 palpites em sequência', () => {
  for (let i = 0; i < 200; i++) assert(pal('Pessoa ' + i, 'Setor', i * 7, 100 + i).ok);
  assert.strictEqual(s.abas['Palpites'].dados.length, 1 + 9 + 200);
  assert(rk().length >= 200);
});
console.log('\n' + ok + ' testes passaram');
