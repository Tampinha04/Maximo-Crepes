// Busca do cardápio: filtra os produtos por nome, ingrediente ou categoria.
(function () {
  'use strict';

  const barra = document.querySelector('.menu-barra');
  if (!barra) return;
  const form = barra.querySelector('.menu-busca');
  const campo = form.querySelector('input');
  const lupa = form.querySelector('[data-busca-abrir]');
  const limpar = form.querySelector('[data-busca-limpar]');
  const resultado = document.querySelector('.menu-resultado');
  const maisPedidos = document.querySelector('#mais-pedidos');
  const temMaisPedidos = maisPedidos && !maisPedidos.hidden;

  // Jeitos diferentes de pedir a mesma coisa (sem acento, no singular).
  const SINONIMOS = {
    chocolate: ['avela'],
    nutella: ['avela'],
    burger: ['hamburguer'],
    burguer: ['hamburguer'],
    lanche: ['hamburguer'],
    refri: ['refrigerante'],
    coca: ['cola'],
    veggie: ['vegetariano'],
  };
  const IGNORAR = ['de', 'do', 'da', 'com', 'e', 'o', 'a', 'um', 'uma'];

  const simples = (texto) =>
    texto
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const secoes = Array.from(document.querySelectorAll('.menu-category'))
    .filter((secao) => secao !== maisPedidos)
    .map((secao) => ({
      el: secao,
      cards: Array.from(secao.querySelectorAll('.menu-card')).map((el) => {
        const texto = ['.menu-card__title', '.menu-card__description']
          .map((seletor) => (el.querySelector(seletor) || {}).textContent || '')
          .concat(secao.querySelector('h2').textContent, el.dataset.busca || '')
          .join(' ');
        return { el, texto: ' ' + simples(texto) };
      }),
    }));

  function palavras(consulta) {
    const todas = simples(consulta).split(' ').filter(Boolean);
    const uteis = todas.filter((p) => !IGNORAR.includes(p));
    return (uteis.length ? uteis : todas).map((p) => {
      const singular = p.length > 3 ? p.replace(/s$/, '') : p;
      return [singular].concat(SINONIMOS[singular] || []);
    });
  }

  function filtrar() {
    const consulta = campo.value.trim();
    const buscadas = palavras(consulta);
    let achados = 0;

    secoes.forEach((secao) => {
      let visiveis = 0;
      secao.cards.forEach((card) => {
        const combina = buscadas.every((opcoes) => opcoes.some((p) => card.texto.includes(' ' + p)));
        card.el.hidden = !combina;
        if (combina) visiveis += 1;
      });
      secao.el.hidden = visiveis === 0;
      achados += visiveis;
    });

    if (temMaisPedidos) maisPedidos.hidden = buscadas.length > 0;
    limpar.hidden = !consulta && !barra.classList.contains('is-buscando');

    resultado.textContent = '';
    if (buscadas.length) {
      resultado.textContent = achados
        ? `${achados} ${achados === 1 ? 'opção' : 'opções'} com “${consulta}”`
        : `Não achamos “${consulta}”. Tente frango, bacon ou morango.`;
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.textContent = 'Ver tudo';
      botao.addEventListener('click', fechar);
      resultado.append(botao);
    }
  }

  // Deixa o começo da lista logo abaixo da barra, mesmo que a pessoa já tenha descido.
  function irParaResultado() {
    const lista = document.querySelector('.menu-sections');
    const cabecalho = document.querySelector('.site-header'); // ele volta quando a página sobe
    const coberto = barra.offsetHeight + (cabecalho ? cabecalho.offsetHeight : 0);
    const topo = lista.getBoundingClientRect().top + window.scrollY - coberto;
    if (window.scrollY > topo + 4) window.scrollTo({ top: topo, behavior: 'instant' });
  }

  function abrir() {
    barra.classList.add('is-buscando');
    limpar.hidden = false;
    campo.focus();
  }

  function fechar() {
    campo.value = '';
    barra.classList.remove('is-buscando');
    filtrar();
    irParaResultado();
  }

  lupa.addEventListener('click', abrir);
  limpar.addEventListener('click', () => {
    fechar();
    lupa.focus();
  });
  campo.addEventListener('input', () => {
    filtrar();
    irParaResultado();
  });
  campo.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') fechar();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    campo.blur(); // fecha o teclado do celular
  });

  // Tocar numa categoria ou em "Peça aqui" desfaz a busca (antes da rolagem de script.js).
  document.addEventListener(
    'click',
    (event) => {
      if (campo.value && event.target.closest('.menu-tab, a[href^="#"]')) fechar();
    },
    true
  );
})();
