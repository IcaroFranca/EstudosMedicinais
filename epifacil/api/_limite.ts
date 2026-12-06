// Limite simples por pessoa, contra rajadas de pedidos. Vale para tudo que chama o Claude
// (o chat e o "Reescrever com IA"), que contam juntos.
// Fica na memória do servidor: na Vercel, cada função roda separada, então ali a contagem é por
// função e por instância. A cota mensal de verdade, guardada no banco, entra junto com o pagamento.
const JANELA_MS = 10 * 60 * 1000;
const PEDIDOS_POR_JANELA = 40;
const pedidosPorUsuario = new Map<string, number[]>();

export function passouDoLimite(chave: string) {
  const agora = Date.now();
  const recentes = (pedidosPorUsuario.get(chave) || []).filter((t) => agora - t < JANELA_MS);
  recentes.push(agora);
  pedidosPorUsuario.set(chave, recentes);
  return recentes.length > PEDIDOS_POR_JANELA;
}
