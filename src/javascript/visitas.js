/* =====================================================================
   Máximo Crepes — Contagem de visitas e aviso de cookies
   ---------------------------------------------------------------------
   O Google Analytics só é carregado depois que a pessoa aceita. Quem
   recusa (ou não responde) navega e faz pedido normalmente, sem cookies.
   Para trocar a conta do Google Analytics, mude só o CODIGO abaixo.
   ===================================================================== */
(function () {
  const CODIGO = 'G-T72D3GRPHV';
  const CHAVE = 'maximo-cookies'; // guarda 'sim' ou 'nao'
  const PRIVACIDADE = new URL('../privacidade.html', document.currentScript.src).href;

  // A equipe entrando no painel não conta como visita.
  if (location.hash === '#admin') return;

  let escolha = null;
  try {
    escolha = localStorage.getItem(CHAVE);
  } catch (error) {
    // armazenamento bloqueado: pergunta de novo na próxima página
  }

  function ligar() {
    window['ga-disable-' + CODIGO] = false;
    if (window.gtag) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    // Só contagem: nada de anúncios nem de cruzar com a conta Google da pessoa.
    window.gtag('config', CODIGO, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + CODIGO;
    document.head.appendChild(script);
  }

  function desligar() {
    window['ga-disable-' + CODIGO] = true;
    document.cookie.split(';').forEach((cookie) => {
      const nome = cookie.split('=')[0].trim();
      if (!/^_ga/.test(nome)) return;
      const vencido = nome + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
      document.cookie = vencido;
      document.cookie = vencido + '; domain=.' + location.hostname;
    });
  }

  function escolher(valor) {
    escolha = valor;
    try {
      localStorage.setItem(CHAVE, valor);
    } catch (error) {
      // vale só para esta página
    }
    if (valor === 'sim') ligar();
    else desligar();
    esconderAviso();
    document.dispatchEvent(new CustomEvent('maximo:cookies'));
  }

  // ---------- Aviso ----------

  let aviso = null;

  function esconderAviso() {
    document.body.classList.remove('com-aviso-cookies');
    if (aviso) aviso.remove();
    aviso = null;
  }

  function mostrarAviso() {
    aviso = document.createElement('section');
    aviso.className = 'cookies';
    aviso.setAttribute('aria-label', 'Aviso de cookies');
    aviso.innerHTML = `
      <p>
        <strong>Podemos contar sua visita?</strong>
        Usamos cookies do Google para saber o que é mais visto no site.
        <a href="${PRIVACIDADE}">Saiba mais</a>
      </p>
      <div class="cookies__acoes">
        <button type="button" data-valor="nao">Recusar</button>
        <button type="button" data-valor="sim">Aceitar</button>
      </div>`;
    aviso.addEventListener('click', (event) => {
      const botao = event.target.closest('[data-valor]');
      if (botao) escolher(botao.dataset.valor);
    });
    document.body.appendChild(aviso);
    document.body.classList.add('com-aviso-cookies');
  }

  // Só pergunta depois que a pessoa começa a rolar: na abertura, o aviso
  // tamparia os botões de pedir no celular.
  function esperarRolagem() {
    const rolavel = document.documentElement.scrollHeight - window.innerHeight;
    if (window.scrollY < Math.min(200, rolavel)) return;
    window.removeEventListener('scroll', esperarRolagem);
    if (!escolha) mostrarAviso();
  }

  // Usado pela página de privacidade para mostrar e mudar a escolha.
  window.MAXIMO_VISITAS = { escolha: () => escolha, escolher };

  const naPrivacidade = document.querySelector('[data-cookies]'); // lá já existem os botões
  if (escolha === 'sim') ligar();
  else if (escolha !== 'nao' && !naPrivacidade) {
    window.addEventListener('scroll', esperarRolagem, { passive: true });
    esperarRolagem();
  }
})();
