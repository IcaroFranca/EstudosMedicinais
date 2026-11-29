// Ferramentas que o assistente pode usar. As definições ficam aqui porque o servidor
// (api/chat.ts) manda os esquemas ao Claude e o navegador valida as entradas antes de rodar.
// Quem executa as ferramentas é o navegador: TabNet e OMS passam pelos intermediários
// /api/tabnet e /api/oms, e as contas rodam no R dentro da página (webR), como no EpiFácil.

export const NOMES = {
  verOpcoes: 'ver_opcoes_tabnet',
  opcoesFiltro: 'buscar_opcoes_filtro_tabnet',
  buscar: 'buscar_tabnet',
  indicadorOms: 'buscar_indicador_oms',
  dadosOms: 'buscar_dados_oms',
  tendencia: 'analisar_tendencia',
} as const;

const objeto = (properties: Record<string, unknown>, required: string[]) => ({
  type: 'object' as const, properties, required,
});

export const FERRAMENTAS = [
  {
    name: NOMES.verOpcoes,
    description:
      'Abre o formulário de uma tabela do TabNet (DATASUS) e devolve as opções: o que pode ir nas linhas (UF, região, ' +
      'município, sexo, faixa etária…), nas colunas, o conteúdo (casos, óbitos, internações…), os anos (arquivos) e os ' +
      'filtros (por exemplo, Categoria CID-10, Capítulo CID-10, sexo, faixa etária). Use sempre antes de buscar_tabnet.',
    eager_input_streaming: true,
    input_schema: objeto({
      def: { type: 'string', description: 'Caminho da tabela, por exemplo "sinannet/cnv/denguebbr.def" ou "sim/cnv/obt10uf.def".' },
    }, ['def']),
  },
  {
    name: NOMES.opcoesFiltro,
    description:
      'Procura opções dentro de um filtro grande do TabNet (como "Categoria CID-10", com milhares de opções). ' +
      'Exemplo: filtro "SCategoria_CID-10" e termo "E66" para obesidade. Devolve os valores para usar em buscar_tabnet.',
    eager_input_streaming: true,
    input_schema: objeto({
      def: { type: 'string', description: 'O mesmo caminho usado em ver_opcoes_tabnet.' },
      filtro: { type: 'string', description: 'Nome do filtro (campo "filtro" de ver_opcoes_tabnet), por exemplo "SCategoria_CID-10".' },
      termo: { type: 'string', description: 'Texto ou código a procurar, por exemplo "E66" ou "obesidade".' },
    }, ['def', 'filtro', 'termo']),
  },
  {
    name: NOMES.buscar,
    description:
      'Faz a tabulação no TabNet e guarda os dados nesta conversa. Devolve um conjunto_id e os totais. ' +
      'Para analisar tendência, a coluna precisa ser o ano (por exemplo "Ano notificação", "Ano do Óbito", "Ano processamento") ' +
      'e a linha deve ser UF, região ou Brasil, para a população vir do IBGE. Use filtros para recortar por causa (CID-10), ' +
      'sexo, faixa etária etc. A tela mostra a tabela ao aluno; não repita os números todos na resposta.',
    eager_input_streaming: true,
    input_schema: objeto({
      def: { type: 'string', description: 'O mesmo caminho usado em ver_opcoes_tabnet.' },
      linha: { type: 'string', description: 'Valor (campo "valor") de uma opção de linha.' },
      coluna: { type: 'string', description: 'Valor de uma opção de coluna. Para tendência, use a de ano.' },
      incremento: { type: 'string', description: 'Valor de uma opção de conteúdo.' },
      anos: {
        type: 'array', items: { type: 'string' },
        description: 'Valores dos arquivos (anos) a incluir. O ano mais recente costuma ter dados preliminares.',
      },
      filtros: {
        type: 'array',
        description: 'Opcional. Recortes: cada item tem o nome do filtro e os valores escolhidos (de ver_opcoes_tabnet ou buscar_opcoes_filtro_tabnet).',
        items: objeto({
          filtro: { type: 'string', description: 'Nome do filtro, por exemplo "SCategoria_CID-10".' },
          valores: { type: 'array', items: { type: 'string' }, description: 'Valores (campo "valor") das opções.' },
        }, ['filtro', 'valores']),
      },
    }, ['def', 'linha', 'coluna', 'incremento', 'anos']),
  },
  {
    name: NOMES.indicadorOms,
    description:
      'Procura indicadores no Global Health Observatory da OMS (prevalências e taxas por país, como obesidade, hipertensão, ' +
      'diabetes, tabagismo, expectativa de vida, mortalidade infantil). Aceita termos em português ou inglês. ' +
      'Use quando o dado não existe no DATASUS (por exemplo, prevalência de obesidade) ou para comparar países.',
    eager_input_streaming: true,
    input_schema: objeto({
      termo: { type: 'string', description: 'Por exemplo "obesidade", "obesity", "hipertensão".' },
    }, ['termo']),
  },
  {
    name: NOMES.dadosOms,
    description:
      'Busca a série de um indicador da OMS para países ou regiões e guarda nesta conversa (conjunto_id). ' +
      'Os valores já são o indicador pronto (prevalência, taxa), sem precisar de população. ' +
      'A tela mostra a tabela ao aluno.',
    eager_input_streaming: true,
    input_schema: objeto({
      codigo: { type: 'string', description: 'Código do indicador (de buscar_indicador_oms), por exemplo "NCD_BMI_30A".' },
      locais: {
        type: 'array', items: { type: 'string' },
        description: 'Códigos de 3 letras dos países (BRA, ARG, USA…), "GLOBAL" para o mundo ou regiões da OMS (AMR, EUR…). Padrão: BRA.',
      },
      sexo: { type: 'string', enum: ['ambos', 'homens', 'mulheres', 'todos'], description: 'Padrão: ambos. "todos" traz uma série para cada sexo.' },
    }, ['codigo']),
  },
  {
    name: NOMES.tendencia,
    description:
      'Calcula a tendência temporal de cada série por regressão de Prais-Winsten, com a variação percentual anual (VPA), ' +
      'IC95% e p (Antunes & Cardoso, 2015). Para contagens (TabNet ou planilha de casos), calcula antes as taxas com a ' +
      'população do IBGE; para valores prontos (OMS, planilha de prevalências), usa o próprio valor. Precisa de pelo menos ' +
      '4 anos por série. A tela mostra o gráfico e a tabela; na resposta, explique os achados principais.',
    eager_input_streaming: true,
    input_schema: objeto({
      conjunto_id: { type: 'string', description: 'O conjunto_id dos dados (de buscar_tabnet, buscar_dados_oms ou de uma planilha anexada).' },
      multiplicador: {
        type: 'number', enum: [100, 1000, 10000, 100000],
        description: 'Só para contagens: taxa por quantos habitantes. O usual é 100000 (por 100 mil).',
      },
      locais: {
        type: 'array', items: { type: 'string' },
        description: 'Opcional: só estas séries (nomes como aparecem no conjunto). Sem isso, analisa todas.',
      },
      ano_inicio: { type: 'integer', description: 'Opcional: primeiro ano do período analisado (por exemplo, 2015).' },
      ano_fim: { type: 'integer', description: 'Opcional: último ano do período analisado.' },
    }, ['conjunto_id']),
  },
];
