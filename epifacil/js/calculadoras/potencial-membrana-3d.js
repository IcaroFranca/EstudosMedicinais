// Modelo 3D da calculadora de potencial de membrana: o canal de potássio KcsA, com os íons K⁺ no
// filtro de seletividade. O arquivo fica em public/moleculas/, tirado do PDB (domínio público).

const COR = { a: '#7c9cc9', b: '#9fb3cc', c: '#7c9cc9', d: '#9fb3cc', filtro: '#f2b705', ion: '#8e7cc3' };

// O filtro de seletividade é a sequência TVGYG (resíduos 75 a 79) de cada uma das quatro subunidades
const FILTRO = [75, 76, 77, 78, 79];
const notasDoFiltro = Object.fromEntries(['A', 'B', 'C', 'D'].flatMap((cadeia) => FILTRO.map((resi) => [
  `${cadeia}:${resi}`,
  'Parte do filtro de seletividade (TVGYG): os oxigênios das carbonilas fazem o papel da água em volta do K⁺.',
])));

const canal = {
  id: 'canal-k',
  nome: 'Canal de K⁺',
  cadeias: { A: '1', B: '2', C: '3', D: '4' },
  nomes: { K: 'Íon potássio (K⁺)' },
  notas: { K: 'Na fila do poro, os íons K⁺ passam um atrás do outro, separados por água.', ...notasDoFiltro },
  estados: [
    {
      id: 'aberto', rotulo: 'Canal KcsA com K⁺', arquivo: '/moleculas/canal-potassio.pdb',
      texto: 'As quatro subunidades formam o poro no meio. Os íons K⁺ (roxo) estão na fila do filtro de seletividade (amarelo), na parte de cima, voltada para fora da célula.',
    },
  ],
  vistas: [
    { rotulo: 'Inteiro', foco: null },
    { rotulo: 'Filtro de seletividade', foco: { within: { distance: 6, sel: { resn: 'K' } } } },
  ],
  legenda: [
    { cor: COR.a, texto: 'Subunidades 1 e 3' },
    { cor: COR.b, texto: 'Subunidades 2 e 4' },
    { cor: COR.filtro, texto: 'Filtro de seletividade (TVGYG)' },
    { cor: COR.ion, texto: 'Íons K⁺' },
  ],
  desenhar(viewer) {
    const cores = { A: COR.a, B: COR.b, C: COR.c, D: COR.d };
    for (const [cadeia, cor] of Object.entries(cores)) viewer.setStyle({ chain: cadeia, hetflag: false }, { cartoon: { color: cor, opacity: 0.9 } });
    viewer.addStyle({ resi: FILTRO, hetflag: false }, { stick: { radius: 0.2, colorscheme: 'yellowCarbon' } });
    viewer.setStyle({ resn: 'K' }, { sphere: { radius: 0.9, color: COR.ion } });
    // De lado (o poro na vertical, a parte de fora em cima), e não olhando de cima para o poro
    viewer.rotate(-90, 'x');
    return null;
  },
  texto: [
    'Em repouso, a membrana deixa passar muito mais K⁺ do que Na⁺, e é por canais como este que o K⁺ vaza para fora. Por isso o potencial de repouso fica perto do E K⁺ calculado pela equação de Nernst.',
    'O canal escolhe o K⁺ e barra o Na⁺, que é menor. No filtro de seletividade, os oxigênios das carbonilas da sequência TVGYG ficam na distância certa para substituir a água que envolve o K⁺; o Na⁺ não encaixa e não perde a água tão fácil.',
    'Este é o KcsA, de uma bactéria, o primeiro canal de K⁺ com a estrutura resolvida, que deu o Nobel de Química de 2003 a Roderick MacKinnon. Os canais de K⁺ humanos têm o mesmo filtro.',
  ],
  credito: 'Estrutura PDB 1K4C: Zhou Y et al., Nature. 2001;414:43-8. Dados do Protein Data Bank (rcsb.org), domínio público.',
};

export const moleculasPotencial = {
  titulo: 'Em 3D',
  descricao: 'O canal por onde o K⁺ vaza na membrana em repouso. Gire com o mouse ou o dedo.',
  moleculas: [canal],
};
