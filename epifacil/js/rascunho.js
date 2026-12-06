// Rascunho: o que está na tela agora (planilha lida, colunas, opções e se já foi analisado),
// salvo sozinho neste navegador. Se a pessoa fechar a aba ou recarregar sem querer, a tela volta
// como estava. Fica no IndexedDB, que aguenta planilhas grandes (o localStorage só guarda uns 5 MB).
// Nada sai do computador.

const BANCO = 'epifacil';
const GAVETA = 'rascunho';
const CHAVE = 'atual';
export const VALIDADE_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias

let conexao = null;
function abrirBanco() {
  conexao ??= new Promise((resolver, rejeitar) => {
    const pedido = indexedDB.open(BANCO, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore(GAVETA);
    pedido.onsuccess = () => resolver(pedido.result);
    pedido.onerror = () => rejeitar(pedido.error);
    pedido.onblocked = () => rejeitar(new Error('IndexedDB bloqueado'));
  });
  conexao.catch(() => { conexao = null; });
  return conexao;
}

async function operar(modo, acao) {
  const db = await abrirBanco();
  return new Promise((resolver, rejeitar) => {
    const tx = db.transaction(GAVETA, modo);
    const pedido = acao(tx.objectStore(GAVETA));
    tx.oncomplete = () => resolver(pedido?.result);
    tx.onerror = () => rejeitar(tx.error);
    tx.onabort = () => rejeitar(tx.error);
  });
}

export async function salvarRascunho(rascunho) {
  try {
    await operar('readwrite', (g) => g.put({ ...rascunho, salvoEm: Date.now() }, CHAVE));
    return true;
  } catch (e) {
    console.warn('Não foi possível salvar o rascunho', e);
    return false;
  }
}

// Devolve o rascunho, ou null se não houver ou se já venceu (o vencido é apagado)
export async function lerRascunho() {
  try {
    const r = await operar('readonly', (g) => g.get(CHAVE));
    if (!r) return null;
    if (!(Date.now() - r.salvoEm < VALIDADE_MS)) { await apagarRascunho(); return null; }
    return r;
  } catch {
    return null;
  }
}

export async function apagarRascunho() {
  try { await operar('readwrite', (g) => g.delete(CHAVE)); } catch { /* sem armazenamento */ }
}
