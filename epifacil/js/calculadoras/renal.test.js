// Testes da fisiologia renal. Rodar com: npm run testar
// Valores de referência conferidos à mão (CKD-EPI 2021: Inker et al., NEJM 2021).

import test from 'node:test';
import assert from 'node:assert/strict';

// animacao.js lê matchMedia ao carregar; no Node não existe
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { calcularRenal, ckdEpi2021, estagioKdigo, renal } = await import('./renal.js');

const perto = (a, b, tol = 0.5) => assert.ok(Math.abs(a - b) <= tol, `${a} deveria ser ${b}`);
const exemplo = (nome) => renal.exemplos.find((e) => e.nome === nome).valores;
const campos = renal.grupos.flatMap((g) => g.campos);
const calc = (v) => calcularRenal(Object.fromEntries(campos.map((c) => [c.id, v[c.id] ?? null])));
const textos = (r) => [r.conclusao, r.detalhe, ...r.avisos, ...r.passos.flatMap((p) => [p.titulo, p.texto])].join(' ');

test('CKD-EPI 2021 e estágios do KDIGO', () => {
  perto(ckdEpi2021({ creatinina: 0.8, idade: 30, sexo: 'F' }), 101.6);
  perto(ckdEpi2021({ creatinina: 1.2, idade: 75, sexo: 'M' }), 63.1);
  perto(ckdEpi2021({ creatinina: 1.6, idade: 45, sexo: 'M' }), 53.8);
  perto(ckdEpi2021({ creatinina: 3, idade: 60, sexo: 'F' }), 17.3);
  perto(ckdEpi2021({ creatinina: 9, idade: 55, sexo: 'M' }), 6.4);
  // Mesma creatinina, a mulher tem TFG menor (menos músculo produz menos creatinina)
  assert.ok(ckdEpi2021({ creatinina: 1, idade: 40, sexo: 'F' }) < ckdEpi2021({ creatinina: 1, idade: 40, sexo: 'M' }));
  assert.deepEqual([95, 75, 50, 35, 20, 10].map((t) => estagioKdigo(t).id), ['G1', 'G2', 'G3a', 'G3b', 'G4', 'G5']);
});

test('TFG: conclusão, ureia/creatinina e o botão para a osmolaridade', () => {
  const r = calc(exemplo('Mulher de 30 anos'));
  assert.equal(r.conclusao, 'TFG estimada: 102 mL/min/1,73 m² (G1)');
  const pre = calc(exemplo('Desidratação (pré-renal)'));
  perto(pre.razao, 56.25, 0.01);
  assert.match(pre.detalhe, /pré-renal/);
  const acao = pre.passos.find((p) => p.acao).acao;
  assert.equal(acao.para, 'osmolaridade');
  assert.deepEqual(acao.valores, { ureia: 90 });
  assert.match(textos(calc(exemplo('Doença renal G4'))), /abaixo de 40/);
  assert.equal(calc(exemplo('Uremia')).estagio, 'G5');
  assert.match(calc({ modo: 'tfg', sexo: 'M', creatinina: 0.5, idade: 10 }).avisos.join(' '), /Schwartz/);
});

test('clearance de cada substância', () => {
  perto(calc(exemplo('Creatinina de 24 h')).clearance, 100, 1e-9);
  perto(calc(exemplo('Inulina')).clearance, 125, 1e-9);
  perto(calc(exemplo('PAH')).clearance, 650, 1e-9);
  perto(calc(exemplo('Ureia')).clearance, 65, 1e-9);
  perto(calc(exemplo('Glicose no diabetes')).clearance, 11.4, 0.05);
  assert.match(textos(calc(exemplo('PAH'))), /secretada/);
  assert.match(textos(calc(exemplo('Ureia'))), /reabsorvida/);
  assert.match(textos(calc(exemplo('Glicose no diabetes'))), /glicosúria/);
  assert.match(calc({ modo: 'clearance', substancia: 'glicose', urina: 0, plasma: 90, fluxo: 1 }).detalhe, /como deve ser/);
  // A inulina leva a TFG e o PAH leva o fluxo plasmático para a fração de filtração
  assert.deepEqual(calc(exemplo('Inulina')).passos.find((p) => p.acao).acao.valores, { modo: 'filtracao', tfgFF: 125 });
  assert.deepEqual(calc(exemplo('PAH')).passos.find((p) => p.acao).acao.valores, { modo: 'filtracao', fpr: 650 });
});

test('fração de filtração e fluxo sanguíneo renal', () => {
  const r = calc(exemplo('Normal'));
  perto(r.ff, 0.1923, 0.001);
  perto(r.fsr, 1181.8, 0.5);
  assert.match(textos(r), /Filtrado por dia: 180 L/);
  assert.match(textos(calc(exemplo('Desidratação (angiotensina II)'))), /eferente.*contraída/);
  assert.match(textos(calc(exemplo('Com IECA'))), /IECA/);
  assert.match(calc({ modo: 'filtracao', tfgFF: 200, fpr: 150 }).avisos[0], /menor que o fluxo/);
});

test('água livre: o rim corrigindo ou piorando a osmolaridade', () => {
  const agua = calc(exemplo('Bebeu muita água'));
  perto((agua.ch2o * 1440) / 1000, 2.52, 0.01);
  assert.match(agua.conclusao, /\+2,5 L\/dia/);
  const desid = calc(exemplo('Desidratação'));
  perto((desid.ch2o * 1440) / 1000, -1.2, 0.01);
  assert.match(textos(desid), /está corrigindo: segura água/);
  assert.match(textos(calc(exemplo('Diabetes insípido'))), /diabetes insípido/);
  assert.match(textos(calc(exemplo('SIADH'))), /SIADH/);
});

test('osmolaridade aponta para a renal: ureia alta e tonicidade fora do normal', async () => {
  const { calcularOsmolaridade, osmolaridade } = await import('./osmolaridade.js');
  const ex = (nome) => osmolaridade.exemplos.find((e) => e.nome === nome).valores;
  const acoes = (r) => r.passos.map((p) => p.acao).filter(Boolean);
  assert.deepEqual(acoes(calcularOsmolaridade(ex('Normal'))), []);
  const uremia = acoes(calcularOsmolaridade(ex('Uremia')));
  assert.deepEqual(uremia[0].valores, { modo: 'tfg', ureia: 250 });
  const hipo = acoes(calcularOsmolaridade(ex('Hiponatremia')));
  assert.equal(hipo[0].valores.modo, 'agua');
  perto(hipo[0].valores.posm, 245, 0); // a calculada (com a ureia), sem a medida
  // Com o BUN, a ureia vai convertida
  const comBun = acoes(calcularOsmolaridade({ na: 140, glicose: 90, bun: 50 }));
  assert.deepEqual(comBun[0].valores, { modo: 'tfg', ureia: 107 });
});

test('todos os exemplos calculam e ficam dentro das faixas dos campos', () => {
  for (const ex of renal.exemplos) {
    for (const [id, x] of Object.entries(ex.valores)) {
      const c = campos.find((k) => k.id === id);
      assert.ok(c, `${ex.nome}: ${id}`);
      if (c.escolha) assert.ok(c.escolha.some((o) => o.id === x), `${ex.nome}: ${id} = ${x}`);
      else assert.ok(x >= c.min && x <= c.max, `${ex.nome}: ${id} = ${x}`);
    }
    assert.ok(calc(ex.valores).passos.length, ex.nome);
  }
});

test('néfron em 2D: cargas e o que cada substância mostra', async () => {
  const { specNefron, cargas } = await import('./renal.js');
  const spec = (nome) => { const v = { ...exemplo(nome) }; return specNefron(v, calc(v)); };
  // Só no modo Clearance
  assert.equal(specNefron(exemplo('Normal'), calc(exemplo('Normal'))), null);
  const inulina = spec('Inulina');
  assert.equal(inulina.reabsorvida, 0);
  assert.equal(inulina.secretada, 0);
  const glicose = spec('Glicose no diabetes');
  perto(glicose.filtrada, 437.5, 1e-9);     // 125 × 350 ÷ 100
  perto(glicose.reabsorvida, 397.5, 1e-9);
  assert.match(glicose.legenda, /saturaram/);
  const pah = spec('PAH');
  perto(pah.secretada / pah.filtrada, 4.2, 1e-9);
  assert.deepEqual(pah.numeros, ['Filtrada: 0,025 mg/min', 'Secretada: 0,105 mg/min', 'Na urina: 0,13 mg/min']);
  // Creatinina: a TFG é o clearance ÷ 1,15, então sempre aparece um pouco de secreção
  const cr = cargas({ substancia: 'creatinina', urina: 100, plasma: 1, fluxo: 1 });
  perto(cr.secretada / cr.excretada, 0.15 / 1.15, 1e-9);
  // Glicose normal: tudo reabsorvido
  const normal = { modo: 'clearance', substancia: 'glicose', urina: 0, plasma: 90, fluxo: 1 };
  assert.match(specNefron(normal, calc(normal)).legenda, /nenhuma partícula chega/);
});
