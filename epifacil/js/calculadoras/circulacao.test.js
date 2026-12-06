// Testes da física da circulação (bloco de Poiseuille). Rodar com: npm run testar
// Valores de referência conferidos à mão (em SI e depois convertidos).

import test from 'node:test';
import assert from 'node:assert/strict';

// animacao.js lê matchMedia ao carregar; no Node não existe
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const {
  poiseuille, poiseuilleRelativo, viscosidadePeloHematocrito, regime, calcularCirculacao, graficoCirculacao, circulacao, n,
} = await import('./circulacao.js');

const relativo = (a, b, tol = 0.02) => assert.ok(Math.abs(a - b) <= Math.abs(b) * tol, `${a} deveria ser ${b}`);
const exemplo = (nome) => circulacao.exemplos.find((e) => e.nome === nome).valores;
const textos = (r) => [r.conclusao, r.detalhe, ...r.avisos, ...r.passos.flatMap((p) => [p.titulo, p.texto, ...(p.itens ?? [])])].join(' ');

test('relativo: raio pela metade, fluxo a 6,25% (16 vezes menor)', () => {
  const r = calcularCirculacao(exemplo('Raio pela metade'));
  relativo(r.fluxo, 1 / 16, 1e-9);
  assert.equal(r.conclusao, 'Fluxo a 6,25% do normal');
  assert.match(textos(r), /16 vezes menor/);
  assert.match(textos(r), /clássico da prova/);
});

test('relativo: 10% de vasoconstrição aumenta a resistência em 52%', () => {
  const r = calcularCirculacao(exemplo('Vasoconstrição de 10%'));
  relativo(r.resistencia, 1.524, 0.001);
  relativo(r.fluxo, 0.6561, 0.001);
});

test('relativo: comprimento e viscosidade entram direto, sem potência', () => {
  relativo(poiseuilleRelativo({ raio: 1, comprimento: 2 }).fluxo, 0.5, 1e-9);
  relativo(poiseuilleRelativo({ raio: 1, viscosidade: 3 }).resistencia, 3, 1e-9);
  relativo(poiseuilleRelativo({ raio: 2 }).fluxo, 16, 1e-9);
});

test('viscosidade pelo hematócrito: plasma, sangue normal, policitemia e anemia', () => {
  relativo(viscosidadePeloHematocrito(0), 1.2, 1e-9);
  relativo(viscosidadePeloHematocrito(45), 3.5, 1e-9);
  const policitemia = calcularCirculacao(exemplo('Policitemia'));
  relativo(policitemia.fluxo, 0.70, 0.01); // η = 5,0 mPa·s com Ht 60%: fluxo a 70%
  assert.match(textos(policitemia), /policitemia/);
  const anemia = calcularCirculacao(exemplo('Anemia'));
  assert.ok(anemia.fluxo > 1.5, `${anemia.fluxo}`);
  assert.match(textos(anemia), /anemia/);
});

test('com números: carótida (Poiseuille em SI)', () => {
  const r = poiseuille({ pressao: 0.5, raio: 3, comprimento: 10, viscosidade: 3.5 });
  // R = 8 × 0,0035 × 0,1 ÷ (π × 0,003⁴) = 1,100e7 Pa·s/m³ = 0,001375 mmHg·min/mL
  relativo(r.resistencia, 0.001375);
  relativo(r.fluxo, 363.6);
  relativo(r.reynolds, 389.5);
  assert.equal(regime(r.reynolds), 'laminar');          // num trecho reto, abaixo de 2.000
  assert.equal(regime(r.reynolds, 'jato'), 'laminar');  // e abaixo de 400 mesmo numa bifurcação
});

test('com números: raio pela metade divide o fluxo por 16', () => {
  const base = { pressao: 10, raio: 1, comprimento: 5, viscosidade: 3.5 };
  relativo(poiseuille(base).fluxo / poiseuille({ ...base, raio: 0.5 }).fluxo, 16, 1e-9);
});

test('leito capilar: bilhões em paralelo dão conta do débito cardíaco', () => {
  const r = calcularCirculacao(exemplo('Leito capilar'));
  relativo(r.fluxoTotal, 4360, 0.03);
  assert.equal(r.regime, 'laminar');
  assert.match(textos(r), /débito cardíaco/);
  assert.match(textos(r), /Fåhræus/);
});

test('com números: sem viscosidade nem hematócrito, usa o sangue normal', () => {
  const r = calcularCirculacao({ modo: 'absoluto', pressao: 10, raio: 1, comprimento: 5, viscosidade: null, hematocrito: null, paralelo: null });
  assert.equal(r.viscosidade, 3.5);
  assert.match(r.avisos.join(' '), /sangue normal/);
  const comHt = calcularCirculacao({ modo: 'absoluto', pressao: 10, raio: 1, comprimento: 5, viscosidade: null, hematocrito: 60, paralelo: null });
  assert.ok(comHt.viscosidade > 5);
});

test('gráficos: r⁴ contra r² no relativo, e o fluxo ao vivo com números', () => {
  const g = graficoCirculacao(exemplo('Raio pela metade'));
  const em50 = (s) => g.series.find((x) => x.nome.includes(s)).pontos.find(([x]) => x === 50)[1];
  relativo(em50('r⁴'), 6.25, 1e-9);
  relativo(em50('r²'), 25, 1e-9);
  relativo(g.marcador.y, 6.25, 1e-9);
  const a = graficoCirculacao(exemplo('Carótida'));
  assert.equal(a.x.max, 5); // 1,5 × 3 mm → teto redondo 5
  relativo(a.marcador.y, 363.6);
});

test('números com três algarismos', () => {
  assert.equal(n(0.000000847), '0,000000847');
  assert.equal(n(6.25), '6,25');
  assert.equal(n(1286.4), '1.286'); // de 100 para cima, o inteiro
});

test('todos os exemplos calculam e ficam dentro das faixas dos campos', () => {
  const campos = circulacao.grupos.flatMap((g) => g.campos).filter((c) => !c.escolha);
  for (const ex of circulacao.exemplos) {
    for (const [id, x] of Object.entries(ex.valores)) {
      if (['modo', 'local', 'formato'].includes(id)) continue;
      const c = campos.find((k) => k.id === id);
      assert.ok(c && x >= c.min && x <= c.max, `${ex.nome}: ${id} = ${x}`);
    }
    const escolhas = Object.fromEntries(circulacao.grupos.flatMap((g) => g.campos).filter((c) => c.escolha).map((c) => [c.id, ex.valores[c.id] ?? c.escolha[0].id]));
    const valores = Object.fromEntries(campos.map((c) => [c.id, ex.valores[c.id] ?? null]));
    assert.ok(calcularCirculacao({ ...valores, ...escolhas }).conclusao, ex.nome);
  }
});

test('estenose: continuidade, Bernoulli e o "4" que vem da densidade do sangue', async () => {
  const { estenose, gravidadeAortica, MEIO_RHO_MMHG } = await import('./circulacao.js');
  relativo(MEIO_RHO_MMHG, 3.975, 0.001);
  // Diâmetro pela metade: área a ¼, velocidade ×4, Reynolds ×2
  const e = estenose({ velocidade: 1, diametro: 20, diametroEstreito: 10 });
  relativo(e.areaEstreita / e.area, 0.25, 1e-9);
  relativo(e.velocidadeEstreita, 4, 1e-9);
  relativo(e.gradienteSimples, 64, 1e-9);
  relativo(e.gradienteCompleto, 60, 1e-9);
  relativo(e.reynoldsVezes, 2, 1e-9);
  assert.equal(gravidadeAortica(1.5), null);
  assert.equal(gravidadeAortica(2.5), 'leve');
  assert.equal(gravidadeAortica(3.4), 'moderada');
  assert.equal(gravidadeAortica(4), 'grave');
});

test('estenose: exemplos moderado e grave, coerentes pela velocidade e pela área', () => {
  const moderada = calcularCirculacao(exemplo('Estenose aórtica moderada'));
  relativo(moderada.velocidadeEstreita, 3.369, 0.01);
  assert.ok(moderada.areaEstreita > 1 && moderada.areaEstreita < 1.5);
  assert.match(textos(moderada), /estenose aórtica moderada/);
  const grave = calcularCirculacao(exemplo('Estenose aórtica grave'));
  relativo(grave.velocidadeEstreita, 4.938, 0.01);
  assert.ok(grave.areaEstreita < 1);
  assert.match(textos(grave), /estenose aórtica grave/);
  assert.match(grave.conclusao, /4,94 m\/s · gradiente de 97,5 mmHg/);
  // Diâmetros trocados: aviso
  assert.match(calcularCirculacao({ modo: 'estenose', velocidade: 1, diametro: 10, diametroEstreito: 12 }).avisos.join(' '), /confira os diâmetros/);
});

test('relativo: o passo da estenose (área a ¼, velocidade ×4, Reynolds ×2)', () => {
  const r = calcularCirculacao(exemplo('Raio pela metade'));
  const passo = r.passos.find((p) => p.titulo.startsWith('Se o estreitamento'));
  assert.match(passo.conta, /25%.*4 vezes maior.*2 vezes maior/);
});

test('gráfico da estenose: o gradiente dispara com o aperto', () => {
  const g = graficoCirculacao(exemplo('Estenose aórtica grave'));
  const em = (x) => g.series[0].pontos.find(([p]) => Math.abs(p - x) < 1e-9)[1];
  relativo(em(0), 4, 1e-9);       // sem estenose: 4 × 1²
  relativo(em(50), 64, 1e-9);     // diâmetro pela metade
  relativo(g.marcador.x, 55, 1e-9);
  assert.equal(g.x.max, 60); // 55% + 5 → 60; o gradiente não passa de ~160 mmHg no gráfico
});

test('regime: 2.000 num trecho reto, 400 numa bifurcação ou saída de estenose', () => {
  assert.equal(regime(1999), 'laminar');
  assert.equal(regime(2000), 'turbulento');
  assert.equal(regime(399, 'jato'), 'laminar');
  assert.equal(regime(400, 'jato'), 'turbulento');
});

test('laminar ou turbulento: os exemplos clínicos', () => {
  const calc = (nome) => calcularCirculacao({ viscosidade: null, hematocrito: null, ...exemplo(nome) });
  const aorta = calc('Aorta em repouso');
  relativo(aorta.reynolds, 1514, 0.01);
  assert.equal(aorta.regime, 'laminar');
  assert.match(textos(aorta), /bifurcação ou logo depois de uma estenose/);
  const anemia = calc('Sopro da anemia');
  assert.equal(anemia.regime, 'turbulento');
  assert.ok(anemia.viscosidade < 2.1);
  assert.match(textos(anemia), /Sopro funcional da anemia/);
  const carotida = calc('Estenose de carótida');
  relativo(carotida.reynolds, 2271, 0.01);
  assert.match(textos(carotida), /sopro carotídeo/);
  const braquial = calc('Braquial sem manguito');
  assert.equal(braquial.regime, 'laminar');
  assert.ok(braquial.reynolds < 200);
  const pressao = calc('Medida da pressão');
  relativo(pressao.reynolds, 1333, 0.01);
  assert.equal(pressao.regime, 'turbulento'); // jato: acima de 400
  assert.match(textos(pressao), /Korotkoff/);
});

test('gráfico do Reynolds: reta pela velocidade e a linha do limite', () => {
  const g = graficoCirculacao(exemplo('Aorta em repouso'));
  const limite = g.series.find((x) => x.tipo === 'referencia');
  assert.equal(limite.pontos[0][1], 2000);
  assert.ok(g.x.max >= 0.264); // passa da velocidade que leva a 2.000
  relativo(g.marcador.y, 1514, 0.01);
});

test('Laplace no vaso: aorta, aneurisma e capilar', async () => {
  const { tensaoVaso, T_AORTA } = await import('./circulacao.js');
  relativo(T_AORTA, 166.65, 0.001); // 13.332 Pa × 0,0125 m
  const aneurisma = calcularCirculacao(exemplo('Aneurisma de aorta'));
  relativo(aneurisma.tensao / T_AORTA, 2.4, 1e-9);
  assert.match(textos(aneurisma), /ciclo que se alimenta/);
  const capilar = calcularCirculacao(exemplo('Capilar'));
  relativo(capilar.tensao, 0.01, 0.001);
  assert.match(textos(capilar), /Por que o capilar não estoura/);
  relativo(tensaoVaso(100, 25), 2 * T_AORTA, 1e-9);
});

test('Laplace no coração: hipertrofia normaliza o estresse, o dilatado sobe', async () => {
  const { SIGMA_NORMAL } = await import('./circulacao.js');
  relativo(SIGMA_NORMAL, 20.0, 0.001); // 16.000 Pa × 0,025 ÷ 0,02
  const hipertrofia = calcularCirculacao(exemplo('Hipertrofia na hipertensão'));
  relativo(hipertrofia.estresse, 21.43, 0.01);
  assert.match(textos(hipertrofia), /hipertrofia concêntrica da hipertensão/);
  const dilatado = calcularCirculacao(exemplo('Ventrículo dilatado'));
  relativo(dilatado.estresse, 32.08, 0.01);
  assert.match(textos(dilatado), /Estresse alto/);
  assert.match(textos(dilatado), /ventrículo dilatado da insuficiência cardíaca/);
});

test('Laplace no alvéolo: surfactante e o prematuro', () => {
  const com = calcularCirculacao(exemplo('Alvéolo com surfactante'));
  relativo(com.pressao, 4.08, 0.01); // 2 × 0,02 ÷ 0,0001 = 400 Pa
  assert.match(textos(com), /iguala as pressões/);
  const prematuro = calcularCirculacao(exemplo('Prematuro sem surfactante'));
  relativo(prematuro.pressao, 20.39, 0.01);
  assert.match(textos(prematuro), /desconforto respiratório do recém-nascido/);
});

test('gráficos do Laplace', () => {
  const coracao = graficoCirculacao(exemplo('Ventrículo dilatado'));
  assert.equal(coracao.series.find((x) => x.tipo === 'referencia').pontos[0][1].toFixed(1), '20.0');
  const alveolo = graficoCirculacao(exemplo('Prematuro sem surfactante'));
  relativo(alveolo.marcador.y, 20.39, 0.01);
  const vaso = graficoCirculacao(exemplo('Aneurisma de aorta'));
  assert.equal(vaso.x.max, 50); // 1,5 × 30 → 50
});

test('tubo animado: acompanha os resultados de cada modo', async () => {
  const { tuboCirculacao, ritmoDaVelocidade, forcaDoReynolds, calibreDoRaio } = await import('./circulacao.js');
  const tubo = (nome) => { const v = { viscosidade: null, hematocrito: null, local: 'reto', ...exemplo(nome) }; return tuboCirculacao(v, calcularCirculacao(v)); };
  // Escalas
  relativo(ritmoDaVelocidade(0.2), 1, 1e-9);
  relativo(ritmoDaVelocidade(2), 2, 1e-9);
  assert.equal(forcaDoReynolds(2000, 2000), 0.35);
  relativo(forcaDoReynolds(20000, 2000), 0.675, 1e-9);
  assert.equal(forcaDoReynolds(200000, 2000), 1);
  relativo(calibreDoRaio(20), 1.45, 1e-9);
  relativo(calibreDoRaio(0.001), 0.3, 1e-9);
  // Relativo: o vaso inteiro estreita e o sangue fica 4 vezes mais devagar (fluxo a 6,25% ÷ área a 25%)
  const metade = tubo('Raio pela metade');
  assert.equal(metade.calibre, 0.5);
  relativo(metade.ritmo, 0.25, 1e-9);
  assert.equal(metade.turbulencia, 'nenhuma');
  assert.match(metade.legenda, /fluxo fica a 6,25%.*4 vezes mais devagar/);
  assert.ok(tubo('Anemia').ritmo > 1); // sangue mais fino corre mais
  // Com números: a aorta mais larga e mais rápida que o capilar
  assert.ok(tubo('Carótida').calibre > tubo('Leito capilar').calibre);
  assert.ok(tubo('Carótida').ritmo > tubo('Leito capilar').ritmo);
  // Estenose: jato turbulento, mais forte na grave que na moderada
  const grave = tubo('Estenose aórtica grave');
  assert.equal(grave.turbulencia, 'depois');
  assert.ok(grave.forca > tubo('Estenose aórtica moderada').forca);
  // Reynolds: a anemia, mais acima do limite, tem redemoinhos mais fortes que a carótida
  assert.equal(tubo('Sopro da anemia').turbulencia, 'toda');
  assert.equal(tubo('Braquial sem manguito').turbulencia, 'nenhuma');
  assert.equal(tubo('Medida da pressão').estreitamento, 0.5);
  assert.equal(tubo('Aorta normal'), null);
});

test('exemplos agrupados por modo: todo exemplo diz o modo, e os nomes não se repetem', () => {
  assert.equal(circulacao.exemplosPor, 'modo');
  const modos = circulacao.grupos[0].campos[0].escolha.map((o) => o.id);
  for (const ex of circulacao.exemplos) assert.ok(modos.includes(ex.valores.modo), ex.nome);
  for (const m of modos) assert.ok(circulacao.exemplos.some((ex) => ex.valores.modo === m), `modo ${m} sem exemplo`);
  const nomes = circulacao.exemplos.map((ex) => ex.nome);
  assert.equal(new Set(nomes).size, nomes.length);
});
