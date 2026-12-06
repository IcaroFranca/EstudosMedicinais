# EpiFácil

Ferramentas de estudo para estudantes de medicina: estudos ecológicos com dados do DATASUS e da OMS, assistente com IA e calculadoras de biofísica e saúde coletiva.

## Análise ecológica

Você envia a planilha (exportação do TabNet ou Excel) e a ferramenta:

1. **Calcula as taxas** (por 100 mil, 10 mil, 1.000 ou 100). A população vem automaticamente do IBGE, ou de uma coluna da planilha (por exemplo, nascidos vivos).
2. **Analisa a tendência temporal** com regressão de Prais-Winsten e calcula a variação percentual anual (VPA) com IC95% (Antunes & Cardoso, 2015).
3. **Calcula a correlação com o IDHM**, escolhendo entre Pearson e Spearman pelo teste de Shapiro-Wilk. A força da correlação é classificada segundo Mukaka (2012).
4. **Desenha o mapa** das taxas por UF ou região.
5. **Explica cada resultado em português simples** e **escreve os parágrafos de métodos e resultados** para o artigo, com as referências. Em teste, escondido no site: um botão **Reescrever com IA** pede outra redação (mais concisa, mais formal ou do jeito que o aluno descrever) e só aceita a versão nova se os números forem exatamente os mesmos.
6. **Gera o script R** com os dados e as funções, para conferir ou reproduzir tudo no RStudio.
7. **Gera um relatório completo em PDF**, com cabeçalho do estudo, gráficos, tabelas, mapa e textos.

Outros recursos:

- **Sidebar de navegação**, com o índice da análise, a seção visível em destaque e as etapas concluídas marcadas. No celular, vira um menu lateral.
- **Acesso só com login**: o site inteiro fica atrás da tela de entrar (Google ou código por e-mail, pelo Supabase). As buscas no TabNet e na OMS também só respondem a quem está na conta. Sem Supabase configurado, o site abre direto, mas só no computador de quem desenvolve.
- **Minhas análises**: cada análise fica salva neste navegador e pode ser reaberta, renomeada ou excluída. Quem entra na conta (Google ou código por e-mail) tem as análises guardadas também na nuvem (Supabase) e pode abri-las em outros aparelhos. Comparações de grupos têm uma linha por pessoa e ficam só no navegador. Veja [Minhas análises na nuvem](#minhas-análises-na-nuvem).
- **Rascunho automático**: o que está na tela (planilha, colunas, filtros, opções e resultados) fica salvo neste navegador por 7 dias. Se a pessoa fechar a aba ou recarregar sem querer, a tela volta como estava. O botão Nova análise apaga o rascunho.
- **Nova análise**: um botão limpa o arquivo, os filtros, as opções e os resultados para começar do zero, sem apagar Minhas análises.
- **Gráfico de tendência por local**, com os pontos de cada ano e a reta da regressão.
- Gráficos e mapa para baixar em PNG de alta resolução, nas cores do tema da tela (claro ou escuro). O relatório em PDF sai sempre claro.
- Tema claro ou escuro: abre no tema do sistema e um botão (sol/lua) alterna entre os dois.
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

  - aceita dados de um único momento, sem ano (por exemplo, prevalência por estado em 2023): nesse caso mostra barras ordenadas, mapa e correlação, com texto de estudo transversal.
- **Uma linha por caso (CSV ou Excel)**: dados por paciente ou notificação, como as fichas do SINAN. A ferramenta conta os casos por ano e permite:
  - escolher o local e separar por grupos (sexo, faixa etária…);
  - filtrar (por exemplo, só casos confirmados);
  - montar faixas etárias a partir da idade, incluindo o código de idade do SINAN (4025 = 25 anos).
- **Comparar grupos (CSV ou Excel)**: uma linha por pessoa, sem série no tempo. O teste é escolhido sozinho:
  - desfecho de categoria: qui-quadrado de Pearson, ou exato de Fisher se alguma frequência esperada for menor que 5;
  - desfecho numérico: t de Welch ou ANOVA quando os dados são normais em todos os grupos (Shapiro-Wilk); senão, Mann-Whitney ou Kruskal-Wallis.

Outros detalhes de leitura:

- Excel com várias abas: dá para escolher a aba (a com mais dados vem sugerida).
- Linha do cabeçalho sugerida e editável; cabeçalho em duas linhas (títulos mesclados) é reconhecido.
- Anos nas colunas funcionam tanto para contagens quanto para valores prontos.
- Colunas de data viram ano: 15/03/2021, 2021-03-15, 03/2021, mar/2021, 20210315 (SINAN), semana epidemiológica e datas do Excel.

A ferramenta sugere o tipo de planilha sozinha, mas dá para trocar na tela de colunas.

## Buscar no DATASUS (TabNet)

O botão **Buscar no DATASUS (TabNet)** faz a tabulação direto no TabNet, sem exportar planilha:

1. Escolha a tabela na lista (dengue, chikungunya, zika, leishmanioses, hepatites, meningite, sífilis, violência, intoxicação, óbitos gerais, infantis, maternos e fetais, internações do SIH e nascidos vivos) ou cole o endereço de qualquer página do TabNet.
2. Confira linhas, colunas e conteúdo. Por padrão vêm "UF de residência", o ano e o conteúdo principal (casos prováveis, óbitos…).
3. Marque os períodos. Os 10 anos anteriores vêm marcados; o ano corrente fica de fora porque os dados ainda estão incompletos.
4. Clique em **Buscar dados**. A tabela entra como uma exportação do TabNet, com a fonte e o agravo já preenchidos na etapa 2.

O TabNet reparte as conexões entre servidores e um deles às vezes não aceita a conexão. O intermediário tenta conectar por até 5 segundos e, se não conseguir, tenta de novo; depois espera até 2 minutos pela tabulação (10 anos de dengue por UF levam cerca de 25 segundos).

O intermediário fica em `api/tabnet.ts` (no computador, roda dentro do servidor do Vite; na Vercel, com tempo máximo de 60 segundos por consulta).

## Buscar dados da OMS

O botão **Buscar dados da OMS** traz indicadores do Global Health Observatory (hipertensão, diabetes, obesidade, mortalidade e mais de 3 mil outros) sem precisar baixar planilha:

1. Busque o indicador. Os nomes estão em inglês, mas a busca entende termos em português ("hipertensão", "obesidade", "mortalidade infantil").
2. Escolha países e regiões. Os nomes aparecem em português; dá para incluir "Mundo" e as regiões da OMS.
3. Clique em **Buscar dados**. Os dados entram no modo de valores prontos, com intervalo de incerteza e grupos (sexo, faixa etária) quando existirem.

A API da OMS não permite chamadas direto do navegador. Por isso as buscas passam por um intermediário que só acessa a API da OMS:

a função `api/oms.ts`, que roda dentro do servidor do Vite no computador e como função na Vercel.

## Assistente (chat)

A aba **Assistente**, na sidebar, faz a análise conversando: o aluno pede ("tendência da sífilis por região nos últimos 10 anos", "obesidade no Brasil") e o assistente busca os dados no TabNet (com filtros por CID-10, sexo, faixa etária…) ou na OMS, calcula as taxas com a população do IBGE, roda o Prais-Winsten no R e explica os resultados. Também aceita planilhas anexadas (só o resumo vai para o Claude, nunca as linhas). Detalhes, login e configuração em [ASSISTENTE.md](ASSISTENTE.md).

Locais reconhecidos automaticamente: as 27 UFs (nome, sigla ou código do IBGE), as 5 regiões e "Brasil". Para municípios, inclua uma coluna de população.

## Fontes de dados

| Dado | Fonte |
| --- | --- |
| População 2001–2026 | IBGE/SIDRA, tabela 6579 (estimativas) |
| População 2010 e 2022 | IBGE/SIDRA, tabelas 1378 e 4709 (Censos) |
| Anos sem estimativa (2007, 2023) | Interpolação linear entre os anos vizinhos |
| IDHM das UFs | Atlas do Desenvolvimento Humano no Brasil 2013 (PNUD/Ipea/FJP), Censo 2010 |
| Mapas | IBGE, API de malhas geográficas |

## Imagem de prévia do link

É a imagem que aparece junto com o link no WhatsApp, Discord, Instagram, LinkedIn e X: `public/og-image.jpg`, em 1200 × 630, no visual do site. Ela é montada em `og/og.html`. Se mudar algo nela, gere de novo com o Chrome (ou o Edge) instalado:

```bash
python og/gerar.py
```

As etiquetas `og:` e `twitter:` do `index.html` usam o endereço completo da imagem (`https://epifacil-med.vercel.app/og-image.jpg`), porque o WhatsApp não mostra imagem com endereço relativo. Mantenha a imagem leve (abaixo de ~300 KB): acima disso o WhatsApp deixa de mostrar a prévia.

## Como rodar no computador

O EpiFácil é um projeto Vite (o assistente é feito em React; o resto continua em JavaScript puro):

```powershell
npm install
npm run dev
```

Depois, abra <http://localhost:5173>. As funções da pasta `api/` (TabNet, OMS, chat) rodam dentro do servidor de desenvolvimento, como na Vercel. Para o assistente responder, crie o `.env.local` a partir do `.env.example` (veja [ASSISTENTE.md](ASSISTENTE.md)).

O build (`npm run build`) gera nomes de arquivo com hash, então o navegador sempre baixa a versão nova depois de uma atualização.

## Estrutura

```
epifacil/
├── index.html          página (sidebar com as abas Análise ecológica e Assistente)
├── css/estilo.css
├── js/
│   ├── app.js          fluxo da página, webR, gráficos, mapa e relatório
│   ├── vistas.js       troca entre as abas da sidebar
│   ├── navegacao.js    sidebar: seção ativa, andamento e menu no celular
│   ├── historico.js    Minhas análises (localStorage, a primeira cópia)
│   ├── nuvem.js        sincroniza Minhas análises com o Supabase (com login)
│   ├── sessao.js       manda o login nas buscas do TabNet e da OMS
│   ├── reescrever.js   "Reescrever com IA" em Métodos e Resultados (confere os números)
│   ├── rascunho.js     rascunho automático da tela (IndexedDB)
│   ├── dados.js        leitura de planilhas e APIs do IBGE
│   ├── textos.js       interpretações e textos do artigo
│   ├── referencias.js  UFs, regiões, IDHM e preposições
│   ├── oms.js          busca no Global Health Observatory (OMS)
│   ├── tabnet.js       busca no TabNet do DATASUS
│   ├── combo.js        caixa de busca com sugestões
│   └── dialogo.js      popups (confirmar, renomear, avisos)
├── src/assistente/     aba Assistente (React): chat, ferramentas, login
├── src/conta/portao.tsx tela de login na frente do site inteiro
├── src/conta/login.tsx janela de login aberta por Minhas análises
├── supabase/analises.sql  tabela e regras de acesso de Minhas análises
├── api/
│   ├── oms.ts          intermediário da OMS (com login)
│   ├── tabnet.ts       intermediário do TabNet (com login)
│   ├── chat.ts         conversa com o Claude (chave da API só aqui)
│   ├── eu.ts           quem está logado e se é administrador
│   ├── reescrever.ts   "Reescrever com IA": nova redação pelo Claude, com login e limite de uso
│   ├── _limite.ts      limite de uso por pessoa (chat e reescrita contam juntos)
│   └── _auth.ts        confere o login (Supabase)
├── r/analises.R        funções estatísticas (só R base)
└── public/exemplos/    planilha de exemplo com dados fictícios
```

## Minhas análises na nuvem

Sem login, tudo fica no navegador, como antes. Com login, `js/nuvem.js` sincroniza a lista com a tabela `analises` do Supabase:

- O navegador continua sendo a primeira cópia: salva na hora e manda para a nuvem logo depois. Sem internet, guarda e envia quando a conexão voltar.
- No primeiro login, as análises feitas sem conta neste navegador passam para a conta.
- Ao voltar para a aba, busca o que mudou em outros aparelhos. Se a mesma análise mudou nos dois lugares, vale a mudança mais recente.
- Excluir apaga também na nuvem e nos outros aparelhos.
- Ao sair da conta, as análises dela saem deste navegador (útil em computador compartilhado). As que ainda não tinham sido enviadas ficam guardadas até a mesma conta entrar de novo.
- Só vão para a nuvem dados agregados (ano, local, casos ou valores) e as opções. **Comparações de grupos** (uma linha por pessoa) ficam só no navegador, por causa da LGPD.
- Cada conta só vê as próprias análises: quem garante é o RLS do Supabase, não a tela.

**Configurar:** com o login já configurado (veja [ASSISTENTE.md](ASSISTENTE.md)), abra o *SQL Editor* do Supabase, cole o conteúdo de [`supabase/analises.sql`](supabase/analises.sql) e clique em *Run*. Não precisa de nenhuma variável nova. Enquanto a tabela não existir, a lista avisa que a nuvem não está configurada e tudo continua salvo no navegador.

## Validação

A regressão de Prais-Winsten foi conferida contra `nlme::gls` com correlação AR(1). Os resultados do navegador foram comparados com o R 4.4.3 instalado localmente e deram os mesmos valores.

## Limitações desta versão

- O IDHM embutido é o de 2010, só para UFs. Para regiões ou municípios, inclua uma coluna de IDHM na planilha.
- Ainda não busca os casos direto do DATASUS: a planilha precisa ser exportada do TabNet.
- Não faz padronização por idade.
