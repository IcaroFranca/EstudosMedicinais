// Estrutura comum das calculadoras: cada uma é só uma definição (campos, exemplos, a função que
// calcula e as referências). Daqui saem o item da sidebar, a página, os campos, o cálculo a cada
// tecla e o passo a passo. Para criar outra calculadora, basta escrever a definição e pô-la em
// js/calculadoras/index.js.
//
// Definição:
//   id, titulo, disciplina ('Biofísica · 1º ano'), descricao, icone (o miolo de um <svg> 24×24)
//   grupos: [{ titulo?, campos: [{ id, rotulo, unidade, min, max, opcional?, dica? }] }]
//   exemplos: [{ nome, valores: { idCampo: número } }]
//   calcular(valores) → { conclusao, detalhe?, passos: [{ titulo, formula?, conta?, texto, tom? }], avisos?: [] }
//     (valores ausentes de campos opcionais chegam como null; tom: 'alerta' destaca o passo)
//   referencias: ['texto da referência', …]

const NUMERO = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/;

/** Lê "7,35" ou "7.35". Devolve null para vazio e NaN para texto que não é número. */
export function lerNumero(texto) {
  const t = String(texto ?? '').trim();
  if (!t) return null;
  return NUMERO.test(t) ? Number(t.replace(',', '.')) : NaN;
}

/** Número em português, com a quantidade de casas pedida (7.4 → "7,40"). */
export function fmt(x, casas = 1) {
  return x.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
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
  const campos = def.grupos.flatMap((g) => g.campos);
  const entradas = {};
  const erros = {};

  const campo = (c) => {
    const idHtml = `calc-${def.id}-${c.id}`;
    const entrada = el('input', {
      type: 'text', id: idHtml, inputmode: 'decimal', autocomplete: 'off', spellcheck: 'false',
      placeholder: c.dica ?? '', 'aria-describedby': `${idHtml}-erro`,
    });
    entradas[c.id] = entrada;
    erros[c.id] = el('span', { class: 'calc-erro', id: `${idHtml}-erro`, 'aria-live': 'polite' });
    return el('label', { for: idHtml },
      el('span', { class: 'calc-rotulo-campo' }, c.rotulo, c.opcional ? el('small', {}, ' (opcional)') : null),
      el('span', { class: 'calc-entrada' }, entrada, c.unidade ? el('span', { class: 'calc-unidade' }, c.unidade) : null),
      erros[c.id]);
  };

  const exemplos = def.exemplos?.length
    ? el('div', { class: 'calc-exemplos' },
      el('span', { class: 'calc-exemplos-titulo' }, 'Exemplos'),
      def.exemplos.map((ex) => el('button', {
        type: 'button', class: 'botao pequeno',
        onclick: () => { for (const c of campos) entradas[c.id].value = ex.valores[c.id] != null ? fmt(ex.valores[c.id], casasDe(ex.valores[c.id])) : ''; atualizar(); },
      }, ex.nome)))
    : null;

  const botaoLimpar = el('button', {
    type: 'button', class: 'botao fantasma pequeno',
    onclick: () => { for (const c of campos) entradas[c.id].value = ''; atualizar(); entradas[campos[0].id].focus(); },
  }, 'Limpar');

  const formulario = el('section', { class: 'cartao calc-formulario' },
    el('h2', {}, 'Valores'),
    def.grupos.map((g) => g.titulo
      ? el('fieldset', { class: 'grupo calc-grupo' }, el('legend', {}, g.titulo), el('div', { class: 'grade-campos' }, g.campos.map(campo)))
      : el('div', { class: 'grade-campos' }, g.campos.map(campo))),
    el('div', { class: 'calc-acoes' }, exemplos, botaoLimpar));

  const resultado = el('section', { class: 'cartao calc-resultado', 'aria-live': 'polite' });

  const referencias = el('section', { class: 'cartao calc-referencias' },
    el('h2', {}, 'Referências'),
    el('ol', {}, def.referencias.map((r) => el('li', {}, r))),
    el('p', { class: 'aviso-leve' }, 'Ferramenta de estudo. Não substitui a avaliação clínica nem os valores de referência do laboratório.'));

  const pagina = el('section', { class: 'vista-calculadora', 'data-pagina': def.id, 'aria-labelledby': `calc-${def.id}-titulo` },
    el('div', { class: 'cabecalho-pagina' },
      el('div', {},
        el('p', { class: 'calc-disciplina' }, def.disciplina),
        el('h1', { id: `calc-${def.id}-titulo` }, def.titulo),
        el('p', {}, def.descricao))),
    el('div', { class: 'calc-conteudo' }, formulario, resultado, referencias));

  function atualizar() {
    const valores = {};
    let faltando = false;
    let invalido = false;
    for (const c of campos) {
      const x = lerNumero(entradas[c.id].value);
      let msg = '';
      if (Number.isNaN(x)) msg = 'Digite só o número.';
      else if (x != null && (x < c.min || x > c.max)) msg = `Fora da faixa possível (${fmt(c.min, casasDe(c.min))} a ${fmt(c.max, casasDe(c.max))}).`;
      erros[c.id].textContent = msg;
      entradas[c.id].toggleAttribute('aria-invalid', !!msg);
      if (msg) invalido = true;
      if (x == null && !c.opcional) faltando = true;
      valores[c.id] = msg ? null : x;
    }
    resultado.replaceChildren();
    if (faltando || invalido) {
      const obrigatorios = campos.filter((c) => !c.opcional).map((c) => c.rotulo);
      resultado.append(el('p', { class: 'calc-vazio' },
        invalido ? 'Corrija os valores marcados para ver a interpretação.' : `Preencha ${juntar(obrigatorios)} para ver a interpretação passo a passo, ou escolha um exemplo.`));
      return;
    }
    const r = def.calcular(valores);
    resultado.append(...[
      el('p', { class: 'calc-rotulo' }, 'Interpretação'),
      el('p', { class: 'calc-conclusao' }, r.conclusao),
      r.detalhe ? el('p', { class: 'calc-detalhe' }, r.detalhe) : null,
      r.avisos?.length ? el('ul', { class: 'calc-avisos' }, r.avisos.map((a) => el('li', {}, a))) : null,
      el('ol', { class: 'calc-passos' }, r.passos.map((p) => el('li', { class: p.tom === 'alerta' ? 'alerta' : null },
        el('strong', {}, p.titulo),
        p.formula ? el('code', {}, p.formula) : null,
        p.conta ? el('span', { class: 'calc-conta' }, p.conta) : null,
        el('p', {}, p.texto)))),
    ].filter(Boolean));
  }

  for (const c of campos) entradas[c.id].addEventListener('input', atualizar);
  atualizar();
  return pagina;
}

function casasDe(x) {
  const s = String(x);
  return s.includes('.') ? s.split('.')[1].length : 0;
}

function juntar(lista) {
  return lista.length < 2 ? lista.join('') : `${lista.slice(0, -1).join(', ')} e ${lista.at(-1)}`;
}

