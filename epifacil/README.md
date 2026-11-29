# EpiFácil

Estatística para estudos ecológicos, sem precisar programar.

Você envia a planilha (exportação do TabNet ou Excel) e a ferramenta:

1. **Calcula as taxas** (por 100 mil, 10 mil, 1.000 ou 100). A população vem automaticamente do IBGE, ou de uma coluna da planilha (por exemplo, nascidos vivos).
2. **Analisa a tendência temporal** com regressão de Prais-Winsten e calcula a variação percentual anual (VPA) com IC95% (Antunes & Cardoso, 2015).
3. **Calcula a correlação com o IDHM**, escolhendo entre Pearson e Spearman pelo teste de Shapiro-Wilk. A força da correlação é classificada segundo Mukaka (2012).
4. **Desenha o mapa** das taxas por UF ou região.
5. **Explica cada resultado em português simples** e **escreve os parágrafos de métodos e resultados** para o artigo, com as referências.
6. **Gera o script R** com os dados e as funções, para conferir ou reproduzir tudo no RStudio.
7. **Gera um relatório completo em PDF**, com cabeçalho do estudo, gráficos, tabelas, mapa e textos.

Outros recursos:

- **Sidebar de navegação**, com o índice da análise, a seção visível em destaque e as etapas concluídas marcadas. No celular, vira um menu lateral.
- **Minhas análises**: cada análise fica salva neste navegador e pode ser reaberta, renomeada ou excluída.
- **Gráfico de tendência por local**, com os pontos de cada ano e a reta da regressão.
- Gráficos e mapa para baixar em PNG de alta resolução, nas cores do tema da tela (claro ou escuro). O relatório em PDF sai sempre claro.
- Tema claro, escuro ou seguindo o sistema.
- Sidebar retrátil, colada na borda esquerda, com a escolha lembrada.

O visual segue a estrutura do Portal de Chamados da Flexibase (sidebar, barra superior, fontes Geist e Geist Mono, rótulos em mono), com cor principal azul-marinho (#16305B) e tema escuro em tons de azul.

Os cálculos rodam em **R dentro do navegador** ([webR](https://docs.r-wasm.org/webr/)). Os dados não saem do computador: a ferramenta só consulta o IBGE informando anos e locais.

## Formatos de planilha aceitos

- **TabNet (CSV)**: linhas com UF ou região e anos nas colunas, como o DATASUS exporta. Linhas de "Total", "Ignorado" e o rodapé são descartados automaticamente.
- **Tabela de contagens (CSV ou Excel)**: uma linha por ano e local, com colunas de ano, local e número de casos. Colunas de população/denominador e IDHM são opcionais.
- **Valores já calculados (CSV ou Excel)**: qualquer planilha com uma coluna de ano e indicadores prontos (prevalência, proporção, taxa, média), como as bases da NCD-RisC, GBD, OMS, Vigitel ou PNS. A ferramenta:
  - reconhece o papel de cada coluna (ano, números, categorias e colunas que não variam);
  - liga sozinha as colunas de limite inferior e superior do intervalo de confiança pelo nome;
  - permite comparar grupos de qualquer coluna de texto (sexo, faixa etária, país…) ou filtrar um valor;
  - converte proporções de 0 a 1 em %;
  - usa as colunas que não variam como recorte no texto (por exemplo, "padronizado por idade, 30–79 anos");
  - traduz rótulos comuns (Men → Homens, Women → Mulheres, World → Mundo).

A ferramenta sugere o tipo de planilha sozinha, mas dá para trocar na tela de colunas.

Locais reconhecidos automaticamente: as 27 UFs (nome, sigla ou código do IBGE), as 5 regiões e "Brasil". Para municípios, inclua uma coluna de população.

## Fontes de dados

| Dado | Fonte |
| --- | --- |
| População 2001–2026 | IBGE/SIDRA, tabela 6579 (estimativas) |
| População 2010 e 2022 | IBGE/SIDRA, tabelas 1378 e 4709 (Censos) |
| Anos sem estimativa (2007, 2023) | Interpolação linear entre os anos vizinhos |
| IDHM das UFs | Atlas do Desenvolvimento Humano no Brasil 2013 (PNUD/Ipea/FJP), Censo 2010 |
| Mapas | IBGE, API de malhas geográficas |

## Como rodar no computador

A página precisa ser aberta por um servidor local (não funciona com duplo clique no arquivo):

```powershell
python -m http.server 8765 --directory epifacil
```

Depois, abra <http://localhost:8765>.

## Estrutura

```
epifacil/
├── index.html          página
├── css/estilo.css
├── js/
│   ├── app.js          fluxo da página, webR, gráficos, mapa e relatório
│   ├── navegacao.js    sidebar: seção ativa, andamento e menu no celular
│   ├── historico.js    Minhas análises (localStorage)
│   ├── dados.js        leitura de planilhas e APIs do IBGE
│   ├── textos.js       interpretações e textos do artigo
│   └── referencias.js  UFs, regiões e IDHM
├── r/analises.R        funções estatísticas (só R base)
└── exemplos/           planilha de exemplo com dados fictícios
```

## Validação

A regressão de Prais-Winsten foi conferida contra `nlme::gls` com correlação AR(1). Os resultados do navegador foram comparados com o R 4.4.3 instalado localmente e deram os mesmos valores.

## Limitações desta versão

- O IDHM embutido é o de 2010, só para UFs. Para regiões ou municípios, inclua uma coluna de IDHM na planilha.
- Ainda não busca os casos direto do DATASUS: a planilha precisa ser exportada do TabNet.
- Não faz padronização por idade.
