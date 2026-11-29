# Assistente (protótipo)

Chat para montar estudos ecológicos conversando, sem precisar enviar planilha. O aluno diz o que quer estudar e o assistente:

1. consulta o formulário da tabela no TabNet (DATASUS);
2. faz a tabulação (casos por UF/região e ano);
3. calcula as taxas com a população do IBGE e a tendência por Prais-Winsten no R (webR), com VPA, IC95% e p;
4. explica os resultados e tira dúvidas de epidemiologia e estatística.

A tela mostra as tabelas e o gráfico de tendência gerados pelas ferramentas. O modelo só apresenta números que vieram delas.

## Como funciona

- **React + Vite + TypeScript.**
- **`api/chat.ts`**: função que guarda a chave da API e conversa com o Claude (padrão `claude-sonnet-5-5`; troque com a variável `ASSISTENTE_MODELO`), devolvendo a resposta aos poucos (NDJSON). Se a resposta for recusada pelos filtros de segurança, a API tenta outro modelo automaticamente (`fallbacks: "default"`). Só responde a quem está logado e tem um limite simples de mensagens por pessoa.
- **As ferramentas rodam no navegador** (`src/ferramentas/`): quando o Claude pede uma busca ou análise, a página executa e devolve o resultado. Reaproveitam os módulos do EpiFácil: `epifacil/js/tabnet.js`, `dados.js`, `referencias.js` e `epifacil/r/analises.R`.
- **`api/tabnet.js`**: o mesmo intermediário do TabNet usado pelo EpiFácil.
- **Login (`src/auth/`, `api/_auth.ts`)**: Supabase Auth, no mesmo padrão do Portal de Chamados. O navegador entra pelo Supabase e manda o token em cada chamada ao `/api/chat` (`Authorization: Bearer …`), que confere o token com `supabase.auth.getUser`. Sem senha: **Entrar com Google** ou **código de 6 dígitos por e-mail**.

## Rodar no computador

```powershell
cd assistente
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

## Publicar na Vercel

- Novo projeto com **Root Directory = `assistente`** (o padrão de incluir arquivos fora dessa pasta precisa ficar ligado, porque o app usa os módulos do `epifacil/`).
- Cadastre `ANTHROPIC_API_KEY`, `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` em *Settings → Environment Variables*.
- Adicione o endereço do site em **Redirect URLs** no Supabase.

## Privacidade e custo

- As mensagens e os resultados resumidos das análises vão para a Anthropic para gerar as respostas. A tela avisa o aluno disso.
- Cada conversa gasta créditos da API de quem publicou. O limite por pessoa em `api/chat.ts` (`PEDIDOS_POR_JANELA`) só segura rajadas de mensagens. A cota mensal por aluno, guardada no banco, entra junto com o pagamento. Até lá, defina um limite de gasto no Console da Anthropic.
