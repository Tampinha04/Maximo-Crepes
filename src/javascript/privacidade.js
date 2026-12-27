// Botões da página de privacidade: contagem de visitas e dados do aparelho.
(function () {
  const visitas = window.MAXIMO_VISITAS;
  const estado = document.querySelector('#priv-estado');
  const botoes = document.querySelectorAll('[data-cookies]');

  function atualizar() {
    const escolha = visitas.escolha();
    estado.textContent =
      escolha === 'sim'
        ? 'Neste aparelho, a contagem está ligada.'
        : escolha === 'nao'
          ? 'Neste aparelho, a contagem está desligada.'
          : 'Você ainda não escolheu. Por enquanto, a contagem está desligada.';
    botoes.forEach((botao) => botao.setAttribute('aria-pressed', String(botao.dataset.cookies === escolha)));
  }

  if (visitas) {
    botoes.forEach((botao) => botao.addEventListener('click', () => visitas.escolher(botao.dataset.cookies)));
    document.addEventListener('maximo:cookies', atualizar);
    atualizar();
  }

  document.querySelector('#priv-apagar').addEventListener('click', () => {
    let texto = 'Pronto! Nome, endereço e carrinho foram apagados deste aparelho.';
    try {
      localStorage.removeItem('maximo-cliente');
      localStorage.removeItem('maximo-carrinho');
    } catch (error) {
      texto = 'Seu navegador não deixa o site guardar dados, então não há nada para apagar.';
    }
    document.querySelector('#priv-apagado').textContent = texto;
  });
})();
