// Testes da calculadora de ácido-base. Rodar com: npm run testar
// Conferem a interpretação da gasometria em casos clássicos, os exemplos da página e a coerência
// do catálogo de causas (cada causa precisa bater com o distúrbio que costuma provocar e só com ele).

import test from 'node:test';
import assert from 'node:assert/strict';

// animacao.js lê matchMedia ao carregar; no Node não existe
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { interpretarGasometria, acidoBase } = await import('./acido-base.js');
const { CAUSAS, causaExata } = await import('./acido-base-causas.js');

const interpretar = (valores, contexto = []) =>
  interpretarGasometria({ na: null, cl: null, albumina: null, ...valores }, contexto);

// Gasometria típica de cada distúrbio do catálogo
const TIPICOS = {
  acMetAG: { ph: 7.22, pco2: 20, hco3: 8, na: 135, cl: 98 },
  acMetHiper: { ph: 7.32, pco2: 30, hco3: 15, na: 138, cl: 113 },
  alcMet: { ph: 7.51, pco2: 47, hco3: 36, na: 138, cl: 90 },
  acResp: { ph: 7.34, pco2: 60, hco3: 31 },
  alcResp: { ph: 7.55, pco2: 25, hco3: 21 },
};

test('casos clássicos', async (t) => {
  const casos = [
    ['gasometria normal', { ph: 7.4, pco2: 40, hco3: 24, na: 140, cl: 104 }, 'Sem distúrbio ácido-base'],
    ['cetoacidose compensada', TIPICOS.acMetAG, 'Acidose metabólica com ânion gap elevado'],
    ['diarreia', TIPICOS.acMetHiper, 'Acidose metabólica com ânion gap normal (hiperclorêmica)'],
    ['vômitos', TIPICOS.alcMet, 'Alcalose metabólica'],
    ['acidose respiratória aguda', { ph: 7.24, pco2: 60, hco3: 26 }, 'Acidose respiratória aguda'],
    ['DPOC crônico com pH normal', { ph: 7.36, pco2: 60, hco3: 33 }, 'Acidose respiratória crônica'],
    ['alcalose respiratória crônica com pH normal', { ph: 7.43, pco2: 28, hco3: 18 }, 'Alcalose respiratória crônica'],
    ['acidose mista', { ph: 7.1, pco2: 50, hco3: 15, na: 140, cl: 100 }, 'Acidose metabólica com ânion gap elevado + acidose respiratória'],
    ['CAD com vômitos (pH normal)', { ph: 7.4, pco2: 40, hco3: 24, na: 140, cl: 90 }, 'Acidose metabólica com ânion gap elevado + alcalose metabólica'],
    ['pH 7,40 com pCO₂ e HCO₃⁻ altos', { ph: 7.4, pco2: 60, hco3: 36 }, 'Acidose respiratória + alcalose metabólica'],
    ['alcalose metabólica sem compensação', { ph: 7.44, pco2: 48, hco3: 32 }, 'Alcalose metabólica + acidose respiratória'],
    ['valores que não batem', { ph: 7.4, pco2: 60, hco3: 15 }, 'Confira os valores: eles não batem entre si'],
  ];
  for (const [nome, valores, esperado] of casos) {
    await t.test(nome, () => assert.equal(interpretar(valores).conclusao, esperado));
  }
});

test('ânion gap escondido: o texto bate com o HCO₃⁻', () => {
  const texto = (valores) => interpretar(valores).passos.find((p) => p.titulo === 'Ânion gap').texto;
  // HCO₃⁻ baixo pela compensação respiratória: não pode dizer que ele "não está baixo"
  const salicilato = texto({ ph: 7.5, pco2: 22, hco3: 17, na: 140, cl: 103 });
  assert.doesNotMatch(salicilato, /não está baixo/);
  assert.match(salicilato, /compensação do distúrbio respiratório/);
  // HCO₃⁻ normal: acidose escondida por uma alcalose
  assert.match(texto({ ph: 7.4, pco2: 40, hco3: 24, na: 140, cl: 90 }), /não está baixo/);
});

test('albumina baixa corrige o ânion gap', () => {
  const sem = interpretar(TIPICOS.acMetHiper);
  const com = interpretar({ ...TIPICOS.acMetHiper, albumina: 2 });
  assert.match(sem.conclusao, /ânion gap normal/);
  assert.match(com.conclusao, /ânion gap elevado/);
});

test('exemplos da página', async (t) => {
  const esperados = {
    'Cetoacidose diabética': 'Acidose metabólica com ânion gap elevado',
    Metanol: 'Acidose metabólica com ânion gap elevado',
    Diarreia: 'Acidose metabólica com ânion gap normal (hiperclorêmica)',
    'Vômitos': 'Alcalose metabólica',
    'DPOC crônico': 'Acidose respiratória crônica',
    'Crise de ansiedade': 'Alcalose respiratória aguda',
    'Intoxicação por AAS (misto)': 'Alcalose respiratória + acidose metabólica com ânion gap elevado',
  };
  assert.deepEqual(acidoBase.exemplos.map((e) => e.nome), Object.keys(esperados));
  for (const ex of acidoBase.exemplos) {
    await t.test(ex.nome, () => {
      const contexto = ex.contexto.map(acidoBase.contexto.porId);
      assert.ok(contexto.every(Boolean), `contexto com id inexistente: ${ex.contexto}`);
      const r = interpretar(ex.valores, contexto);
      assert.equal(r.conclusao, esperados[ex.nome]);
      assert.equal(r.avisos.length, 0, `avisos: ${r.avisos}`);
      const itens = r.passos.at(-1).itens;
      assert.ok(itens.every((i) => i.startsWith('✓')), `o contexto não bateu: ${itens}`);
    });
  }
});

test('catálogo: cada causa bate só com os distúrbios que costuma causar', async (t) => {
  for (const causa of CAUSAS) {
    await t.test(causa.nome, () => {
      for (const [chave, valores] of Object.entries(TIPICOS)) {
        const item = interpretar(valores, [causa]).passos.at(-1).itens[0];
        const deveBater = causa.esperado.includes(chave);
        assert.equal(item.startsWith('✓'), deveBater, `${chave}: ${item}`);
      }
    });
  }
});

test('catálogo: nomes e sinônimos não se repetem entre causas', () => {
  const vistos = new Map();
  for (const c of CAUSAS) {
    for (const s of [c.nome, ...c.sinonimos]) {
      const t = s.toLowerCase();
      assert.ok(!vistos.has(t) || vistos.get(t) === c.id, `"${s}" está em ${vistos.get(t)} e ${c.id}`);
      vistos.set(t, c.id);
    }
  }
});

test('catálogo: termos genéricos não viram uma causa só', () => {
  // Cada um destes serve para causas com quadros opostos; entram como texto livre
  for (const termo of ['intoxicação', 'diurético', 'hiperglicemia', 'obesidade']) {
    assert.equal(causaExata(termo), null, termo);
  }
});

test('ânion gap alto: passo que leva o sódio para o gap osmolar', () => {
  const r = interpretarGasometria({ ph: 7.15, pco2: 18, hco3: 6, na: 140, cl: 102 }, null);
  assert.match(r.conclusao, /ânion gap elevado/);
  const passo = r.passos.find((p) => p.acao);
  assert.equal(passo.acao.para, 'osmolaridade');
  assert.deepEqual(passo.acao.valores, { na: 140 });
  assert.match(passo.acao.origem, /ânion gap de 32/);
  // Ânion gap normal: sem o passo
  const diarreia = interpretarGasometria({ ph: 7.32, pco2: 30, hco3: 15, na: 138, cl: 113 }, null);
  assert.ok(!diarreia.passos.some((p) => p.acao));
});

test('PaO₂: passo de oxigenação que leva a gasometria para a respiratória', async () => {
  const { interpretarGasometria, acidoBase } = await import('./acido-base.js');
  const { calcularRespiratorio } = await import('./respiratorio.js');
  assert.ok(!interpretarGasometria({ ph: 7.4, pco2: 40, hco3: 24 }).passos.some((p) => p.acao?.para === 'respiratorio'));
  const dpoc = acidoBase.exemplos.find((e) => e.nome === 'DPOC crônico');
  const r = interpretarGasometria(dpoc.valores, null);
  const passo = r.passos.find((p) => p.acao?.para === 'respiratorio');
  assert.match(passo.texto, /insuficiência respiratória/);
  assert.deepEqual(passo.acao.valores, { pco2: 60, pao2: 58 });
  assert.match(passo.acao.origem, /pH 7,36/);
  // A PaO₂ não muda a interpretação ácido-base
  assert.equal(r.conclusao, interpretarGasometria({ ...dpoc.valores, pao2: null }, null).conclusao);
  // E chega coerente na respiratória
  assert.ok(calcularRespiratorio({ ...passo.acao.valores }).gradiente > 0);
});
