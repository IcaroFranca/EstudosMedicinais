// Testes do potencial de membrana. Rodar com: npm run testar
// Valores de referência conferidos à mão (RT/F = 26,73 mV a 37 °C).

import test from 'node:test';
import assert from 'node:assert/strict';

// animacao.js lê matchMedia ao carregar; no Node não existe
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { rtf, nernst, goldman, tendencia, calcularPotencial, graficoPotencial, potencialMembrana } = await import('./potencial-membrana.js');

const perto = (a, b, tol = 0.15) => assert.ok(Math.abs(a - b) <= tol, `${a} deveria ser ${b}`);
const REPOUSO = potencialMembrana.inicial;

test('RT/F a 37 °C e a regra dos 61,5 mV por década', () => {
  perto(rtf(37), 26.73, 0.01);
  perto(rtf(37) * Math.LN10, 61.5, 0.1);
});

test('Nernst de cada íon no neurônio em repouso', () => {
  perto(nernst(1, 4, 140, 37), -95.0);   // K⁺
  perto(nernst(1, 145, 12, 37), 66.6);   // Na⁺
  perto(nernst(-1, 110, 10, 37), -64.1); // Cl⁻
  perto(nernst(2, 1.2, 0.0001, 37), 125.5, 0.3); // Ca²⁺
  // 10 vezes de diferença = 61,5 mV para um cátion monovalente
  perto(nernst(1, 10, 1, 37), 61.5, 0.1);
});

test('Goldman: repouso, pico do potencial de ação e o K⁺ de fora', () => {
  perto(goldman(REPOUSO).vm, -69.1);
  perto(goldman({ ...REPOUSO, pNa: 20 }).vm, 51.1, 0.3);
  // Mais K⁺ fora despolariza; menos hiperpolariza
  assert.ok(goldman({ ...REPOUSO, kOut: 7.5 }).vm > goldman(REPOUSO).vm);
  assert.ok(goldman({ ...REPOUSO, kOut: 2.5 }).vm < goldman(REPOUSO).vm);
  // Só com K⁺ (pNa = pCl ≈ 0), Goldman vira Nernst do K⁺
  perto(goldman({ ...REPOUSO, pNa: 1e-9, pCl: 1e-9 }).vm, nernst(1, 4, 140, 37), 0.01);
});

test('tendência de cada íon pela força motriz e pela carga', () => {
  assert.match(tendencia(1, -70, -95), /sair/);   // K⁺ sai
  assert.match(tendencia(1, -70, 66), /entrar/);  // Na⁺ entra
  assert.match(tendencia(-1, -70, -64), /sair/);  // Cl⁻: Vm abaixo do E_Cl, sai (corrente para dentro)
  assert.match(tendencia(-1, -50, -64), /entrar/);
  assert.match(tendencia(1, -70, -71), /equilíbrio/);
});

test('resultado: conclusão, íon dominante e comentário clínico', () => {
  const r = calcularPotencial(REPOUSO);
  assert.equal(r.conclusao, 'Potencial de membrana: −69,1 mV');
  assert.match(r.detalhe, /perto do E K⁺/);
  assert.equal(r.secoes[0].passos.length, 4);
  const pico = calcularPotencial({ ...REPOUSO, pNa: 20 });
  assert.match(pico.detalhe, /perto do E Na⁺/);
  const hiper = calcularPotencial({ ...REPOUSO, kOut: 7.5 });
  assert.ok(hiper.secoes[1].passos.some((p) => p.titulo.startsWith('Hipercalemia') && p.tom === 'alerta'));
  const hipo = calcularPotencial({ ...REPOUSO, kOut: 2.5 });
  assert.ok(hipo.secoes[1].passos.some((p) => p.titulo.startsWith('Hipocalemia')));
  // Sem cálcio, três íons no Nernst
  assert.equal(calcularPotencial({ ...REPOUSO, caOut: null, caIn: null }).secoes[0].passos.length, 3);
});

test('gráfico: Vm se afasta do E_K⁺ com o K⁺ baixo e se aproxima com o K⁺ alto', () => {
  const g = graficoPotencial(REPOUSO);
  const [ek, vm] = g.series;
  const distancia = (i) => Math.abs(vm.pontos[i][1] - ek.pontos[i][1]);
  assert.ok(distancia(0) > 40);              // K⁺ = 1 mM
  assert.ok(distancia(vm.pontos.length - 1) < 6); // K⁺ = 100 mM
  perto(g.marcador.y, -69.1);
});

test('os exemplos da página calculam', () => {
  for (const ex of potencialMembrana.exemplos) assert.ok(potencialMembrana.calcular(ex.valores).conclusao, ex.nome);
});

test('3D: força motriz do K⁺ e para onde ele vai pelo canal', async () => {
  const { forcaMotrizK, reagirAoPotencial } = await import('./potencial-membrana-3d.js');
  // Repouso: Vm −69,1 e E K⁺ −95,0 → +25,9 mV, o K⁺ sai
  perto(forcaMotrizK(REPOUSO).forca, 25.9, 0.2);
  const repouso = reagirAoPotencial(REPOUSO);
  assert.equal(repouso.molecula, 'canal-k');
  assert.match(repouso.frases[0], /tende a sair/);
  // Pico do potencial de ação: força enorme e a frase da repolarização
  const pico = reagirAoPotencial({ ...REPOUSO, pNa: 20 });
  assert.ok(pico.forca > 100);
  assert.ok(pico.frases.some((f) => f.includes('repolarização')));
  // K⁺ de fora alto: força pequena, despolarizada
  const alto = reagirAoPotencial({ ...REPOUSO, kOut: 15 }); // Vm −53,9 e E K⁺ −59,7: +5,8 mV
  assert.ok(alto.forca > 0 && alto.forca < 15);
  assert.ok(alto.frases.some((f) => f.includes('despolarizada')));
  // Só com K⁺ permeável, o Vm cai no E K⁺: equilíbrio
  assert.match(reagirAoPotencial({ ...REPOUSO, pNa: 0.001, pCl: 0.001 }).frases[0], /praticamente no E K⁺/);
  // Vm abaixo do E K⁺ (Cl⁻ dominando, com o E Cl⁻ bem negativo): o K⁺ entra
  assert.match(reagirAoPotencial({ ...REPOUSO, kOut: 20, pNa: 0.001, pCl: 10, clIn: 2 }).frases[0], /tende a entrar/);
  // Faltando valor, nada
  assert.equal(reagirAoPotencial({ ...REPOUSO, kOut: null }), null);
});
