// Testes da pirâmide etária. Rodar com: npm run testar
// A tabulação de exemplo é a resposta real do TabNet para Goiânia em 2025 (estimativas do
// Ministério da Saúde, tabela ibge/cnv/popsvs2024br.def), em faixas de 5 anos por sexo.

import test from 'node:test';
import assert from 'node:assert/strict';
import { lerFaixa, lerTabulacao, indicadoresDemograficos, descreverFormato, piramideDeSerie } from './piramide-calculo.js';

const GOIANIA_2025 = `"Faixa Etária 2";"Masculino";"Feminino";"Total"
"De 0 a 4 anos";40923;39202;80125
"De 5 a 9 anos";46057;44589;90646
"De 10 a 14 anos";47132;45616;92748
"De 15 a 19 anos";48294;47145;95439
"De 20 a 24 anos";55842;55857;111699
"De 25 a 29 anos";60912;62207;123119
"De 30 a 34 anos";60301;61644;121945
"De 35 a 39 anos";59186;62145;121331
"De 40 a 44 anos";58809;64450;123259
"De 45 a 49 anos";53573;60580;114153
"De 50 a 54 anos";45340;52401;97741
"De 55 a 59 anos";38968;46833;85801
"De 60 a 64 anos";32683;41868;74551
"De 65 a 69 anos";25585;35253;60838
"De 70 a 74 anos";18316;27135;45451
"De 75 a 79 anos";12221;18852;31073
"De 80 anos ou mais";12170;21167;33337
"Total";716312;786944;1503256`;

const perto = (a, b, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `${a} deveria ser ${b}`);

test('lerFaixa entende os rótulos do TabNet', () => {
  assert.deepEqual(lerFaixa('De 0 a 4 anos'), { inicio: 0, fim: 4 });
  assert.deepEqual(lerFaixa('De 80 anos ou mais'), { inicio: 80, fim: null });
  assert.deepEqual(lerFaixa('80 anos e mais'), { inicio: 80, fim: null });
  assert.equal(lerFaixa('Idade ignorada'), null);
});

test('lerTabulacao: faixas em ordem e totais que batem com o TabNet', () => {
  const p = lerTabulacao(GOIANIA_2025);
  assert.equal(p.grupos.length, 17);
  assert.equal(p.grupos[0].rotulo, '0–4');
  assert.equal(p.grupos.at(-1).rotulo, '80+');
  assert.equal(p.homens, 716312);
  assert.equal(p.mulheres, 786944);
  assert.equal(p.total, 1503256);
});

test('lerTabulacao: "-" é zero e linhas sem faixa ficam de fora, registradas', () => {
  const p = lerTabulacao('"Faixa";"Masculino";"Feminino";"Total"\n"De 0 a 4 anos";-;3;3\n"Idade ignorada";1;1;2\n"Total";1;4;5');
  assert.equal(p.grupos.length, 1);
  assert.equal(p.grupos[0].homens, 0);
  assert.equal(p.total, 3);
  assert.deepEqual(p.ignoradas, [{ rotulo: 'Idade ignorada', pessoas: 2 }]);
});

test('lerFaixa aceita as grafias do menor de 1 ano e a idade simples', () => {
  for (const r of ['Menor 1 ano', 'Menos de 1 ano', 'Menos que 1 ano de idade', '< 1 ano']) {
    assert.deepEqual(lerFaixa(r), { inicio: 0, fim: 0 }, r);
  }
  assert.deepEqual(lerFaixa('1 a 4 anos'), { inicio: 1, fim: 4 });
  assert.deepEqual(lerFaixa('5  anos'), { inicio: 5, fim: 5 });
  assert.deepEqual(lerFaixa('10 anos'), { inicio: 10, fim: 10 });
  const p = lerTabulacao('"F";"Masculino";"Feminino";"Total"\n"Menor 1 ano";10;10;20\n"1 a 4 anos";40;40;80');
  assert.deepEqual(p.grupos.map((g) => g.rotulo), ['<1', '1–4']);
  assert.equal(p.ignoradas.length, 0);
});

test('lerTabulacao: sem colunas de sexo dá erro claro', () => {
  assert.throws(() => lerTabulacao('"Faixa";"Total"\n"De 0 a 4 anos";10'), /separada por sexo/);
});

test('indicadores demográficos de Goiânia em 2025 (definições da RIPSA)', () => {
  const ind = indicadoresDemograficos(lerTabulacao(GOIANIA_2025));
  // jovens = 80125 + 90646 + 92748 = 263519; idosos (60+) = 245250; ativos = 994487
  assert.equal(ind.jovens, 263519);
  assert.equal(ind.idosos, 245250);
  assert.equal(ind.ativos, 994487);
  perto(ind.pctJovens, 17.53);
  perto(ind.pctIdosos, 16.31);
  perto(ind.razaoDependencia, 51.16);
  perto(ind.indiceEnvelhecimento, 93.07);
  perto(ind.razaoSexos, 91.02);
  perto(ind.razaoSexosIdosos, 69.99); // 100.975 homens e 144.275 mulheres de 60+
});

test('formato: Goiânia é envelhecida, com menos crianças pequenas e mais idosas', () => {
  const p = lerTabulacao(GOIANIA_2025);
  const frases = descreverFormato(p, indicadoresDemograficos(p));
  assert.match(frases[0], /envelhecimento populacional/);
  assert.ok(frases.some((f) => f.includes('0 a 4 anos')));
  assert.ok(frases.some((f) => f.includes('sobremortalidade masculina')));
});

test('formato: base larga quando há muitos jovens', () => {
  const csv = '"F";"Masculino";"Feminino";"Total"\n"De 0 a 4 anos";200;200;400\n"De 5 a 9 anos";150;150;300\n"De 10 a 14 anos";100;100;200\n"De 15 a 19 anos";100;100;200\n"De 60 a 64 anos";50;50;100';
  const p = lerTabulacao(csv);
  assert.match(descreverFormato(p, indicadoresDemograficos(p))[0], /Base larga/);
});

test('piramideDeSerie: faixas de 5 anos com a última aberta e totais', () => {
  const p = piramideDeSerie([0, 5, 85], [[10, 20, 3], [11, 19, 6]]);
  assert.deepEqual(p.grupos.map((g) => g.rotulo), ['0–4', '5–84', '85+']);
  assert.equal(p.grupos[2].fim, null);
  assert.equal(p.homens, 33);
  assert.equal(p.mulheres, 36);
  assert.equal(p.total, 69);
});

test('tabela de lugares por faixa (mapa de calor): indicadores de cada lugar, sem a linha de total', async () => {
  const { lerTabelaPorFaixa } = await import('./piramide-calculo.js');
  const csv = `"Município";"De 0 a 4 anos";"De 5 a 9 anos";"De 10 a 14 anos";"De 15 a 59 anos";"De 60 a 64 anos";"De 80 anos ou mais";"Total"
"520005 ABADIA DE GOIAS";100;100;100;500;150;50;1000
"520010 ABADIANIA";-;50;50;300;60;40;500
"Total";100;150;150;800;210;90;1500`;
  const lugares = lerTabelaPorFaixa(csv);
  assert.equal(lugares.length, 2);
  assert.equal(lugares[0].rotulo, '520005 ABADIA DE GOIAS');
  assert.equal(lugares[0].indicadores.total, 1000);
  assert.equal(lugares[0].indicadores.pctJovens, 30);
  assert.equal(lugares[0].indicadores.pctIdosos, 20);
  assert.ok(Math.abs(lugares[0].indicadores.indiceEnvelhecimento - 66.667) < 0.01);
  // "-" é zero
  assert.equal(lugares[1].indicadores.pctJovens, 20);
  assert.equal(lugares[1].indicadores.razaoSexos, undefined);
});
