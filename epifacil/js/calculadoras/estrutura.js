// Estrutura comum das calculadoras: cada uma é só uma definição (campos, exemplos, a função que
// calcula e as referências). Daqui saem o item da sidebar, a página, os campos, o cálculo a cada
// tecla e o passo a passo. Para criar outra calculadora, basta escrever a definição e pô-la em
// js/calculadoras/index.js.
//
// Definição:
//   id, titulo, disciplina ('Biofísica'; sem ano: cada faculdade ordena as disciplinas de um jeito), descricao, icone (o miolo de um <svg> 24×24)
//   grupos: [{ titulo?, campos: [{ id, rotulo, unidade, min, max, opcional?, inteiro?, dica? }] }]
//     (inteiro: contagens como população e óbitos; aceita ponto de milhar, "250.000")
//     unidades?: [{ id, rotulo, de?(base), para?(x) }] troca o texto da unidade por um seletor; o valor
//       vai para calcular sempre na primeira (a base), e min/max ficam na base (ex.: UNIDADES_TEMPERATURA)
//       (dicaBase: o texto de exemplo do campo na base, para ele também mudar de unidade)
//     Todo campo com faixa (min e max) ganha um controle deslizante embaixo, ligado a ele nos dois
//     sentidos; a escala sai da faixa (escalaDoDeslizante). deslizante?: { log? } escolhe a escala
//     (log: logarítmica, para valores que vão de 0,0001 a 100) e marca a calculadora como "de mexer"
//     (faixa com o resultado presa no topo e grupos lado a lado); deslizante: false tira o controle
//     Campo de escolha: { id, rotulo, escolha: [{ id, rotulo }] } vira botões de uma opção só; o valor
//       que vai para calcular é o id da opção marcada (começa na primeira)
//     mostrarSe?: { campo, valor } (no grupo ou no campo) só mostra quando a escolha "campo" está em
//       "valor" (ou num deles, se for lista); escondido, o campo chega a calcular como null e não é cobrado
//   gruposNaMesmaLinha? (opcional): em tela larga, os grupos ficam lado a lado numa linha só
//   gruposEmColunas? (opcional, número): em tela larga, os grupos se arrumam nesse tanto de colunas
//   exemplos: [{ nome, valores: { idCampo: número }, contexto?: ['id de um item do contexto'] }]
//   contexto? (opcional): campo de texto com sugestões para a pessoa dizer o quadro clínico
//     { titulo, ajuda, dica, buscar(termo) → [{ id, nome, detalhe? }], exato(texto) → item | null, porId(id) → item,
//       semValores?(contexto) → resultado (mesmo formato de calcular), mostrado quando o contexto vem sem os valores }
//     O que não está na lista entra como texto livre: { nome, livre: true }.
//   calcular(valores, contexto) → null (nada a mostrar: aparece def.vazio) ou { conclusao, detalhe?, passos: [{ titulo, formula?, conta?, texto?, itens?, tom? }], avisos?: [],
//                                  secoes?: [{ titulo, subtitulo?, passos }] }  (secoes: blocos de passos depois dos passos)
//     (valores ausentes de campos opcionais chegam como null; contexto é a lista escolhida;
//      itens são linhas extras do passo; tom: 'alerta' destaca o passo;
//      acao?: { rotulo, para: 'id da calculadora', valores, origem } põe um botão que leva os valores
//      para outra calculadora, com levarParaCalculadora)
//   moleculas3d? (opcional): cartão com modelos 3D do PDB, logo depois do formulário e antes da interpretação (ver molecula3d.js);
//     moleculas3d.reagir(valores, contexto) faz o cartão acompanhar o que foi digitado
//   cartao3d? (opcional): outro cartão 3D no mesmo lugar, { criar() → elemento com .reagir(valores, contexto) }
//     (o coração da fisiologia cardiovascular, coracao3d.js, com three.js)
//   grafico?(valores) (opcional): spec de um gráfico de linhas redesenhado a cada mudança, depois do
//     resultado (ver grafico-linhas.js); null esconde o gráfico
//   visual? (opcional): { criar() → { elemento, desenhar(spec | null) }, spec(valores, resultado) → spec | null }
//     um cartão próprio (como o tubo animado da física da circulação, tubo2d.js), logo depois do
//     formulário e antes da interpretação, que acompanha o resultado; null o esconde
//   saibaMais? (opcional): { titulo, secoes: [{ titulo, paragrafos: [] }] } um cartão que começa recolhido,
//     depois do gráfico, com o que a conta não conta (limitações dos modelos)
//   exemplosPor? (opcional): id de um campo de escolha; só aparecem os exemplos com essa escolha igual à
//     de agora (exemplo.valores[exemplosPor]); os outros ficam escondidos
//   inicial? (opcional): valores com que a página abre (sem isso, os campos começam vazios)
//   vazio? (opcional): texto quando calcular devolve null (calculadoras sem campo obrigatório)
//   referencias: ['texto da referência', …]

import { criarCombo } from '../combo.js';
import { trocarConteudo, sumir } from './animacao.js';
import { criarCartao3D } from './molecula3d.js';
import { criarGraficoLinhas } from './grafico-linhas.js';

const NUMERO = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/;

/** Lê "7,35" ou "7.35". Devolve null para vazio e NaN para texto que não é número. */
export function lerNumero(texto) {
  const t = String(texto ?? '').trim();
  if (!t) return null;
  return NUMERO.test(t) ? Number(t.replace(',', '.')) : NaN;
}

const INTEIRO = /^(\d+|\d{1,3}([. ]\d{3})+)$/;

/** Lê contagens: "250000", "250.000" ou "250 000". null para vazio, NaN para o resto (inclusive "2,5"). */
export function lerInteiro(texto) {
  const t = String(texto ?? '').trim();
  if (!t) return null;
  return INTEIRO.test(t) ? Number(t.replace(/[. ]/g, '')) : NaN;
}

/**
 * Põe o ponto de milhar enquanto a pessoa digita ("100000" → "100.000"), mantendo o cursor depois
 * do mesmo dígito. Apagar um ponto apaga o dígito vizinho (senão o ponto voltaria na hora e a
 * tecla pareceria não funcionar). Texto que não é inteiro ("2,5") fica como está, para o aviso aparecer.
 */
export function formatarMilhares(entrada, evento, anterior) {
  const texto = entrada.value;
  if (!/^[\d. ]*$/.test(texto)) return;
  const pos = entrada.selectionStart ?? texto.length;
  let digitos = texto.replace(/\D/g, '');
  let antesDoCursor = texto.slice(0, pos).replace(/\D/g, '').length;
  // Só um separador saiu: apaga o dígito do lado
  const apagou = evento?.inputType?.startsWith('delete');
  if (apagou && digitos === String(anterior ?? '').replace(/\D/g, '') && digitos) {
    const i = evento.inputType === 'deleteContentForward' ? antesDoCursor : antesDoCursor - 1;
    if (i >= 0 && i < digitos.length) {
      digitos = digitos.slice(0, i) + digitos.slice(i + 1);
      antesDoCursor = i;
    }
  }
  const formatado = digitos.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (formatado === texto) return;
  entrada.value = formatado;
  // Cursor logo depois do mesmo dígito de antes
  let cursor = 0;
  for (let vistos = 0; cursor < formatado.length && vistos < antesDoCursor; cursor++) {
    if (/\d/.test(formatado[cursor])) vistos++;
  }
  if (document.activeElement === entrada) entrada.setSelectionRange(cursor, cursor);
}

/** Temperatura em °C (a base), K ou °F. */
export const UNIDADES_TEMPERATURA = [
  { id: 'C', rotulo: '°C' },
  { id: 'K', rotulo: 'K', de: (c) => c + 273.15, para: (k) => k - 273.15 },
  { id: 'F', rotulo: '°F', de: (c) => (c * 9) / 5 + 32, para: (f) => ((f - 32) * 5) / 9 },
];

/** Número em português, com a quantidade de casas pedida (7.4 → "7,40"). agrupar: ponto de milhar (1.500). */
export function fmt(x, casas = 1, agrupar = true) {
  return x.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas, useGrouping: agrupar });
}

const el = (tag, props = {}, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat()) if (f != null && f !== false) e.append(f);
  return e;
};


/**
 * Leva valores de uma ferramenta para uma calculadora: abre a página dela e preenche só os campos
 * enviados (os outros ficam como estão). origem: de onde vieram, mostrado acima dos campos.
 * Ex.: levarParaCalculadora('indicadores', { populacao: 1503256 }, 'População de Goiânia (GO) em 2025, trazida da pirâmide etária.')
 */
export function levarParaCalculadora(id, valores, origem = '') {
  location.hash = `#${id}`;
  window.dispatchEvent(new CustomEvent('calculadora:preencher', { detail: { id, valores, origem } }));
}

/** Item da calculadora na sidebar (mesmo formato das outras ferramentas). */
export function criarLinkSidebar(def) {
  const a = el('a', { class: 'sidebar-ferramenta', href: `#${def.id}`, 'data-vista': def.id, title: def.titulo },
    el('span', { class: 'rotulo' }, def.titulo));
  a.insertAdjacentHTML('afterbegin',
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${def.icone}</svg>`);
  return a;
}

/** Monta a página da calculadora e liga o cálculo aos campos. */
export function criarPaginaCalculadora(def) {
  const todos = def.grupos.flatMap((g) => g.campos);
  const campos = todos.filter((c) => !c.escolha);
  const escolhas = todos.filter((c) => c.escolha);
  // "(opcional)" só faz sentido quando há campo obrigatório
  const temObrigatorio = campos.some((c) => !c.opcional);
  const entradas = {};
  const erros = {};

  const campo = (c) => {
    const idHtml = `calc-${def.id}-${c.id}`;
    const entrada = el('input', {
      type: 'text', id: idHtml, inputmode: c.inteiro ? 'numeric' : 'decimal', autocomplete: 'off', spellcheck: 'false',
      placeholder: c.dica ?? '', 'aria-describedby': `${idHtml}-erro`,
    });
    entradas[c.id] = entrada;
    if (c.inteiro) {
      let anterior = '';
      entrada.addEventListener('input', (e) => { formatarMilhares(entrada, e, anterior); anterior = entrada.value; });
      entrada.addEventListener('focus', () => { anterior = entrada.value; });
    }
    erros[c.id] = el('span', { class: 'calc-erro', id: `${idHtml}-erro`, 'aria-live': 'polite' });
    const caixa = el('span', { class: 'calc-entrada' }, entrada,
      c.unidades ? criarSeletorDeUnidade(c) : c.unidade ? el('span', { class: 'calc-unidade' }, c.unidade) : null);
    return el('label', { for: idHtml },
      el('span', { class: 'calc-rotulo-campo' }, c.rotulo, c.opcional && temObrigatorio ? el('small', {}, ' (opcional)') : null),
      temDeslizante(c) ? el('span', { class: 'calc-entrada-deslizante' }, caixa, criarDeslizante(c)) : caixa,
      erros[c.id]);
  };

  // Campo de escolha: botões de uma opção só (aria-pressed), como os do 3D e da pirâmide
  const escolhido = Object.fromEntries(escolhas.map((c) => [c.id, c.escolha[0].id]));
  const botoesEscolha = {};
  function marcarEscolha(c, valor) {
    if (!c.escolha.some((o) => o.id === valor)) return;
    escolhido[c.id] = valor;
    for (const b of botoesEscolha[c.id]) b.setAttribute('aria-pressed', String(b.dataset.valor === valor));
  }
  const campoEscolha = (c) => {
    botoesEscolha[c.id] = c.escolha.map((o) => el('button', {
      type: 'button', class: 'chip-estilo', 'data-valor': o.id, 'aria-pressed': String(o.id === escolhido[c.id]),
      onclick: () => { marcarEscolha(c, o.id); atualizar({ animar: true }); },
    }, o.rotulo));
    return el('div', { class: 'calc-escolha' },
      el('span', { class: 'calc-rotulo-campo', id: `calc-${def.id}-${c.id}-rotulo` }, c.rotulo),
      el('div', { class: 'calc-escolha-opcoes seletor-segmentado', role: 'group', 'aria-labelledby': `calc-${def.id}-${c.id}-rotulo` }, botoesEscolha[c.id]));
  };
  // Grupos e campos que só aparecem com uma escolha (mostrarSe)
  const aparece = (item) => {
    const m = item.mostrarSe;
    if (!m) return true;
    return [].concat(m.valor).includes(escolhido[m.campo]);
  };
  const condicionais = []; // [{ item, elemento }]
  // Grupos lado a lado: cada um diz quantos campos de número tem à mostra (--campos), para a largura
  // sair na proporção e a grade de dentro ter esse tanto de colunas
  const gruposMedidos = []; // [{ grupo, elemento }]
  const grupoDe = new Map(def.grupos.flatMap((g) => g.campos.map((c) => [c, g])));
  const visivel = (c) => aparece(c) && aparece(grupoDe.get(c));
  const montarCampo = (c) => {
    const e = c.escolha ? campoEscolha(c) : campo(c);
    if (c.mostrarSe) condicionais.push({ item: c, elemento: e });
    return e;
  };

  // Unidades: o campo mostra o número na unidade escolhida, mas tudo por dentro (cálculo, faixa
  // permitida, controle deslizante, exemplos) fica na base, a primeira da lista
  const unidadeAtual = {};
  const unidadeDe = (c) => unidadeAtual[c.id] ?? c.unidades?.[0];
  const naBase = (c, x) => (x == null || Number.isNaN(x) ? x : unidadeDe(c)?.para?.(x) ?? x);
  const naTela = (c, base) => unidadeDe(c)?.de?.(base) ?? base;
  const textoNaTela = (c, base) => {
    const x = arredondarParaTela(naTela(c, base));
    // Só as contagens levam ponto de milhar: num campo decimal, "3.000" seria lido como 3
    return c.inteiro ? fmt(x, 0) : fmt(x, casasDe(x), false);
  };
  // Escreve no campo um valor que está na base
  function escrever(c, base) {
    entradas[c.id].value = base == null ? '' : textoNaTela(c, base);
  }
  function criarSeletorDeUnidade(c) {
    const seletor = el('select', { class: 'calc-unidade-escolha', 'aria-label': `Unidade de ${c.rotulo.toLowerCase()}` },
      c.unidades.map((u) => el('option', { value: u.id }, u.rotulo)));
    seletor.addEventListener('change', () => {
      const base = naBase(c, (c.inteiro ? lerInteiro : lerNumero)(entradas[c.id].value));
      unidadeAtual[c.id] = c.unidades.find((u) => u.id === seletor.value);
      if (base != null && !Number.isNaN(base)) escrever(c, base);
      // O texto de exemplo do campo também muda de unidade (dicaBase: o exemplo na base)
      if (c.dicaBase != null) entradas[c.id].placeholder = textoNaTela(c, c.dicaBase);
      atualizar();
    });
    return seletor;
  }

  // Controle deslizante ligado ao campo: mexer nele escreve o número no campo; digitar move o controle
  const deslizantes = {};
  function criarDeslizante(c) {
    // Campo vazio: o controle começa no valor sugerido do campo (dicaBase, na unidade base, ou dica)
    const padrao = c.dicaBase ?? (c.dica != null ? (c.inteiro ? lerInteiro : lerNumero)(String(c.dica)) : null);
    const { posicao, valor } = escalaDoDeslizante(c, padrao);
    const faixa = el('input', {
      type: 'range', class: 'calc-deslizante', min: posicao(c.min), max: posicao(c.max), step: 'any',
      'aria-label': `${c.rotulo}${c.unidade ? ` (${c.unidade})` : ''}${c.unidades ? ` (em ${c.unidades[0].rotulo})` : ''}`,
    });
    // Parte preenchida do trilho (o CSS pinta até --progresso)
    const pintar = () => {
      const p = (Number(faixa.value) - Number(faixa.min)) / (Number(faixa.max) - Number(faixa.min));
      faixa.style.setProperty('--progresso', `${Math.min(100, Math.max(0, p * 100))}%`);
    };
    faixa.addEventListener('input', () => {
      pintar();
      // Nas pontas o arredondamento não pode passar da faixa
      const x = tresAlgarismos(valor(Number(faixa.value)));
      escrever(c, Math.min(c.max, Math.max(c.min, c.inteiro ? Math.round(x) : x)));
      if (camposDaOrigem.has(c.id)) esquecerOrigem();
      atualizar();
    });
    if (Number.isFinite(padrao) && padrao >= c.min && padrao <= c.max) faixa.value = posicao(padrao);
    deslizantes[c.id] = (x) => {
      if (x != null && x >= c.min && x <= c.max) faixa.value = posicao(x);
      pintar();
    };
    pintar();
    return faixa;
  }

  const exemplos = def.exemplos?.length
    ? el('div', { class: 'calc-exemplos' },
      el('span', { class: 'calc-exemplos-titulo' }, 'Exemplos'),
      def.exemplos.map((ex) => el('button', {
        type: 'button', class: 'botao pequeno',
        'data-escolha': def.exemplosPor ? ex.valores[def.exemplosPor] ?? null : null,
        onclick: () => {
          esquecerOrigem();
          preencher(ex.valores, false);
          if (def.contexto) { escolhidos.splice(0, escolhidos.length, ...(ex.contexto ?? []).map(def.contexto.porId).filter(Boolean)); desenharEscolhidos(); }
          atualizar({ animar: true }); // o gráfico desliza do exemplo anterior para este
        },
      }, ex.nome)))
    : null;

  const botaoLimpar = el('button', {
    type: 'button', class: 'botao fantasma pequeno',
    onclick: () => {
      esquecerOrigem();
      for (const c of campos) entradas[c.id].value = '';
      escolhidos.length = 0;
      desenharEscolhidos();
      atualizar();
      entradas[(campos.find(visivel) ?? campos[0]).id].focus();
    },
  }, 'Limpar');

  // Contexto clínico: itens escolhidos numa caixa com sugestões, mostrados como etiquetas
  const escolhidos = [];
  const listaEscolhidos = el('div', { class: 'chips-escolhidos calc-contexto-escolhidos', 'aria-live': 'polite' });
  let nomesNaTela = new Set();
  function desenharEscolhidos() {
    listaEscolhidos.replaceChildren(...escolhidos.map((item) => {
      const etiqueta = el('span', { class: `chip-escolhido${item.livre ? ' livre' : ''}${nomesNaTela.has(item.nome) ? '' : ' novo'}`, title: item.livre ? 'Texto livre (não está na lista)' : null },
        item.nome,
        el('button', {
          type: 'button', 'aria-label': `Tirar ${item.nome}`,
          onclick: () => sumir(etiqueta, () => {
            const i = escolhidos.indexOf(item);
            if (i >= 0) escolhidos.splice(i, 1);
            desenharEscolhidos();
            atualizar();
          }),
        }, '×'));
      return etiqueta;
    }));
    nomesNaTela = new Set(escolhidos.map((e) => e.nome));
  }
  let blocoContexto = null;
  if (def.contexto) {
    const idHtml = `calc-${def.id}-contexto`;
    const entrada = el('input', { type: 'text', id: idHtml, autocomplete: 'off', placeholder: def.contexto.dica ?? '' });
    const adicionar = (item) => {
      if (!escolhidos.some((e) => e.nome === item.nome)) escolhidos.push(item);
      entrada.value = '';
      desenharEscolhidos();
      atualizar();
    };
    blocoContexto = el('fieldset', { class: 'grupo calc-grupo calc-contexto' },
      el('legend', {}, def.contexto.titulo),
      el('p', { class: 'ajuda' }, def.contexto.ajuda),
      el('label', { for: idHtml, class: 'visualmente-oculto' }, def.contexto.titulo),
      entrada,
      listaEscolhidos);
    criarCombo({
      input: entrada,
      buscar: async (termo) => {
        const achados = def.contexto.buscar(termo).map((c) => ({ ...c, rotulo: c.nome }));
        const t = termo.trim();
        if (t && !def.contexto.exato(t)) achados.push({ nome: t, livre: true, rotulo: `Usar “${t}”`, detalhe: 'texto livre: não está na lista, então não dá para comparar' });
        return achados;
      },
      aoEscolher: (item) => adicionar(item.livre ? { nome: item.nome, livre: true } : def.contexto.porId(item.id)),
      vazio: 'Digite a causa ou o quadro.',
    });
  }

  // Valores trazidos de outra ferramenta (levarParaCalculadora): diz de onde vieram, até a pessoa
  // mexer neles, limpar ou escolher um exemplo
  const avisoOrigem = el('p', { class: 'calc-origem', hidden: true, 'aria-live': 'polite' });
  let camposDaOrigem = new Set();
  function esquecerOrigem() {
    avisoOrigem.hidden = true;
    camposDaOrigem = new Set();
  }
  window.addEventListener('calculadora:preencher', (e) => {
    const { id, valores, origem } = e.detail ?? {};
    if (id !== def.id) return;
    camposDaOrigem = new Set();
    for (const [chave, x] of Object.entries(valores ?? {})) {
      const e = escolhas.find((k) => k.id === chave);
      if (e) { marcarEscolha(e, x); continue; }
      const c = campos.find((k) => k.id === chave);
      if (!c || x == null) continue;
      escrever(c, x);
      camposDaOrigem.add(c.id);
    }
    avisoOrigem.textContent = origem;
    avisoOrigem.hidden = !origem;
    atualizar({ animar: true });
  });

  // Com controles deslizantes: a conclusão fica numa faixa presa no topo do formulário, para a pessoa
  // ver o resultado mudar enquanto mexe, sem rolar até o cartão do resultado; e os grupos ficam lado a
  // lado no computador, para o formulário não ficar comprido demais
  const comDeslizantes = campos.some((c) => c.deslizante);
  const aoVivo = comDeslizantes ? el('p', { class: 'calc-ao-vivo', 'aria-hidden': 'true' }) : null;
  // Barra de modo: um primeiro grupo sem título, só com campos de escolha (ex.: o "Modo" da circulação).
  // Fica logo abaixo do título, antes da faixa ao vivo e dos grupos, para não mudar de lugar quando
  // a faixa some ou os grupos de cada modo trocam (padrão das ferramentas)
  const [primeiro] = def.grupos;
  const barraModo = primeiro && !primeiro.titulo && !primeiro.mostrarSe && primeiro.campos.every((c) => c.escolha && !c.mostrarSe)
    ? el('div', { class: 'calc-barra-modo' }, primeiro.campos.map(montarCampo))
    : null;
  const formulario = el('section', { class: `cartao calc-formulario${comDeslizantes ? ' com-deslizantes' : ''}${def.gruposNaMesmaLinha ? ' grupos-na-mesma-linha' : ''}${def.gruposEmColunas ? ' grupos-em-colunas' : ''}`, style: def.gruposEmColunas ? `--colunas: ${def.gruposEmColunas}` : null },
    el('h2', {}, 'Valores'),
    barraModo,
    aoVivo,
    avisoOrigem,
    el('div', { class: 'calc-grupos' }, (barraModo ? def.grupos.slice(1) : def.grupos).map((g) => {
      const e = g.titulo
        ? el('fieldset', { class: 'grupo calc-grupo' }, el('legend', {}, g.titulo), el('div', { class: 'grade-campos' }, g.campos.map(montarCampo)))
        : el('div', { class: 'grade-campos calc-grupo-solto' }, g.campos.map(montarCampo));
      if (g.mostrarSe) condicionais.push({ item: g, elemento: e });
      if (def.gruposNaMesmaLinha || def.gruposEmColunas) gruposMedidos.push({ grupo: g, elemento: e });
      return e;
    })),
    blocoContexto,
    el('div', { class: 'calc-acoes' }, exemplos, botaoLimpar));

  const resultado = el('section', { class: 'cartao calc-resultado', 'aria-live': 'polite' });

  const referencias = el('section', { class: 'cartao calc-referencias' },
    el('h2', {}, 'Referências'),
    el('ol', {}, def.referencias.map((r) => el('li', {}, r))),
    el('p', { class: 'aviso-leve' }, 'Ferramenta de estudo. Não substitui a avaliação clínica nem os valores de referência do laboratório.'));

  const cartao3d = def.moleculas3d ? criarCartao3D(def.moleculas3d) : def.cartao3d ? def.cartao3d.criar() : null;
  const grafico = def.grafico ? criarGraficoLinhas() : null;
  const visual = def.visual ? def.visual.criar() : null;
  // Começa recolhido (retratil.js põe a seta para abrir)
  const saibaMais = def.saibaMais
    ? el('section', { class: 'cartao calc-saiba-mais recolhido' },
      el('h2', {}, def.saibaMais.titulo),
      ...def.saibaMais.secoes.map((sec) => el('div', { class: 'calc-saiba-mais-secao' },
        el('h3', {}, sec.titulo),
        sec.paragrafos.map((t) => el('p', {}, t)))))
    : null;

  const pagina = el('section', { class: 'vista-calculadora', 'data-pagina': def.id, 'aria-labelledby': `calc-${def.id}-titulo` },
    el('div', { class: 'cabecalho-pagina' },
      el('div', {},
        el('p', { class: 'calc-disciplina' }, def.disciplina),
        el('h1', { id: `calc-${def.id}-titulo` }, def.titulo),
        el('p', {}, def.descricao))),
    el('div', { class: 'calc-conteudo' }, formulario, visual?.elemento, cartao3d, resultado, grafico?.elemento, saibaMais, referencias));

  // animar: o gráfico e o visual deslizam do desenho antigo para o novo (troca de exemplo ou de
  // modo); ao digitar ou arrastar o controle, seguem direto
  function atualizar({ animar = false } = {}) {
    const valores = {};
    let faltando = false;
    let invalido = false;
    for (const { item, elemento } of condicionais) elemento.hidden = !aparece(item);
    for (const { grupo, elemento } of gruposMedidos) {
      elemento.style.setProperty('--campos', Math.max(1, grupo.campos.filter((c) => !c.escolha && aparece(c)).length));
    }
    // Só os exemplos da escolha de agora (exemplosPor), como os do modo escolhido
    if (def.exemplosPor && exemplos) {
      for (const b of exemplos.querySelectorAll('button[data-escolha]')) b.hidden = b.dataset.escolha !== escolhido[def.exemplosPor];
    }
    Object.assign(valores, escolhido);
    for (const c of campos) {
      if (!visivel(c)) {
        erros[c.id].textContent = '';
        entradas[c.id].removeAttribute('aria-invalid');
        valores[c.id] = null;
        continue;
      }
      const x = naBase(c, (c.inteiro ? lerInteiro : lerNumero)(entradas[c.id].value));
      let msg = '';
      if (Number.isNaN(x)) msg = c.inteiro ? 'Digite um número inteiro (pode usar ponto de milhar).' : 'Digite só o número.';
      // 1e-9: a conversão de unidade (310,15 K → 37 °C) pode passar da borda por arredondamento
      else if (x != null && (x < c.min - 1e-9 || x > c.max + 1e-9)) msg = `Fora da faixa possível (${textoNaTela(c, c.min)} a ${textoNaTela(c, c.max)}${c.unidades ? ` ${unidadeDe(c).rotulo}` : ''}).`;
      erros[c.id].textContent = msg;
      entradas[c.id].toggleAttribute('aria-invalid', !!msg);
      if (msg) invalido = true;
      if (x == null && !c.opcional) faltando = true;
      valores[c.id] = msg ? null : x;
      deslizantes[c.id]?.(valores[c.id]); // o controle acompanha o que foi digitado
    }
    // O cartão 3D reage aos valores e ao contexto, mesmo com o formulário incompleto
    cartao3d?.reagir({ ...valores }, [...escolhidos]);
    if (faltando || invalido) {
      const obrigatorios = campos.filter((c) => !c.opcional && visivel(c)).map((c) => c.rotulo);
      const aviso = el('p', { class: 'calc-vazio' },
        invalido ? 'Corrija os valores marcados para ver a interpretação.' : `Preencha ${juntar(obrigatorios)} para ver a interpretação passo a passo${def.exemplos?.length ? ', ou escolha um exemplo' : ''}.`);
      // Só com o contexto, mostra o que ele costuma causar
      if (!invalido && escolhidos.length && def.contexto?.semValores) {
        aviso.classList.add('calc-vazio-rodape');
        trocarConteudo(resultado, [...pecasDoResultado(def.contexto.semValores([...escolhidos]), 'O que esperar'), aviso]);
      } else trocarConteudo(resultado, [aviso]);
      // Com um valor errado no meio da digitação, o gráfico e a faixa ao vivo ficam como estavam; sem
      // valores (ao limpar ou trocar de modo), somem, para não mostrar o resultado de antes
      if (!invalido) {
        grafico?.desenhar(null);
        visual?.desenhar(null);
        if (aoVivo) aoVivo.textContent = '';
      }
      return;
    }
    const r = def.calcular(valores, [...escolhidos]);
    if (!r) {
      trocarConteudo(resultado, [el('p', { class: 'calc-vazio' }, def.vazio ?? 'Preencha os valores para ver o resultado.')]);
      if (aoVivo) aoVivo.textContent = '';
      grafico?.desenhar(null);
      visual?.desenhar(null);
      return;
    }
    trocarConteudo(resultado, pecasDoResultado(r, 'Interpretação'));
    if (aoVivo) aoVivo.textContent = r.conclusao;
    grafico?.desenhar(def.grafico(valores), { animar });
    visual?.desenhar(def.visual.spec(valores, r), { animar });
  }

  // Põe os valores nos campos (os ausentes ficam vazios) e recalcula
  function preencher(valores, recalcular = true) {
    for (const e of escolhas) if (valores[e.id] != null) marcarEscolha(e, valores[e.id]);
    for (const c of campos) escrever(c, valores[c.id] ?? null);
    if (recalcular) atualizar();
  }

  function pecasDoResultado(r, rotulo) {
    return [
      el('p', { class: 'calc-rotulo' }, rotulo),
      el('p', { class: 'calc-conclusao' }, r.conclusao),
      r.detalhe ? el('p', { class: 'calc-detalhe' }, r.detalhe) : null,
      r.avisos?.length ? el('ul', { class: 'calc-avisos' }, r.avisos.map((a) => el('li', {}, a))) : null,
      r.passos?.length ? listaDePassos(r.passos) : null,
      ...(r.secoes ?? []).map((sec) => el('div', { class: 'calc-secao' },
        el('h3', {}, sec.titulo),
        sec.subtitulo ? el('p', { class: 'calc-conta' }, sec.subtitulo) : null,
        listaDePassos(sec.passos))),
    ].filter(Boolean);
  }

  function listaDePassos(passos) {
    return el('ol', { class: 'calc-passos' }, passos.map((p) => el('li', { class: p.tom === 'alerta' ? 'passo-alerta' : null },
      el('strong', {}, p.titulo),
      p.formula ? el('code', {}, p.formula) : null,
      p.conta ? el('span', { class: 'calc-conta' }, p.conta) : null,
      p.texto ? el('p', {}, p.texto) : null,
      p.itens?.length ? el('ul', { class: 'calc-itens' }, p.itens.map((t) => el('li', {}, t))) : null,
      p.acao ? el('button', {
        type: 'button', class: 'botao fantasma pequeno calc-passo-acao',
        onclick: () => levarParaCalculadora(p.acao.para, p.acao.valores, p.acao.origem),
      }, `${p.acao.rotulo} →`) : null)));
  }

  for (const c of campos) {
    entradas[c.id].addEventListener('input', () => {
      if (camposDaOrigem.has(c.id)) esquecerOrigem();
      atualizar();
    });
  }
  // Calculadoras com controle deslizante já abrem preenchidas, para a pessoa sair mexendo
  if (def.inicial) preencher(def.inicial);
  else atualizar();
  return pagina;
}

/** Todo campo com faixa (min e max) tem controle deslizante, a não ser que diga deslizante: false. */
export function temDeslizante(c) {
  return c.deslizante !== false && Number.isFinite(c.min) && Number.isFinite(c.max) && c.max > c.min;
}

/**
 * Escala do controle: { posicao(x), valor(p) }. Quem diz deslizante: { log } escolhe; sem dizer, a
 * faixa decide: linear quando é estreita (pH de 6,5 a 8), logarítmica quando o máximo passa de 100
 * vezes o mínimo (creatinina de 0,1 a 20) e, quando começa em zero e é larga (contagens de 0 a 10
 * bilhões), logarítmica deslocada, log(x + d), com d perto do valor sugerido, para o zero caber.
 */
export function escalaDoDeslizante(c, padrao = null) {
  const linear = { posicao: (x) => x, valor: (p) => p };
  const log = { posicao: (x) => Math.log10(x), valor: (p) => 10 ** p };
  if (c.deslizante && typeof c.deslizante === 'object') return c.deslizante.log ? log : linear;
  if (c.min > 0) return c.max / c.min >= 100 ? log : linear;
  const d = padrao > 0 ? padrao : (c.max - c.min) / 1000;
  if ((c.max - c.min) / d < 100) return linear;
  return { posicao: (x) => Math.log10(x - c.min + d), valor: (p) => 10 ** p - d + c.min };
}

// Três algarismos significativos (o controle deslizante dá números como 4,2371…): 4,24 · 140 · 0,000123
function tresAlgarismos(x) {
  if (x === 0) return 0;
  const casas = Math.max(0, 2 - Math.floor(Math.log10(Math.abs(x))));
  return Number(x.toFixed(Math.min(casas, 12)));
}

// Para escrever no campo: duas casas a partir de 1 (37,5 · 310,15); abaixo de 1, três algarismos
// significativos, senão 0,0001 virava 0 (Ca²⁺ de dentro da célula, fluxo num capilar)
export function arredondarParaTela(x) {
  if (x === 0 || Math.abs(x) >= 1) return Number(x.toFixed(2));
  return Number(x.toPrecision(3));
}

// Casas decimais de um número já arredondado (também os bem pequenos, que o String escreve como 1e-7)
export function casasDe(x) {
  if (x === 0 || !Number.isFinite(x)) return 0;
  for (let casas = 0; casas <= 12; casas++) if (Math.abs(Number(x.toFixed(casas)) - x) < Math.abs(x) * 1e-9) return casas;
  return 12;
}

function juntar(lista) {
  return lista.length < 2 ? lista.join('') : `${lista.slice(0, -1).join(', ')} e ${lista.at(-1)}`;
}

