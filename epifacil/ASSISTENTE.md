# Assistente (aba de chat do EpiFácil)

Aba **Assistente** da sidebar do EpiFácil: o aluno monta o estudo conversando, sem precisar enviar planilha (mas pode anexar uma). O assistente:

1. busca os dados no TabNet (DATASUS), com filtros por CID-10, sexo, faixa etária etc., ou na OMS (Global Health Observatory), para prevalências como obesidade, hipertensão e diabetes;
2. ou lê a planilha anexada (CSV ou Excel) com as mesmas funções da aba "Análise ecológica";
3. calcula as taxas com a população do IBGE (ou usa o valor pronto, para prevalências) e a tendência por Prais-Winsten no R (webR), com VPA, IC95% e p, no período pedido;
4. explica os resultados e tira dúvidas de epidemiologia e estatística.

Da planilha, o Claude recebe só um resumo (totais, séries de indicadores ou, em formatos não reconhecidos, os nomes das colunas). As linhas nunca são enviadas.

A tela mostra as tabelas e o gráfico de tendência gerados pelas ferramentas. O modelo só apresenta números que vieram delas.

## Como funciona

- **React + TypeScript**, montado dentro da página do EpiFácil (`src/assistente/montar.tsx`, na seção `#assistente-raiz`). O estilo fica todo dentro de `#assistente-raiz` e usa as cores do tema do EpiFácil. O R é o mesmo que o EpiFácil já carrega.
- **`api/chat.ts`**: função que guarda a chave da API e conversa com o Claude (padrão `claude-sonnet-5-5`; troque com a variável `ASSISTENTE_MODELO`), devolvendo a resposta aos poucos (NDJSON). Se a resposta for recusada pelos filtros de segurança, a API tenta outro modelo automaticamente (`fallbacks: "default"`). Só responde a quem está logado e tem um limite simples de mensagens por pessoa.
- **As ferramentas rodam no navegador** (`src/assistente/ferramentas/`): quando o Claude pede uma busca ou análise, a página executa e devolve o resultado. Reaproveitam os módulos do EpiFácil: `js/tabnet.js`, `js/oms.js`, `js/dados.js`, `js/referencias.js` e `r/analises.R`.
- **Login (`src/auth/`, `api/_auth.ts`)**: Supabase Auth, no mesmo padrão do Portal de Chamados. O navegador entra pelo Supabase e manda o token em cada chamada ao `/api/chat` (`Authorization: Bearer …`), que confere o token com `supabase.auth.getUser`. Sem senha: **Entrar com Google** ou **código de 6 dígitos por e-mail**.

## Rodar no computador

```powershell
cd epifacil
npm install
copy .env.example .env.local   # e preencha as variáveis (veja abaixo)
npm run dev                    # http://localhost:5173
```

As funções da pasta `api/` rodam dentro do servidor de desenvolvimento, como na Vercel.
Sem as variáveis do Supabase, o login fica desligado (aparece "login desligado" no topo). Isso só vale no próprio computador: no site publicado, o chat recusa os pedidos.

## Configurar o login (Supabase)

1. **Projeto:** crie um projeto em [supabase.com](https://supabase.com) (o plano grátis basta). Em *Project Settings → API*, copie a **URL** e a **publishable key** para `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`.
2. **Endereços permitidos:** em *Authentication → URL Configuration*, coloque o endereço do site em **Site URL** e adicione `http://localhost:5173` em **Redirect URLs**.
3. **Código por e-mail:** em *Authentication → Emails → Magic Link*, troque o texto do e-mail para mostrar o código. Por exemplo: `Seu código de acesso ao assistente: {{ .Token }}`. Sem isso, o Supabase manda um link em vez do código.
   - O envio de e-mails embutido no Supabase tem limite baixo (poucos por hora), suficiente para testar. Para o site público, configure um SMTP próprio (Resend, Brevo…) em *Authentication → Emails → SMTP Settings*.
4. **Google:** no [Google Cloud Console](https://console.cloud.google.com), em *APIs e serviços → Credenciais*, crie um **ID do cliente OAuth** do tipo *Aplicativo da Web*, com o URI de redirecionamento `https://<seu-projeto>.supabase.co/auth/v1/callback`. Depois cole o ID e a chave secreta do cliente em *Authentication → Sign In / Providers → Google*, no Supabase.
5. **Minhas análises na nuvem:** no *SQL Editor*, rode o arquivo [`supabase/analises.sql`](supabase/analises.sql). Ele cria a tabela `analises` com as regras de acesso (cada conta só vê as próprias análises). O mesmo login vale para o Assistente e para Minhas análises.

## Administradores

Coloque os e-mails dos administradores em `ASSISTENTE_ADMINS`, separados por vírgula (no `.env.local` e na Vercel). Quem entrar com um desses e-mails, já confirmado pelo Google ou pelo código, não paga e não tem limite de uso, e vê o selo **admin** no topo. Quem decide é sempre o servidor (`api/_auth.ts`); a tela só mostra o selo. No computador, com o login desligado, você também é tratado como administrador.

## Publicar na Vercel

- Projeto com **Root Directory = `epifacil`** e o preset **Vite** (comando de build `npm run build`, pasta de saída `dist`). As funções da pasta `api/` são publicadas junto.
- Cadastre `ANTHROPIC_API_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` e `ASSISTENTE_ADMINS` em *Settings → Environment Variables*.
- Adicione o endereço do site em **Redirect URLs** no Supabase.

## Privacidade e custo

- As mensagens e os resultados resumidos das análises vão para a Anthropic para gerar as respostas. A tela avisa o aluno disso.
- Cada conversa gasta créditos da API de quem publicou. O limite por pessoa em `api/chat.ts` (`PEDIDOS_POR_JANELA`) só segura rajadas de mensagens. A cota mensal por aluno, guardada no banco, entra junto com o pagamento. Até lá, defina um limite de gasto no Console da Anthropic.
