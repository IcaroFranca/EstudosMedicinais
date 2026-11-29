// Minhas análises: guardadas só neste navegador (localStorage).
// Cada análise guarda os dados da planilha e as opções escolhidas, para poder refazer tudo.

const CHAVE = 'epifacil-analises';
const LIMITE = 30;

export function listarAnalises() {
  try {
    const lista = JSON.parse(localStorage.getItem(CHAVE) || '[]');
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

function gravar(lista) {
  localStorage.setItem(CHAVE, JSON.stringify(lista));
}

// Cria ou atualiza. Retorna o id salvo, ou null se o navegador não deixou salvar.
export function salvarAnalise(analise) {
  try {
    const lista = listarAnalises();
    const agora = new Date().toISOString();
    const indice = analise.id ? lista.findIndex((a) => a.id === analise.id) : -1;
    if (indice >= 0) {
      lista[indice] = { ...lista[indice], ...analise, nome: lista[indice].nome, atualizadaEm: agora };
    } else {
      analise.id = `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      lista.unshift({ ...analise, criadaEm: agora, atualizadaEm: agora });
    }
    lista.sort((a, b) => b.atualizadaEm.localeCompare(a.atualizadaEm));
    gravar(lista.slice(0, LIMITE));
    return analise.id;
  } catch (e) {
    console.warn('Não foi possível salvar a análise', e);
    return null;
  }
}

export function renomearAnalise(id, nome) {
  try {
    const lista = listarAnalises();
    const a = lista.find((x) => x.id === id);
    if (a) { a.nome = nome; gravar(lista); }
  } catch { /* sem armazenamento */ }
}

export function excluirAnalise(id) {
  try {
    gravar(listarAnalises().filter((a) => a.id !== id));
  } catch { /* sem armazenamento */ }
}
