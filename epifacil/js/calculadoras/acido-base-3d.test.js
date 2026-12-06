// Reação do cartão 3D à gasometria (npm run testar)
import { test } from 'node:test';
import assert from 'node:assert/strict';

// animacao.js lê matchMedia ao carregar; no Node não existe
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { reagirAGasometria: reagir } = await import('./acido-base-3d.js');

test('acidemia abre a hemoglobina no estado T', () => {
  const r = reagir({ ph: 7.22, pco2: 20 });
  assert.equal(r.molecula, 'hemoglobina');
  assert.equal(r.estado, 'T');
  assert.match(r.frases[0], /pH 7,22/);
  assert.equal(r.frases.length, 1); // pCO₂ baixa não reforça o efeito na acidemia
});

test('alcalemia abre no estado R', () => {
  const r = reagir({ ph: 7.55, pco2: 25 });
  assert.equal(r.estado, 'R');
  assert.equal(r.frases.length, 2); // a pCO₂ baixa reforça
});

test('pH normal, mesmo compensado, não muda nada', () => {
  assert.equal(reagir({ ph: 7.36, pco2: 60 }), null);
  assert.equal(reagir({ ph: 7.43, pco2: 22 }), null);
  assert.equal(reagir({ ph: null }), null);
});

test('pCO₂ alta na acidemia entra na frase', () => {
  const r = reagir({ ph: 7.25, pco2: 60 });
  assert.match(r.frases[1], /pCO₂ de 60 mmHg/);
});

test('cetoacidose acrescenta o 2,3-BPG', () => {
  const r = reagir({ ph: 7.22, pco2: 20 }, [{ id: 'cad' }]);
  assert.ok(r.frases.some((f) => f.includes('2,3-BPG')));
});

test('acetazolamida abre a anidrase, com ou sem valores', () => {
  assert.equal(reagir({}, [{ id: 'acetazolamida' }]).molecula, 'anidrase');
  assert.equal(reagir({ ph: 7.3, pco2: 32 }, [{ id: 'acetazolamida' }]).molecula, 'anidrase');
});

test('texto livre no contexto não quebra', () => {
  assert.equal(reagir({ ph: 7.4 }, [{ nome: 'febre', livre: true }]), null);
});
