// Casos de SINCRONIZACAO.md. Rode com: npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carimbar, juntar, paraDrive, canon } = require('../sync');

const base = () => ({
  versao: 1, config: { tela: 'direita' }, fluxoPadrao: ['A', 'B'], fluxoMod: 10,
  grupos: [{ id: 'g1', nome: 'Contratos', cor: '#5aa9e6', recolhido: false, mod: 10 }],
  marcadores: [{ id: 'm-urgente', nome: 'Urgente', cor: '#e03131', mod: 10 }],
  postits: [
    { id: 'p1', titulo: '1/2026', tramite: 'x', cor: '#ffe873', grupo: 'g1', marcadores: ['m-urgente'], fixado: null, mod: 10 },
    { id: 'p2', titulo: '2/2026', tramite: 'y', cor: '#ffe873', grupo: null, marcadores: [], fixado: null, mod: 10 },
  ],
  apagados: {}, ordemMod: { postits: 0, grupos: 0, marcadores: 0 },
});
const ids = (d) => d.postits.map((p) => p.id);
const p = (d, id) => d.postits.find((x) => x.id === id);

test('mudança mais nova vence o post-it inteiro', () => {
  const pc = base(), cel = base();
  p(pc, 'p1').tramite = 'computador'; p(pc, 'p1').mod = 200;
  p(cel, 'p1').cor = '#ffb3c7'; p(cel, 'p1').mod = 100;
  for (const r of [juntar(pc, cel), juntar(cel, pc)]) {
    assert.equal(p(r, 'p1').tramite, 'computador');
    assert.equal(p(r, 'p1').cor, '#ffe873');
  }
});

test('apagar depois de editar: some dos dois', () => {
  const pc = base(), cel = base();
  pc.postits = pc.postits.filter((x) => x.id !== 'p2'); pc.apagados = { p2: 300 };
  p(cel, 'p2').tramite = 'z'; p(cel, 'p2').mod = 250;
  for (const r of [juntar(pc, cel), juntar(cel, pc)]) assert.deepEqual(ids(r), ['p1']);
});

test('editar depois de apagar: volta com a edição', () => {
  const pc = base(), cel = base();
  pc.postits = pc.postits.filter((x) => x.id !== 'p2'); pc.apagados = { p2: 300 };
  p(cel, 'p2').tramite = 'voltou'; p(cel, 'p2').mod = 400;
  for (const r of [juntar(pc, cel), juntar(cel, pc)]) {
    assert.equal(p(r, 'p2').tramite, 'voltou');
    assert.equal(r.apagados.p2, undefined);
  }
});

test('criados ao mesmo tempo dos dois lados: ficam os dois', () => {
  const pc = base(), cel = base();
  pc.postits.push({ id: 'p3', titulo: '3/2026', mod: 50 });
  cel.postits.push({ id: 'p4', titulo: '4/2026', mod: 60 });
  for (const r of [juntar(pc, cel), juntar(cel, pc)]) assert.deepEqual([...ids(r)].sort(), ['p1', 'p2', 'p3', 'p4']);
});

test('ordem mais nova vence', () => {
  const pc = base(), cel = base();
  cel.postits.reverse(); cel.ordemMod.postits = 500;
  p(pc, 'p1').tramite = 'só texto'; p(pc, 'p1').mod = 600;
  for (const r of [juntar(pc, cel), juntar(cel, pc)]) assert.deepEqual(ids(r), ['p2', 'p1']);
});

test('fixado e config ficam no aparelho', () => {
  const pc = base(), cel = paraDrive(base());
  p(pc, 'p1').fixado = { x: 10, y: 20 };
  p(cel, 'p1').tramite = 'do celular'; p(cel, 'p1').mod = 99;
  const r = juntar(pc, cel);
  assert.deepEqual(p(r, 'p1').fixado, { x: 10, y: 20 });
  assert.equal(p(r, 'p1').tramite, 'do celular');
  assert.equal(r.config.tela, 'direita');
  const d = paraDrive(r);
  assert.equal(d.config, undefined);
  assert.equal('fixado' in d.postits[0], false);
});

test('os dois lados chegam ao mesmo resultado', () => {
  const pc = base(), cel = base();
  p(pc, 'p1').tramite = 'a'; p(pc, 'p1').mod = 70;
  p(cel, 'p1').tramite = 'b'; p(cel, 'p1').mod = 70; // empate
  cel.fluxoPadrao = ['X']; cel.fluxoMod = 80;
  pc.grupos = []; pc.apagados = { g1: 90 };
  const a = paraDrive(juntar(pc, cel)), b = paraDrive(juntar(cel, pc));
  assert.equal(canon(a), canon(b));
  assert.equal(p(a, 'p1').grupo, null); // grupo apagado: post-it fica sem grupo
  assert.deepEqual(a.fluxoPadrao, ['X']);
});

test('primeira ligação adota o id do Drive pelo número do processo', () => {
  const pc = base(), drive = base();
  p(pc, 'p1').id = 'p-local'; p(pc, 'p-local').mod = 5;
  const r = juntar(pc, drive, { primeira: true });
  assert.deepEqual(ids(r), ['p1', 'p2']);
});

test('carimbar marca editados, apagados, ordem e fluxo', () => {
  const d = base();
  const { foto } = carimbar(d, null, { agora: 1000 });
  p(d, 'p1').tramite = 'novo';
  p(d, 'p2').fixado = { x: 1, y: 1 }; // só posição: não conta
  d.postits.push({ id: 'p9', titulo: '9/2026' });
  d.grupos = [];
  d.fluxoPadrao = ['A'];
  const r = carimbar(d, foto, { agora: 2000 });
  assert.equal(r.mudou, true);
  assert.equal(p(d, 'p1').mod, 2000);
  assert.equal(p(d, 'p2').mod, 10);
  assert.equal(p(d, 'p9').mod, 2000);
  assert.equal(d.apagados.g1, 2000);
  assert.equal(d.fluxoMod, 2000);
  assert.equal(d.ordemMod.postits, 0);
  d.postits.reverse();
  carimbar(d, r.foto, { agora: 3000 });
  assert.equal(d.ordemMod.postits, 3000);
  assert.equal(p(d, 'p1').mod, 2000);
});

test('ordem das chaves não conta como mudança', () => {
  const d = base();
  const { foto } = carimbar(d, null, { agora: 1000 });
  d.postits[0] = Object.fromEntries(Object.entries(d.postits[0]).reverse());
  assert.equal(carimbar(d, foto, { agora: 2000 }).mudou, false);
});

test('empate de fluxoMod: vale o do Drive', () => {
  const pc = base(), drive = base();
  pc.fluxoPadrao = ['Do PC']; drive.fluxoPadrao = ['Do Drive'];
  assert.deepEqual(juntar(pc, drive).fluxoPadrao, ['Do Drive']);
  assert.deepEqual(juntar(drive, pc).fluxoPadrao, ['Do PC']);
});

test('texto canônico: chaves ordenadas, null mantido, escapes do JSON.stringify', () => {
  assert.equal(canon({ b: 1, a: null, c: ['x/é', 'q"\n'], d: { z: 2.0, y: true } }),
    '{"a":null,"b":1,"c":["x/é","q\\"\\n"],"d":{"y":true,"z":2}}');
});
