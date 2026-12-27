// Página inicial: botão fixo de pedir e carga do formulário de opinião.
(function () {
  'use strict';

  function quandoNaTela(elementos, opcoes, avisar) {
    const observador = new IntersectionObserver((entradas) => entradas.forEach(avisar), opcoes);
    elementos.filter(Boolean).forEach((el) => observador.observe(el));
  }

  // Botão fixo do celular: some no topo, que já tem "Peça agora", e no
  // formulário de opinião, para não ficar por cima de quem está escrevendo.
  const fixo = document.querySelector('.pedir-fixo');
  const naTela = new Set();
  const atualizar = (entrada) => {
    naTela[entrada.isIntersecting ? 'add' : 'delete'](entrada.target);
    fixo.classList.toggle('is-visivel', naTela.size === 0);
  };
  // -40px: só conta quando o botão do topo já aparece por inteiro
  quandoNaTela([document.querySelector('#cta_buttons')], { rootMargin: '0px 0px -40px 0px' }, atualizar);
  quandoNaTela([document.querySelector('#opiniao')], {}, atualizar);

  // O banco de dados só é usado em "Sua opinião": carrega quando a pessoa chega perto.
  function carregarScript(src) {
    return new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      el.onload = resolve;
      el.onerror = reject;
      document.body.append(el);
    });
  }

  let carregado = false;
  quandoNaTela([document.querySelector('#opiniao')], { rootMargin: '1500px 0px' }, (entrada) => {
    if (!entrada.isIntersecting || carregado) return;
    carregado = true;
    carregarScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2')
      .catch(() => {}) // sem o banco, o formulário avisa e oferece o WhatsApp
      .then(() => carregarScript('src/javascript/feedback.js'));
  });
})();
