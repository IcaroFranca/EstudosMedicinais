// Testes da fisiologia respiratória. Rodar com: npm run testar
// Valores de referência conferidos à mão.

import test from 'node:test';
import assert from 'node:assert/strict';

// animacao.js lê matchMedia ao carregar; no Node não existe
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { calcularRespiratorio, pressaoAlveolar, limiteGradiente, gravidadeSdra, respiratorio } = await import('./respiratorio.js');
const { circulacao } = await import('./circulacao.js');

const perto = (a, b, tol = 0.1) => assert.ok(Math.abs(a - b) <= tol, `${a} deveria ser ${b}`);
const exemplo = (nome) => respiratorio.exemplos.find((e) => e.nome === nome).valores;
const campos = respiratorio.grupos.flatMap((g) => g.campos);
const calc = (v) => calcularRespiratorio(Object.fromEntries(campos.map((c) => [c.id, v[c.id] ?? null])));
const textos = (r) => [r.conclusao, r.detalhe, ...r.avisos, ...r.passos.flatMap((p) => [p.titulo, p.texto, ...(p.itens ?? [])])].join(' ');

test('equação do gás alveolar: ar ambiente, nível do mar, PaCO₂ 40', () => {
  perto(pressaoAlveolar({ pco2: 40 }), 99.7);       // 0,21 × 713 − 50
  perto(pressaoAlveolar({ pco2: 40, fio2: 100 }), 663);
  perto(pressaoAlveolar({ pco2: 30, patm: 495 }), 56.6);
});

test('normal: gradiente baixo e troca gasosa normal', () => {
  const r = calc(exemplo('Normal'));
  perto(r.gradiente, 4.7);
  perto(r.pf, 452.4);
  assert.equal(r.mecanismo, null);
  assert.equal(r.conclusao, 'Gradiente A-a 4,7 mmHg · PaO₂/FiO₂ 452');
  assert.equal(r.detalhe, 'Troca gasosa normal.');
  assert.match(textos(r), /o esperado é 98,3/);   // 109 − 0,43 × 25
});

test('limite do gradiente: idade ÷ 4 + 4, mais a parte da FiO₂', () => {
  perto(limiteGradiente(40), 14);
  perto(limiteGradiente(null), 15);
  perto(limiteGradiente(40, 61), 14 + 24);
});

test('mecanismos da hipoxemia', () => {
  assert.equal(calc(exemplo('Overdose de opioide')).mecanismo, 'hipoventilacao');
  perto(calc(exemplo('Overdose de opioide')).gradiente, 7.2);
  assert.equal(calc(exemplo('Pneumonia')).mecanismo, 'pulmao');
  assert.equal(calc(exemplo('Embolia pulmonar')).mecanismo, 'pulmao-compensado');
  assert.equal(calc(exemplo('DPOC agudizada')).mecanismo, 'misto');
  assert.equal(calc(exemplo('Altitude (La Paz)')).mecanismo, 'ar-pobre');
});

test('SDRA: só com O₂ suplementar, e aponta para Laplace no alvéolo', () => {
  const r = calc(exemplo('SDRA'));
  perto(r.pAO2, 371.6);
  perto(r.pf, 125);
  assert.equal(r.sdra, 'moderada');
  const acao = r.passos.find((p) => p.acao).acao;
  assert.equal(acao.para, 'circulacao');
  assert.equal(acao.valores.formato, 'alveolo');
  // Os valores levados cabem nos campos da circulação
  const cc = circulacao.grupos.flatMap((g) => g.campos);
  for (const id of ['tensaoSup', 'raioAlv']) {
    const c = cc.find((k) => k.id === id);
    assert.ok(acao.valores[id] >= c.min && acao.valores[id] <= c.max, id);
  }
  // Pneumonia em ar ambiente com P/F 276: não é chamada de SDRA
  const pneumonia = calc(exemplo('Pneumonia'));
  assert.equal(pneumonia.sdra, null);
  assert.match(textos(pneumonia), /só com a pessoa no ventilador/);
  assert.equal(gravidadeSdra(301), null);
  assert.equal(gravidadeSdra(100), 'grave');
});

test('sem a FiO₂ usa 21% e avisa; PaO₂ acima da alveolar é erro', () => {
  const r = calc({ pco2: 40, pao2: 95 });
  perto(r.gradiente, 4.7);
  assert.match(r.avisos.join(' '), /ar ambiente/);
  const erro = calc({ pco2: 40, pao2: 150 });
  assert.equal(erro.gradiente, null);
  assert.match(erro.avisos.join(' '), /maior que a PAO₂/);
});

test('todos os exemplos calculam e ficam dentro das faixas dos campos', () => {
  for (const ex of respiratorio.exemplos) {
    for (const [id, x] of Object.entries(ex.valores)) {
      const c = campos.find((k) => k.id === id);
      assert.ok(c && x >= c.min && x <= c.max, `${ex.nome}: ${id} = ${x}`);
    }
    assert.ok(calc(ex.valores).gradiente != null, ex.nome);
  }
});

test('cascata do O₂: degraus e a queda em destaque pelo mecanismo', async () => {
  const { specCascata, degrausDoO2 } = await import('./respiratorio.js');
  const normal = degrausDoO2({ pco2: 40, pao2: 95 });
  perto(normal[0], 159.6);   // 0,21 × 760
  perto(normal[1], 149.7);   // − vapor d'água
  perto(normal[2], 99.7);    // − CO₂ ÷ 0,8
  assert.equal(normal[3], 95);
  const spec = (nome) => { const v = exemplo(nome); return specCascata(v, calc(v)); };
  const destaques = (s) => s.quedas.filter((q) => q.destaque).map((q) => q.rotulo);
  assert.deepEqual(destaques(spec('Normal')), []);
  assert.match(spec('Normal').legenda, /Cada degrau tem um motivo/);
  assert.deepEqual(destaques(spec('Overdose de opioide')), ['CO₂']);
  assert.match(spec('Overdose de opioide').legenda, /último degrau continua pequeno/);
  assert.deepEqual(destaques(spec('Pneumonia')), ['A-a']);
  assert.deepEqual(destaques(spec('DPOC agudizada')), ['CO₂', 'A-a']);
  assert.match(spec('Altitude (La Paz)').legenda, /começa mais baixa/);
  assert.match(spec('SDRA').legenda, /começa bem mais alta/);
  assert.match(spec('Embolia pulmonar').legenda, /degrau do CO₂ está menor/);
  // A PaO₂ acima da alveolar não tem cascata
  assert.equal(specCascata({ pco2: 40, pao2: 150 }, calc({ pco2: 40, pao2: 150 })), null);
});
