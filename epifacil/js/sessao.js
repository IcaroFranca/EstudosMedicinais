// Cabeçalho de login para as rotas do servidor (/api/tabnet, /api/oms): elas só respondem a
// quem está na conta. O Supabase é carregado só na hora (e só no navegador), porque este
// arquivo também é importado pelo servidor (api/chat.ts importa js/tabnet.js).
export async function cabecalhoDeLogin() {
  try {
    const { tokenDaSessao } = await import('../src/assistente/auth/supabase.ts');
    const token = await tokenDaSessao();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}
