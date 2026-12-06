// Testes da física da circulação. Rodar com: npm run testar
// Valores de referência conferidos à mão (em SI e depois convertidos).

import test from 'node:test';
import assert from 'node:assert/strict';

// animacao.js lê matchMedia ao carregar; no Node não existe
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { poiseuille, regime, calcularCirculacao, graficoCirculacao, circulacao, n } = await import('./circulacao.js');

const relativo = (a, b, tol = 0.02) => assert.ok(Math.abs(a - b) <= Math.abs(b) * tol, `${a} deveria ser ${b}`);
const exemplo = (nome) => circulacao.exemplos.find((e) => e.nome === nome).valores;

test('Poiseuille na carótida: resistência, pressão, velocidade e Reynolds', () => {
  const r = poiseuille(exemplo('Carótida'));
  // R = 8 × 0,0035 × 0,1 ÷ (π × 0,003⁴) = 1,100e7 Pa·s/m³; Q = 6,667e-6 m³/s
  relativo(r.pressao, 0.550);           // 73,4 Pa
  relativo(r.velocidade, 0.2358);       // m/s
  relativo(r.reynolds, 428.4);
});

test('raio pela metade: resistência ×16, velocidade ×4, Reynolds ×2', () => {
  const a = poiseuille(exemplo('Carótida'));
  const b = poiseuille(exemplo('Carótida com raio pela metade'));
  relativo(b.resistencia / a.resistencia, 16, 1e-9);
  relativo(b.velocidade / a.velocidade, 4, 1e-9);
  relativo(b.reynolds / a.reynolds, 2, 1e-9);
});

test('aorta quase não gasta pressão; na anemia o fluxo fica turbulento', () => {
  const aorta = calcularCirculacao(exemplo('Aorta'));
  assert.ok(aorta.pressao < 0.2);
  relativo(aorta.reynolds, 1286, 0.01);
  assert.equal(aorta.regime, 'bifurcacoes');
  const anemia = calcularCirculacao(exemplo('Aorta na anemia'));
  assert.equal(anemia.regime, 'turbulento');
  const textos = anemia.secoes[0].passos.map((p) => p.titulo).join(' ');
  assert.match(textos, /Viscosidade baixa/);
  assert.match(anemia.avisos.join(' '), /Poiseuille deixa de valer/);
});

test('arteríola e capilar: laminar, alguns mmHg, e o aviso de Fåhræus-Lindqvist', () => {
  for (const nome of ['Arteríola', 'Capilar']) {
    const r = calcularCirculacao(exemplo(nome));
    assert.equal(r.regime, 'laminar', nome);
    assert.ok(r.pressao > 3 && r.pressao < 10, `${nome}: ${r.pressao}`);
    assert.match(r.avisos.join(' '), /Fåhræus/);
  }
});

test('regime pelos limites de 200 e 2.000', () => {
  assert.equal(regime(150), 'laminar');
  assert.equal(regime(800), 'bifurcacoes');
  assert.equal(regime(2500), 'turbulento');
});

test('números com três algarismos e o gráfico do raio', () => {
  assert.equal(n(0.000000847), '0,000000847');
  assert.equal(n(0.5503), '0,55');
  assert.equal(n(1286.4), '1.286'); // acima de 100, o inteiro
  const g = graficoCirculacao(exemplo('Carótida'));
  const p50 = g.series[0].pontos.find(([x]) => x === 30); // 30% menor: ×4,16
  relativo(p50[1] / g.marcador.y, 1 / 0.7 ** 4, 1e-9);
  relativo(g.series[0].pontos.find(([x]) => x === 50)[1] / g.marcador.y, 16, 1e-9);
});

test('todos os exemplos calculam e ficam dentro das faixas dos campos', () => {
  const campos = circulacao.grupos.flatMap((g) => g.campos);
  for (const ex of circulacao.exemplos) {
    for (const [id, x] of Object.entries(ex.valores)) {
      const c = campos.find((k) => k.id === id);
      assert.ok(c && x >= c.min && x <= c.max, `${ex.nome}: ${id} = ${x}`);
    }
    assert.ok(calcularCirculacao(ex.valores).conclusao, ex.nome);
  }
});
