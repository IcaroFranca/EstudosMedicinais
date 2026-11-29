// Ferramentas que o assistente pode usar. As definições ficam aqui porque o servidor
// (api/chat.ts) manda os esquemas ao Claude e o navegador valida as entradas antes de rodar.
// Quem executa as ferramentas é o navegador: a busca no TabNet passa pelo /api/tabnet e
// as contas rodam no R dentro da página (webR), como no EpiFácil.

export const NOMES = {
  verOpcoes: 'ver_opcoes_tabnet',
  buscar: 'buscar_tabnet',
  tendencia: 'analisar_tendencia',
} as const;

export const FERRAMENTAS = [
  {
    name: NOMES.verOpcoes,
    description:
      'Abre o formulário de uma tabela do TabNet (DATASUS) e devolve as opções disponíveis: ' +
      'o que pode ir nas linhas (UF, região, município, sexo, faixa etária…), nas colunas, ' +
      'o conteúdo (casos, óbitos, internações…) e os anos (arquivos). ' +
      'Use sempre antes de buscar_tabnet, para escolher valores que existem nessa tabela.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object' as const,
      properties: {
        def: {
          type: 'string',
          description: 'Caminho da tabela, por exemplo "sinannet/cnv/denguebbr.def" ou "sim/cnv/obt10uf.def".',
        },
      },
      required: ['def'],
    },
  },
  {
    name: NOMES.buscar,
    description:
      'Faz a tabulação no TabNet e guarda os dados nesta conversa. Devolve um conjunto_id, ' +
      'os locais e os anos encontrados e os totais. Para analisar tendência, a coluna precisa ser o ano ' +
      '(por exemplo "Ano notificação", "Ano do Óbito", "Ano processamento") e a linha deve ser UF, ' +
      'região ou Brasil, para a população vir do IBGE. A tela mostra a tabela ao aluno; ' +
      'não repita os números todos na resposta.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object' as const,
      properties: {
        def: { type: 'string', description: 'O mesmo caminho usado em ver_opcoes_tabnet.' },
        linha: { type: 'string', description: 'Valor (campo "valor") de uma opção de linha.' },
        coluna: { type: 'string', description: 'Valor de uma opção de coluna. Para tendência, use a de ano.' },
        incremento: { type: 'string', description: 'Valor de uma opção de conteúdo.' },
        anos: {
          type: 'array',
          items: { type: 'string' },
          description: 'Valores dos arquivos (anos) a incluir. O ano mais recente costuma ter dados preliminares.',
        },
      },
      required: ['def', 'linha', 'coluna', 'incremento', 'anos'],
    },
  },
  {
    name: NOMES.tendencia,
    description:
      'Calcula as taxas (casos ÷ população do IBGE × multiplicador) e a tendência temporal de cada local ' +
      'por regressão de Prais-Winsten, com a variação percentual anual (VPA), IC95% e p (Antunes & Cardoso, 2015). ' +
      'Precisa de pelo menos 4 anos por local. A tela mostra o gráfico e a tabela ao aluno; ' +
      'na resposta, explique os achados principais.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object' as const,
      properties: {
        conjunto_id: { type: 'string', description: 'O conjunto_id devolvido por buscar_tabnet.' },
        multiplicador: {
          type: 'number',
          enum: [100, 1000, 10000, 100000],
          description: 'Taxa por quantos habitantes. O usual é 100000 (por 100 mil).',
        },
        locais: {
          type: 'array',
          items: { type: 'string' },
          description: 'Opcional: só estes locais (nomes como aparecem no conjunto). Sem isso, analisa todos.',
        },
      },
      required: ['conjunto_id', 'multiplicador'],
    },
  },
];
