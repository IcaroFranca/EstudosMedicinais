// Testes da osmolaridade plasmática. Rodar com: npm run testar
// Valores de referência conferidos à mão.

import test from 'node:test';
import assert from 'node:assert/strict';

// animacao.js lê matchMedia ao carregar; no Node não existe
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { calcularOsmolaridade, osmolaridade } = await import('./osmolaridade.js');

const perto = (a, b, tol = 0.15) => assert.ok(Math.abs(a - b) <= tol, `${a} deveria ser ${b}`);
const exemplo = (nome) => osmolaridade.exemplos.find((e) => e.nome === nome).valores;
const textos = (r) => [r.detalhe, ...r.avisos, ...r.passos.flatMap((p) => [p.titulo, p.texto]), ...r.secoes.flatMap((s) => s.passos.flatMap((p) => [p.titulo, p.texto]))].join(' ');

test('normal: calculada, efetiva e gap', () => {
  const r = calcularOsmolaridade(exemplo('Normal'));
  perto(r.calculada, 290);     // 280 + 5 + 5
  perto(r.efetiva, 285);
  perto(r.gap, 0);
  assert.equal(r.conclusao, 'Osmolaridade calculada: 290 mOsm/L');
  assert.equal(r.tonicidade, 'normal');
  assert.match(textos(r), /Gap osmolar normal/);
});

test('ureia e BUN dão o mesmo resultado (ureia = BUN × 2,14)', () => {
  const comUreia = calcularOsmolaridade({ na: 140, glicose: 90, ureia: 30 });
  const comBun = calcularOsmolaridade({ na: 140, glicose: 90, bun: 30 / 2.14 });
  perto(comUreia.calculada, comBun.calculada, 0.2);
  // Com os dois, vale a ureia e há aviso
  const osDois = calcularOsmolaridade({ na: 140, glicose: 90, ureia: 30, bun: 50 });
  perto(osDois.calculada, comUreia.calculada, 0.001);
  assert.match(osDois.avisos.join(' '), /usou a ureia/);
});

test('sem ureia nem BUN: só a efetiva, e o gap pede a ureia', () => {
  const r = calcularOsmolaridade({ na: 140, glicose: 90, medida: 290 });
  assert.equal(r.calculada, null);
  assert.equal(r.gap, null);
  assert.equal(r.conclusao, 'Osmolaridade efetiva: 285 mOsm/L');
  assert.match(r.avisos.join(' '), /informe a ureia ou o BUN/);
});

test('hiponatremia: plasma hipotônico', () => {
  const r = calcularOsmolaridade(exemplo('Hiponatremia'));
  perto(r.efetiva, 241.3);
  assert.equal(r.tonicidade, 'hipotonica');
  assert.match(r.detalhe, /entra nas células/);
});

test('hiperglicemia: sódio corrigido e estado hiperosmolar', () => {
  const r = calcularOsmolaridade(exemplo('Hiperosmolar'));
  perto(r.calculada, 361);     // 296 + 50 + 15
  perto(r.efetiva, 346);
  assert.equal(r.tonicidade, 'hipertonica');
  const corrigido = r.passos.find((p) => p.titulo.startsWith('Sódio corrigido'));
  assert.match(corrigido.titulo, /160,8 mEq\/L/);
  assert.ok(r.passos.some((p) => /hiperosmolar/.test(p.titulo)));
  // Hiponatremia translocacional: corrigido, o sódio fica normal
  const transl = calcularOsmolaridade({ na: 128, glicose: 700, ureia: 30 });
  assert.match(textos(transl), /translocacional/);
});

test('uremia: hiperosmolar, mas com tonicidade normal', () => {
  const r = calcularOsmolaridade(exemplo('Uremia'));
  perto(r.calculada, 323.3);
  assert.equal(r.tonicidade, 'normal');
  assert.match(r.detalhe, /ureia/);
});

test('gap osmolar: metanol, e o etanol descontado', () => {
  const metanol = calcularOsmolaridade(exemplo('Metanol'));
  perto(metanol.gap, 37.9);
  assert.match(textos(metanol), /muito elevado/);
  const etanol = calcularOsmolaridade(exemplo('Etanol'));
  perto(etanol.gap, 54.4);
  assert.match(textos(etanol), /Sem a parte do etanol: 4,4/);
  assert.match(textos(etanol), /Gap osmolar normal/);
  // Gap negativo: erro de medida
  assert.match(textos(calcularOsmolaridade({ na: 140, glicose: 90, ureia: 30, medida: 270 })), /negativo/);
});

test('todos os exemplos calculam e ficam dentro das faixas dos campos', () => {
  const campos = osmolaridade.grupos.flatMap((g) => g.campos);
  for (const ex of osmolaridade.exemplos) {
    for (const [id, x] of Object.entries(ex.valores)) {
      const c = campos.find((k) => k.id === id);
      assert.ok(c && x >= c.min && x <= c.max, `${ex.nome}: ${id} = ${x}`);
    }
    const valores = Object.fromEntries(campos.map((c) => [c.id, ex.valores[c.id] ?? null]));
    assert.ok(calcularOsmolaridade(valores).conclusao, ex.nome);
  }
});

test('3D: a água entra, sai ou fica, pela mesma tonicidade da calculadora', async () => {
  const { reagirAOsmolaridade } = await import('./osmolaridade-3d.js');
  assert.equal(reagirAOsmolaridade({ na: null, glicose: 90 }), null);
  const hipo = reagirAOsmolaridade(exemplo('Hiponatremia'));
  assert.equal(hipo.selo.tom, 'entra');
  assert.equal(hipo.tonicidade, calcularOsmolaridade(exemplo('Hiponatremia')).tonicidade);
  const hiper = reagirAOsmolaridade(exemplo('Hiperosmolar'));
  assert.equal(hiper.selo.tom, 'sai');
  assert.match(hiper.frases.join(' '), /glicose/);
  const uremia = reagirAOsmolaridade(exemplo('Uremia'));
  assert.equal(uremia.selo.tom, 'equilibrio');
  assert.match(uremia.frases.join(' '), /ureia alta não muda/);
  assert.equal(reagirAOsmolaridade(exemplo('Normal')).frases.length, 1);
});
