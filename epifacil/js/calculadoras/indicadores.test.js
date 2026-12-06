// Testes dos indicadores de saúde. Rodar com: npm run testar
// Conferem as fórmulas, os intervalos de confiança contra valores de referência, as
// classificações, os avisos de dados incoerentes e os exemplos da página.

import test from 'node:test';
import assert from 'node:assert/strict';

// animacao.js lê matchMedia ao carregar; no Node não existe
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { calcularIndicadores, icPoisson, icWilson, indicadores } = await import('./indicadores.js');
const { lerInteiro } = await import('./estrutura.js');

const perto = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} deveria ser ${b}`);
const passos = (r) => r.secoes.flatMap((s) => s.passos);
const achar = (r, inicio) => passos(r).find((p) => p.titulo.startsWith(inicio));

test('lerInteiro aceita ponto de milhar e recusa decimais', () => {
  assert.equal(lerInteiro('250.000'), 250000);
  assert.equal(lerInteiro('250 000'), 250000);
  assert.equal(lerInteiro('1.234.567'), 1234567);
  assert.equal(lerInteiro('42'), 42);
  assert.equal(lerInteiro(''), null);
  assert.ok(Number.isNaN(lerInteiro('2,5')));
  assert.ok(Number.isNaN(lerInteiro('25.00')));
  assert.ok(Number.isNaN(lerInteiro('abc')));
});

test('IC de Poisson (Byar) bate com o exato', () => {
  // Exatos: 0 → 0 a 3,689; 10 → 4,795 a 18,390; 100 → 81,36 a 121,63
  const [a0, b0] = icPoisson(0);
  assert.equal(a0, 0);
  perto(b0, 3.689, 0.03);
  const [a10, b10] = icPoisson(10);
  perto(a10, 4.795, 0.03);
  perto(b10, 18.39, 0.05);
  const [a100, b100] = icPoisson(100);
  perto(a100, 81.36, 0.05);
  perto(b100, 121.63, 0.05);
});

test('IC de Wilson', () => {
  const [a, b] = icWilson(0, 10);
  assert.equal(a, 0);
  perto(b, 0.2775, 0.001);
  const [c, d] = icWilson(50, 100);
  perto(c, 0.4038, 0.001);
  perto(d, 0.5962, 0.001);
});

test('sem dados suficientes não calcula nada', () => {
  assert.equal(calcularIndicadores({}), null);
  assert.equal(calcularIndicadores({ populacao: 1000 }), null);
  assert.equal(calcularIndicadores({ casosNovos: 10 }), null);
});

test('incidência, letalidade e mortalidade específica', () => {
  const r = calcularIndicadores({ populacao: 250000, casosNovos: 3200, obitosDoenca: 4 });
  assert.match(achar(r, 'Incidência').titulo, /1\.280,0 por 100 mil habitantes/);
  assert.match(achar(r, 'Letalidade').titulo, /0,13%/);
  assert.match(achar(r, 'Mortalidade específica').titulo, /1,6 por 100 mil/);
  assert.match(achar(r, 'Letalidade').texto, /só 4 eventos/);
  assert.equal(r.conclusao, '3 indicadores calculados');
  assert.match(r.detalhe, /prevalência \(casos existentes\)/);
});

test('prevalência com a relação P ≈ I × D', () => {
  const r = calcularIndicadores({ populacao: 500000, casosNovos: 180, casosExistentes: 240 });
  const p = achar(r, 'Prevalência');
  assert.match(p.titulo, /48,0 por 100 mil habitantes \(0,05%\)/);
  assert.match(p.itens[0], /1,3/);
});

test('mortalidade geral e proporcional', () => {
  const r = calcularIndicadores({ populacao: 500000, obitosTotais: 3400, obitosDoenca: 11 });
  assert.match(achar(r, 'Mortalidade geral').titulo, /6,8 por 1\.000 habitantes/);
  assert.match(achar(r, 'Mortalidade proporcional').titulo, /0,32%/);
});

test('mortalidade infantil e materna com as classificações', () => {
  const r = calcularIndicadores({ nascidosVivos: 1650, obitosMenor1: 21, obitosMaternos: 1 });
  assert.match(achar(r, 'Mortalidade infantil').titulo, /12,7 por 1\.000 nascidos vivos/);
  assert.match(achar(r, 'Mortalidade infantil').texto, /baixa/);
  assert.match(achar(r, 'Razão de mortalidade materna').titulo, /60,6 por 100 mil/);
  assert.match(achar(r, 'Razão de mortalidade materna').texto, /alta \(de 50 a 149/);
  assert.match(achar(r, 'Razão de mortalidade materna').texto, /só 1 evento/);
  const media = calcularIndicadores({ nascidosVivos: 1000, obitosMenor1: 30 });
  assert.match(achar(media, 'Mortalidade infantil').texto, /média/);
  const alta = calcularIndicadores({ nascidosVivos: 1000, obitosMenor1: 55, obitosMaternos: 2 });
  assert.match(achar(alta, 'Mortalidade infantil').texto, /alta/);
  assert.match(achar(alta, 'Razão de mortalidade materna').texto, /muito alta/);
});

test('zero eventos: valor zero e IC a partir de zero', () => {
  const r = calcularIndicadores({ nascidosVivos: 110, obitosMaternos: 0 });
  const p = achar(r, 'Razão de mortalidade materna');
  assert.match(p.titulo, /0,0 por 100 mil/);
  assert.match(p.texto, /IC 95%: 0,0 a 3\.3\d\d,\d por 100 mil/);
});

test('dados incoerentes geram avisos', () => {
  const r = calcularIndicadores({ populacao: 100, casosNovos: 5, obitosDoenca: 8, obitosTotais: 6, nascidosVivos: 2, obitosMenor1: 3 });
  assert.ok(r.avisos.some((a) => a.includes('letalidade passaria de 100%')));
  assert.ok(r.avisos.some((a) => a.includes('passam do total de óbitos')));
  assert.ok(r.avisos.some((a) => a.includes('mais óbitos de menores de 1 ano que nascidos vivos')));
});

test('os exemplos da página calculam sem avisos', () => {
  for (const ex of indicadores.exemplos) {
    const r = indicadores.calcular(ex.valores);
    assert.ok(r, ex.nome);
    assert.deepEqual(r.avisos, [], ex.nome);
  }
});
