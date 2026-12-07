// Testes do desenho do mapa do local (a projeção do GeoJSON para o SVG). Rodar com: npm run testar

import test from 'node:test';
import assert from 'node:assert/strict';
import { projetarAreas, limitesDeClasses, classeDe } from './mapa-local.js';

const quadrado = (codarea, oeste, sul, lado) => ({
  type: 'Feature', properties: { codarea },
  geometry: { type: 'Polygon', coordinates: [[[oeste, sul], [oeste + lado, sul], [oeste + lado, sul + lado], [oeste, sul + lado], [oeste, sul]]] },
});

test('o mapa ocupa a largura pedida, com a margem, e o norte fica em cima', () => {
  // No equador a longitude não encolhe: um quadrado de 2° vira um quadrado na tela
  const { largura, altura, areas } = projetarAreas([quadrado('52', -1, -1, 2)], 100, 10);
  assert.equal(largura, 100);
  assert.equal(altura, 100);
  assert.equal(areas[0].codigo, '52');
  // Começa no canto sudoeste: x na margem, y embaixo
  assert.equal(areas[0].d, 'M10,90L90,90L90,10L10,10L10,90Z');
  assert.deepEqual(areas[0].caixa, [10, 10, 90, 90]);
});

test('longe do equador a longitude encolhe pelo cosseno da latitude', () => {
  // A 60° de latitude, 1° de longitude mede metade de 1° de latitude: o quadrado fica com o dobro da altura
  const { altura } = projetarAreas([quadrado('1', 0, 59, 2)], 100, 0);
  assert.equal(altura, 200);
});

test('MultiPolygon e buracos viram subcaminhos da mesma área', () => {
  const ilhas = {
    type: 'Feature', properties: { codarea: '33' },
    geometry: {
      type: 'MultiPolygon',
      coordinates: [
        [[[0, 0], [1, 0], [1, 1], [0, 0]], [[0.6, 0.2], [0.8, 0.2], [0.8, 0.4], [0.6, 0.2]]],
        [[[2, 0], [3, 0], [3, 1], [2, 0]]],
      ],
    },
  };
  const { areas } = projetarAreas([ilhas], 300, 0);
  assert.equal(areas.length, 1);
  assert.equal(areas[0].d.match(/M/g).length, 3);
  assert.equal(areas[0].d.match(/Z/g).length, 3);
});

test('faixas de cor por quantis: mais ou menos o mesmo número de áreas em cada uma', () => {
  const valores = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const limites = limitesDeClasses(valores, 5);
  assert.deepEqual(limites, [2, 4, 6, 8]);
  assert.deepEqual(valores.map((v) => classeDe(v, limites)), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
});

test('faixas de cor: valores muito desiguais não deixam tudo na primeira faixa, e empates não repetem limite', () => {
  // População: uma área enorme e várias pequenas
  const limites = limitesDeClasses([10, 12, 15, 20, 30, 1000000], 5);
  assert.equal(classeDe(1000000, limites), limites.length);
  assert.equal(classeDe(10, limites), 0);
  assert.ok(classeDe(20, limites) > classeDe(12, limites));
  // Todos iguais: uma faixa só, sem limite
  assert.deepEqual(limitesDeClasses([5, 5, 5, 5]), []);
  assert.deepEqual(limitesDeClasses([1, 1, 1, 9], 5), [1]);
  // Sem números (e com buracos), nenhum limite
  assert.deepEqual(limitesDeClasses([undefined, NaN]), []);
});
