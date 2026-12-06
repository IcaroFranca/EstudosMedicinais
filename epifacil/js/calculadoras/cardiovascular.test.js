// Testes da fisiologia cardiovascular. Rodar com: npm run testar
// Valores de referência conferidos à mão.

import test from 'node:test';
import assert from 'node:assert/strict';

// animacao.js lê matchMedia ao carregar; no Node não existe
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const {
  calcularCardiovascular, volumes, classificarPressao, raioPelaResistencia, cardiovascular,
} = await import('./cardiovascular.js');
const { circulacao } = await import('./circulacao.js');

const perto = (a, b, tol = 0.5) => assert.ok(Math.abs(a - b) <= tol, `${a} deveria ser ${b}`);
const exemplo = (nome) => cardiovascular.exemplos.find((e) => e.nome === nome).valores;
const campos = cardiovascular.grupos.flatMap((g) => g.campos);
const completo = (v) => Object.fromEntries(campos.map((c) => [c.id, v[c.id] ?? null]));
const calc = (v) => calcularCardiovascular(completo(v));
const textos = (r) => [r.conclusao, r.detalhe, ...r.avisos, ...r.passos.flatMap((p) => [p.titulo, p.texto, ...(p.itens ?? [])])].join(' ');

test('normal: débito, FE, PAM e RVS dentro do esperado', () => {
  const r = calc(exemplo('Normal'));
  perto(r.volumeSistolico, 80, 0);
  perto(r.dc, 6, 0.001);          // 75 × 80 = 6.000 mL/min
  perto(r.fe, 61.5, 0.1);         // 80 ÷ 130
  perto(r.pam, 88.3, 0.1);        // 75 + 40/3
  perto(r.rvs, 1124, 1);          // (88,3 − 4) ÷ 6 × 80
  assert.equal(r.conclusao, 'DC 6,0 L/min · FE 62% · PAM 88 mmHg · RVS 1.124');
  assert.equal(r.detalhe, 'Dentro do esperado para um adulto em repouso.');
  assert.equal(r.perfil, null);
  assert.match(textos(r), /pressão ótima/);
});

test('dois de três volumes dão o terceiro', () => {
  assert.deepEqual(volumes({ vs: 70, vdf: 120 }), { vs: 70, vdf: 120, vsf: 50, avisos: [] });
  assert.equal(volumes({ vs: 70, vsf: 50 }).vdf, 120);
  // Com os três e sem bater, valem os volumes do ventrículo
  const osTres = volumes({ vs: 90, vdf: 120, vsf: 50 });
  assert.equal(osTres.vs, 70);
  assert.match(osTres.avisos[0], /não bate/);
  assert.match(volumes({ vdf: 50, vsf: 60 }).avisos[0], /menor/);
});

test('só a FC e o VS: débito, sem FE', () => {
  const r = calc({ fc: 70, vs: 70 });
  perto(r.dc, 4.9, 0.001);
  assert.equal(r.fe, null);
  assert.equal(r.conclusao, 'DC 4,9 L/min');
});

test('nada calculável: null; par incompleto: aviso', () => {
  assert.equal(calc({}), null);
  const soFc = calc({ fc: 80 });
  assert.match(soFc.avisos.join(' '), /volume sistólico/);
  assert.equal(soFc.passos.length, 0);
  assert.match(calc({ pas: 120 }).avisos.join(' '), /sistólica e a diastólica/);
  assert.match(calc({ pas: 80, pad: 90 }).avisos.join(' '), /menor que a sistólica/);
});

test('sem a PVC, a RVS usa 0 e avisa', () => {
  const r = calc({ fc: 70, vs: 70, pas: 120, pad: 80 });
  perto(r.rvs, (93.33 / 4.9) * 80, 1);
  assert.match(textos(r), /Sem a PVC/);
});

test('exercício: hiperdinâmico, sem classificar a pressão de esforço', () => {
  const r = calc(exemplo('Exercício'));
  perto(r.dc, 16.5, 0.001);
  assert.ok(r.rvs < 800);
  assert.equal(r.perfil, 'hiperdinamico');
  assert.doesNotMatch(textos(r), /hipertensão estágio/);
  assert.match(textos(r), /subestima/);   // PAM com FC alta
});

test('hipertensão: RVS alta, arteríolas fechadas pela lei de Poiseuille', () => {
  const r = calc(exemplo('Hipertensão'));
  perto(r.rvs, 1878, 1);
  assert.match(textos(r), /hipertensão estágio 2/);
  assert.equal(r.detalhe, 'Pressão na faixa de hipertensão estágio 2. Resistência vascular alta (vasoconstrição).');
  assert.match(textos(r), /fecharem 15% do raio/);
  const acao = r.passos.find((p) => p.acao).acao;
  assert.equal(acao.para, 'circulacao');
  assert.deepEqual(acao.valores, { modo: 'relativo', raioRel: 85, comprimentoRel: 100 });
});

test('insuficiência cardíaca: FE reduzida com VS mantido', () => {
  const r = calc(exemplo('Insuficiência cardíaca'));
  perto(r.fe, 27.3, 0.1);
  assert.match(r.detalhe, /reduzida/);
});

test('choques: hipovolêmico, cardiogênico e distributivo', () => {
  const hipo = calc(exemplo('Choque hipovolêmico'));
  assert.equal(hipo.perfil, 'hipovolemico');
  assert.match(textos(hipo), /Convergente/);
  assert.match(textos(hipo), /hipotensão/);
  const cardio = calc(exemplo('Choque cardiogênico'));
  assert.equal(cardio.perfil, 'cardiogenico');
  perto(cardio.fe, 15, 0.01);
  const septico = calc(exemplo('Choque séptico'));
  assert.equal(septico.perfil, 'distributivo');
  assert.ok(septico.pam < 65);
  assert.match(textos(septico), /abrirem 17% do raio/);
  // Sem PVC, débito baixo com vasoconstrição não escolhe entre os dois
  assert.equal(calc({ ...exemplo('Choque hipovolêmico'), pvc: null }).perfil, 'debito-baixo');
});

test('classificação da pressão: vale a pior das duas', () => {
  assert.equal(classificarPressao(118, 78), 'pressão ótima');
  assert.equal(classificarPressao(125, 70), 'pressão normal');
  assert.equal(classificarPressao(120, 92), 'hipertensão estágio 1');
  assert.equal(classificarPressao(185, 95), 'hipertensão estágio 3');
});

test('o raio levado para a circulação cabe na faixa do campo dela', () => {
  const raioRel = circulacao.grupos.flatMap((g) => g.campos).find((c) => c.id === 'raioRel');
  for (const dyn of [300, 3000]) {
    const r = raioPelaResistencia(dyn);
    assert.ok(r >= raioRel.min && r <= raioRel.max, `${dyn} → ${r}`);
  }
  perto(raioPelaResistencia(1000), 100, 1e-9);
});

test('todos os exemplos calculam e ficam dentro das faixas dos campos', () => {
  for (const ex of cardiovascular.exemplos) {
    for (const [id, x] of Object.entries(ex.valores)) {
      const c = campos.find((k) => k.id === id);
      assert.ok(c && x >= c.min && x <= c.max, `${ex.nome}: ${id} = ${x}`);
    }
    const r = calc(ex.valores);
    assert.ok(r.dc && r.fe && r.pam && r.rvs, ex.nome);
  }
});

test('alça pressão-volume: forma, trabalho e tempos do ciclo', async () => {
  const { fasesDaAlca, trabalhoDaAlca, temposDoCiclo } = await import('./alca-pv.js');
  const { specAlca, ALCA_NORMAL } = await import('./cardiovascular.js');
  const f = fasesDaAlca(ALCA_NORMAL);
  // A ejeção começa na diastólica com o VDF, passa pela sistólica e termina no VSF
  assert.deepEqual(f.ejecao[0], [120, 80]);
  perto(Math.max(...f.ejecao.map((p) => p[1])), 120, 0.5);
  perto(f.ejecao.at(-1)[0], 50, 1e-9);
  perto(f.enchimento.at(-1)[1], 10, 1e-9);
  // Trabalho ≈ VS × (pressão média da ejeção − enchimento): perto de 1 J no normal
  const normal = trabalhoDaAlca(ALCA_NORMAL);
  assert.ok(normal > 0.7 && normal < 1.1, `${normal}`);
  // O ciclo dura 60/FC; com a FC alta, quem encolhe é o enchimento
  perto(temposDoCiclo(75).ciclo, 0.8, 1e-9);
  assert.ok(temposDoCiclo(150).enchimento < temposDoCiclo(75).enchimento / 3);

  // Spec: só com os volumes e as pressões
  assert.equal(specAlca({ fc: 70, vs: 70 }, calc({ fc: 70, vs: 70 })), null);
  const v = exemplo('Insuficiência cardíaca');
  const s = specAlca(v, calc(v));
  assert.deepEqual(s.alca, { vdf: 220, vsf: 160, pas: 110, pad: 70 });
  assert.match(s.legenda, /direita: o ventrículo está dilatado/);
  assert.match(s.legenda, /27%/);
  const hipo = exemplo('Choque hipovolêmico');
  const sh = specAlca(hipo, calc(hipo));
  assert.match(sh.legenda, /esquerda/);
  assert.match(sh.legenda, /mais baixa/);
  assert.match(sh.legenda, /passa correndo/);
  assert.ok(trabalhoDaAlca(sh.alca) < normal / 2);
});

test('coração 3D: frequência, amplitude pela FE, dilatação e hipertrofia', async () => {
  const { reagirCoracao } = await import('./cardiovascular.js');
  assert.equal(reagirCoracao({}), null);
  const normal = reagirCoracao(completo(exemplo('Normal')));
  assert.equal(normal.fc, 75);
  perto(normal.amplitude, 61.5 / 60, 0.01);
  assert.equal(normal.dilatado, 0);
  assert.equal(normal.hipertrofia, 0);
  assert.equal(normal.destaque.valor, '62%');
  assert.equal(normal.conta, '130 → 50 mL');
  const ic = reagirCoracao(completo(exemplo('Insuficiência cardíaca')));
  perto(ic.dilatado, (220 - 150) / 90, 1e-9);
  assert.match(ic.frases.join(' '), /dilatado/);
  assert.match(ic.frases.join(' '), /quase não encolhe/);
  const has = reagirCoracao(completo(exemplo('Hipertensão')));
  assert.ok(has.hipertrofia >= 0.4);
  assert.match(has.frases.join(' '), /hipertrofia concêntrica/);
  // No exercício, a pressão alta é de esforço: sem hipertrofia
  assert.equal(reagirCoracao(completo(exemplo('Exercício'))).hipertrofia, 0);
  // Só a FC: bate, com a amplitude normal
  const soFc = reagirCoracao(completo({ fc: 130 }));
  assert.equal(soFc.amplitude, 1);
  assert.match(soFc.frases[0], /diástole/);
});

test('coração 3D: toda parte gravada nos modelos tem nome e frase', async () => {
  const { readFileSync } = await import('node:fs');
  const { PARTES } = await import('./coracao3d.js');
  for (const arquivo of ['corte', 'fora']) {
    const glb = readFileSync(new URL(`../../public/modelos/coracao/${arquivo}.glb`, import.meta.url));
    const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8'));
    const ids = json.nodes.flatMap((n) => n.extras?.partes ?? []);
    assert.ok(ids.length > 10, arquivo);
    for (const id of ids) assert.ok(PARTES[id]?.titulo && PARTES[id]?.nota, `${arquivo}: ${id}`);
    for (const m of json.meshes) assert.ok('_PARTE' in m.primitives[0].attributes, `${arquivo}: ${m.name}`);
  }
});
