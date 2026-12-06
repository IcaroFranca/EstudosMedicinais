// Testes das peças comuns das calculadoras. Rodar com: npm run testar

import test from 'node:test';
import assert from 'node:assert/strict';

// animacao.js lê matchMedia ao carregar; no Node não existe
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { arredondarParaTela, casasDe, fmt } = await import('./estrutura.js');

const naTela = (x) => { const r = arredondarParaTela(x); return fmt(r, casasDe(r)); };

test('números pequenos não viram zero no campo', () => {
  assert.equal(naTela(0.0001), '0,0001');
  assert.equal(naTela(0.000000847), '0,000000847');
  assert.equal(naTela(0.04), '0,04');
  assert.equal(naTela(0.4567), '0,457');
});

test('números a partir de 1 ficam com até duas casas', () => {
  assert.equal(naTela(37), '37');
  assert.equal(naTela(310.15), '310,15');
  assert.equal(naTela(98.6000001), '98,6');
  assert.equal(naTela(140), '140');
  assert.equal(naTela(0), '0');
});

test('campo decimal sem ponto de milhar: "3.000" seria lido como 3', async () => {
  const { lerNumero } = await import('./estrutura.js');
  const r = arredondarParaTela(3000);
  const texto = fmt(r, casasDe(r), false);
  assert.equal(texto, '3000');
  assert.equal(lerNumero(texto), 3000);
  assert.equal(fmt(1500.5, 1), '1.500,5'); // o resto do site continua com o ponto de milhar
});
