// Minhas análises na nuvem: com login, sincroniza o localStorage (historico.js) com a tabela
// "analises" do Supabase (supabase/analises.sql). O navegador continua sendo a primeira cópia:
// salva aqui na hora e manda para a nuvem logo depois. Sem internet, guarda e envia quando voltar.
// Quem decide o que cada um vê é o RLS do Supabase: cada conta só enxerga as próprias análises.
import { supabase } from '../src/assistente/auth/supabase.ts';
import {
  definirDono, listarTodas, gravarTodas, listarExcluidas, gravarExcluidas, vaiParaNuvem,
} from './historico.js';

export const nuvemLigada = !!supabase;

let usuario = null;               // { id, email, nome, foto }
let situacao = nuvemLigada ? 'conferindo' : 'desligada';
// situações: desligada | conferindo | fora | sincronizando | ok | offline | sem-tabela | erro

export const situacaoNuvem = () => ({
  situacao, email: usuario?.email || '', nome: usuario?.nome || '', foto: usuario?.foto || '',
});

// Nome e foto vêm do perfil do login (o Google manda os dois; e-mail e senha, só o e-mail)
function deSessao(user) {
  const m = user.user_metadata || {};
  const email = user.email || '';
  return {
    id: user.id, email,
    nome: (m.full_name || m.name || '').trim() || email.split('@')[0],
    // A foto escolhida no EpiFácil vale mais que a do Google; vazia quer dizer "sem foto" (iniciais)
    foto: typeof m.foto_url === 'string' ? m.foto_url : (m.avatar_url || m.picture || ''),
  };
}

function mudar(nova) {
  situacao = nova;
  window.dispatchEvent(new CustomEvent('epifacil:nuvem', { detail: situacaoNuvem() }));
}

const tempo = (iso) => Date.parse(iso) || 0;
const iso = (t) => new Date(t).toISOString();

function paraLinha(a, uid) {
  return {
    user_id: uid,
    id: a.id,
    nome: a.nome,
    modo: a.modo,
    dados: { arquivo: a.arquivo, locais: a.locais, registros: a.registros, meta: a.meta, opcoes: a.opcoes },
    criada_em: a.criadaEm,
    atualizada_em: a.atualizadaEm,
    excluida_em: null,
  };
}

function deLinha(l, uid) {
  return {
    id: l.id, nome: l.nome, modo: l.modo, ...l.dados,
    criadaEm: iso(l.criada_em), atualizadaEm: iso(l.atualizada_em), dono: uid, pendente: false,
  };
}

function classificarErro(erro) {
  const msg = `${erro?.code || ''} ${erro?.message || ''}`;
  if (/42P01|PGRST205|does not exist|Could not find the table/i.test(msg)) return 'sem-tabela';
  if (/42501|permission denied/i.test(msg)) return 'sem-permissao';
  if (erro instanceof TypeError || /fetch|network|Failed to fetch/i.test(msg) || !navigator.onLine) return 'offline';
  return 'erro';
}

// ---------------------------------------------------------------------------
// Sincronização (uma por vez; se pedirem outra no meio, roda de novo no fim)
// ---------------------------------------------------------------------------
let rodando = null;
let deNovo = false;
let ultimaSincronizacao = 0;

export function sincronizar() {
  if (!supabase || !usuario) return Promise.resolve();
  if (rodando) { deNovo = true; return rodando; }
  rodando = (async () => {
    do {
      deNovo = false;
      await sincronizarUmaVez(usuario.id);
    } while (deNovo && usuario);
  })().finally(() => { rodando = null; });
  return rodando;
}

async function sincronizarUmaVez(uid) {
  mudar('sincronizando');
  try {
    // 1. Análises feitas sem login neste navegador passam a ser da conta
    {
      const lista = listarTodas();
      let mudou = false;
      for (const a of lista) {
        if (a.dono == null && vaiParaNuvem(a)) { a.dono = uid; a.pendente = true; mudou = true; }
      }
      if (mudou) gravarTodas(lista, 'nuvem');
    }

    // 2. O que existe na nuvem (sem os dados pesados)
    const { data: remotas, error: erroLista } = await supabase
      .from('analises').select('id, atualizada_em, excluida_em').order('atualizada_em', { ascending: false }).limit(500);
    if (erroLista) throw erroLista;

    const minhas = new Map(listarTodas().filter((a) => a.dono === uid).map((a) => [a.id, a]));
    const excluidas = new Map(listarExcluidas().filter((e) => e.dono === uid).map((e) => [e.id, e]));
    const baixar = [];        // ids para trazer da nuvem
    const enviar = [];        // análises locais para mandar
    const remover = [];       // [id, atualizadaEm vista] para tirar daqui
    const apagarLa = [];      // exclusões para avisar a nuvem
    const vistasLa = new Set();

    for (const r of remotas) {
      vistasLa.add(r.id);
      const local = minhas.get(r.id);
      if (r.excluida_em) {
        if (local) remover.push([r.id, local.atualizadaEm]);
        excluidas.delete(r.id); // a nuvem já sabe
        continue;
      }
      if (excluidas.has(r.id)) { apagarLa.push(excluidas.get(r.id)); continue; }
      if (!local) { baixar.push(r.id); continue; }
      const t = tempo(r.atualizada_em);
      const tl = tempo(local.atualizadaEm);
      if (t > tl) baixar.push(r.id);
      else if (tl > t || local.pendente) enviar.push(local);
    }
    for (const local of minhas.values()) {
      if (vistasLa.has(local.id) || !vaiParaNuvem(local)) continue;
      // Nunca foi para a nuvem: manda. Já tinha ido e sumiu de lá: apagaram por outro caminho.
      if (local.pendente) enviar.push(local);
      else remover.push([local.id, local.atualizadaEm]);
    }
    // Exclusões de análises que a nuvem nem chegou a ter: só esquece
    for (const [id] of excluidas) if (!vistasLa.has(id) && !apagarLa.some((e) => e.id === id)) excluidas.delete(id);

    // 3. Traz as que mudaram em outro aparelho
    const trazidas = [];
    for (let i = 0; i < baixar.length; i += 20) {
      const { data, error } = await supabase
        .from('analises').select('id, nome, modo, dados, criada_em, atualizada_em').in('id', baixar.slice(i, i + 20));
      if (error) throw error;
      trazidas.push(...data.map((l) => deLinha(l, uid)));
    }

    // 4. Manda as que mudaram aqui
    const enviadas = [];
    for (const a of enviar) {
      const { error } = await supabase.from('analises').upsert(paraLinha(a, uid), { onConflict: 'user_id,id' });
      if (error) throw error;
      enviadas.push([a.id, a.atualizadaEm]);
    }

    // 5. Avisa as exclusões
    for (const e of apagarLa) {
      const { error } = await supabase.from('analises')
        // Apaga o conteúdo de verdade; fica só a marca de exclusão, para avisar os outros aparelhos
        .update({ excluida_em: e.excluidaEm, atualizada_em: e.excluidaEm, nome: '', dados: {} }).eq('id', e.id);
      if (error) throw error;
      excluidas.delete(e.id);
    }

    // 6. Aplica tudo sobre a lista de agora (a pessoa pode ter mexido enquanto a rede respondia):
    //    só troca ou remove o que continua como estava quando foi comparado.
    const lista = listarTodas();
    const achar = (id) => lista.findIndex((a) => a.id === id && a.dono === uid);
    for (const [id, vista] of remover) {
      const i = achar(id);
      if (i >= 0 && lista[i].atualizadaEm === vista) lista.splice(i, 1);
    }
    for (const nova of trazidas) {
      const i = achar(nova.id);
      if (i < 0) lista.push(nova);
      else if (tempo(lista[i].atualizadaEm) <= tempo(nova.atualizadaEm)) lista[i] = nova;
    }
    for (const [id, enviada] of enviadas) {
      const i = achar(id);
      if (i >= 0 && lista[i].atualizadaEm === enviada) lista[i].pendente = false;
    }
    gravarTodas(lista, 'nuvem');
    gravarExcluidas([...listarExcluidas().filter((e) => e.dono !== uid), ...excluidas.values()]);

    ultimaSincronizacao = Date.now();
    mudar('ok');
  } catch (e) {
    const tipo = classificarErro(e);
    if (tipo !== 'offline') console.warn('Falha ao sincronizar Minhas análises', e);
    mudar(tipo);
  }
}

// ---------------------------------------------------------------------------
// Login e saída
// ---------------------------------------------------------------------------
function aoTrocarSessao(sessao) {
  const novo = sessao?.user ? deSessao(sessao.user) : null;
  if (novo?.id === usuario?.id) {
    if (novo) { usuario = novo; mudar(situacao); }
    else if (situacao === 'conferindo') mudar('fora');
    return;
  }
  const anterior = usuario;
  usuario = novo;
  definirDono(novo?.id);
  if (anterior) {
    // Saiu: as análises da conta que já estão na nuvem saem deste navegador (computador
    // compartilhado). As que ainda não foram enviadas ficam guardadas, escondidas, até a
    // mesma conta entrar de novo.
    try {
      gravarTodas(listarTodas().filter((a) => a.dono !== anterior.id || (a.pendente && vaiParaNuvem(a))), 'nuvem');
    } catch { /* sem armazenamento */ }
  } else {
    window.dispatchEvent(new CustomEvent('epifacil:analises', { detail: { origem: 'nuvem' } }));
  }
  mudar(novo ? 'sincronizando' : 'fora');
  if (novo) sincronizar();
}

export function sair() {
  return supabase?.auth.signOut();
}

if (supabase) {
  // O Supabase pede para não chamar outras funções dele dentro deste aviso: adia um instante
  supabase.auth.onAuthStateChange((_evento, sessao) => setTimeout(() => aoTrocarSessao(sessao), 0));

  // Mudou aqui: manda logo depois (agrupa mudanças seguidas)
  let timer = null;
  window.addEventListener('epifacil:analises', (e) => {
    if (e.detail?.origem !== 'local' || !usuario) return;
    clearTimeout(timer);
    timer = setTimeout(sincronizar, 1500);
  });
  // Voltou a internet, ou a pessoa voltou para a aba: confere se há novidades
  window.addEventListener('online', () => sincronizar());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - ultimaSincronizacao > 30000) sincronizar();
  });
}
