// Minhas análises. A cópia principal fica neste navegador (localStorage), para a lista abrir na
// hora e funcionar sem internet. Com login, nuvem.js manda as mudanças para a conta no Supabase
// e traz as feitas em outros aparelhos.
//
// Cada análise guarda:
//   dono      id da conta dona (null = feita sem login, ainda de ninguém)
//   pendente  mudou aqui e ainda não foi para a nuvem
// Exclusões de análises que já estavam na nuvem ficam numa lista à parte até a nuvem saber.

const CHAVE = 'epifacil-analises';
const CHAVE_EXCLUIDAS = 'epifacil-analises-excluidas';
const LIMITE = 30;

// Conta logada agora (nuvem.js atualiza). Sem login, só aparecem as análises sem dono.
let donoAtual = null;
export function definirDono(id) { donoAtual = id || null; }
export const visivel = (a) => a.dono == null || a.dono === donoAtual;

// Comparação de grupos guarda uma linha por pessoa: não vai para a nuvem (LGPD)
export const vaiParaNuvem = (a) => a.modo !== 'comparacao';

function ler(chave) {
  try {
    const lista = JSON.parse(localStorage.getItem(chave) || '[]');
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

export const listarTodas = () => ler(CHAVE);
export const listarExcluidas = () => ler(CHAVE_EXCLUIDAS);

function avisarMudanca(origem) {
  window.dispatchEvent(new CustomEvent('epifacil:analises', { detail: { origem } }));
}

// Grava a lista inteira. As mais antigas saem quando passa do limite, mas nunca uma que ainda
// não foi para a nuvem (ela só sai depois de enviada).
export function gravarTodas(lista, origem = 'local') {
  lista.sort((a, b) => b.atualizadaEm.localeCompare(a.atualizadaEm));
  const ficam = lista.filter((a, i) => i < LIMITE || (a.pendente && a.dono && vaiParaNuvem(a)));
  localStorage.setItem(CHAVE, JSON.stringify(ficam));
  avisarMudanca(origem);
}

export function gravarExcluidas(lista) {
  localStorage.setItem(CHAVE_EXCLUIDAS, JSON.stringify(lista));
}

export function listarAnalises() {
  return listarTodas().filter(visivel);
}

// Cria ou atualiza. Retorna o id salvo, ou null se o navegador não deixou salvar.
export function salvarAnalise(analise) {
  try {
    const lista = listarTodas();
    const agora = new Date().toISOString();
    const indice = analise.id ? lista.findIndex((a) => a.id === analise.id && visivel(a)) : -1;
    if (indice >= 0) {
      const antiga = lista[indice];
      lista[indice] = { ...antiga, ...analise, nome: antiga.nome, dono: antiga.dono ?? donoAtual, atualizadaEm: agora, pendente: true };
    } else {
      analise.id = `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      lista.unshift({ ...analise, dono: donoAtual, criadaEm: agora, atualizadaEm: agora, pendente: true });
    }
    gravarTodas(lista);
    return analise.id;
  } catch (e) {
    console.warn('Não foi possível salvar a análise', e);
    return null;
  }
}

export function renomearAnalise(id, nome) {
  try {
    const lista = listarTodas();
    const a = lista.find((x) => x.id === id && visivel(x));
    if (a) {
      a.nome = nome;
      a.atualizadaEm = new Date().toISOString();
      a.pendente = true;
      gravarTodas(lista);
    }
  } catch { /* sem armazenamento */ }
}

export function excluirAnalise(id) {
  try {
    const lista = listarTodas();
    const a = lista.find((x) => x.id === id && visivel(x));
    if (!a) return;
    // Se já estava (ou pode estar) na nuvem de uma conta, a nuvem precisa saber da exclusão
    if (a.dono && vaiParaNuvem(a)) {
      gravarExcluidas([...listarExcluidas().filter((e) => !(e.id === id && e.dono === a.dono)),
        { id, dono: a.dono, excluidaEm: new Date().toISOString() }]);
    }
    gravarTodas(lista.filter((x) => x !== a));
  } catch { /* sem armazenamento */ }
}
