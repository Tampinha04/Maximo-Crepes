// Pedido online do cardápio: monta o carrinho no site e finaliza no WhatsApp.
(function () {
  const config = window.MAXIMO_PEDIDO;
  if (!config) return;

  const CART_KEY = 'maximo-carrinho';
  const CUSTOMER_KEY = 'maximo-cliente';
  const ENTREGA_NOTA = 'A entrega e a taxa são confirmadas no WhatsApp, conforme o seu endereço.';

  const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const formatMoney = (value) => money.format(value).replace(/ /g, ' ');

  const savedCart = loadJson(CART_KEY, []);
  let cart = Array.isArray(savedCart)
    ? savedCart.filter((item) => item && item.nome && Number(item.qtd) > 0 && Number.isFinite(item.preco))
    : [];
  let customer = migrateCustomer(loadJson(CUSTOMER_KEY, {}));
  let lastFocus = null;
  const products = new Map(); // apelido do produto (ex.: "crepe-do-papai") → produto

  function loadJson(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return value && typeof value === 'object' ? value : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      // Navegação privada ou armazenamento bloqueado: o carrinho segue só na memória.
    }
  }

  // ---------- Endereço no padrão de Brasília ----------

  function tidyAddress(text) {
    return String(text || '')
      .replace(/\s+/g, ' ')
      .replace(/(\s*[,;–-]\s*){2,}/g, ', ')
      .replace(/^[\s,;–-]+|[\s,;–-]+$/g, '');
  }

  // "SQN 306 Bloco B apto 304" → { rua: "SQN 306", bloco: "B", apto: "304" }
  function splitAddress(text) {
    let rest = String(text || '');
    let bloco = '';
    let apto = '';
    rest = rest.replace(/\b(?:bloco\s*|bl\.\s*|bl\s+)([a-z]\d?|\d{1,3}[a-z]?)\b/i, (match, value) => {
      bloco = value.toUpperCase();
      return ', ';
    });
    rest = rest.replace(/\b(?:apartamento|apto\.?|apt\.?|ap\.?)\s*(?:n[º°]\s*)?(\d{1,5}[a-z]?)\b/i, (match, value) => {
      apto = value.toUpperCase();
      return ', ';
    });
    return { rua: tidyAddress(rest), bloco, apto };
  }

  function cleanBloco(value) {
    const bloco = tidyAddress(String(value || '').replace(/^\s*(?:bloco|bl\.?)(?=\s|\d|$)/i, ''));
    return bloco.length <= 3 ? bloco.toUpperCase() : bloco;
  }

  function cleanApto(value) {
    return tidyAddress(String(value || '').replace(/^\s*(?:apartamento|apto\.?|apt\.?|ap\.?)(?=\s|\d|$)/i, '')).toUpperCase();
  }

  // Aceita os dados salvos pela versão antiga do formulário (campo "predio").
  function migrateCustomer(saved) {
    const data = {};
    ['nome', 'entrega', 'cep', 'rua', 'bairro', 'tipoLocal', 'bloco', 'apto', 'numero', 'complemento', 'pagamento', 'troco'].forEach((key) => {
      const value = saved[key];
      data[key] = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
    });
    if (data.tipoLocal !== 'Casa') data.tipoLocal = 'Prédio';

    if (typeof saved.bloco !== 'string' && data.tipoLocal === 'Prédio') {
      const oldPredio = typeof saved.predio === 'string' ? saved.predio.trim() : '';
      const fromRua = splitAddress(data.rua);
      const fromPredio = /^([a-z]\d?|\d{1,2})$/i.test(oldPredio)
        ? { rua: '', bloco: oldPredio.toUpperCase(), apto: '' }
        : splitAddress(oldPredio);
      const fromExtra = splitAddress(data.complemento);
      data.rua = fromRua.rua;
      data.bloco = fromPredio.bloco || fromRua.bloco;
      data.apto = fromExtra.apto || fromPredio.apto || fromRua.apto;
      data.complemento = [fromPredio.rua, fromExtra.apto ? fromExtra.rua : data.complemento].filter(Boolean).join(', ');
      data.numero = ''; // era obrigatório antes; para prédio não é mais usado
    }
    return data;
  }

  // ---------- Medição (Google Analytics) ----------
  // Só produtos e valores. Nunca envie nome, endereço, observação ou texto do pedido.
  function track(eventName, items) {
    if (typeof window.gtag !== 'function') return;
    window.gtag('event', eventName, {
      currency: 'BRL',
      value: items.reduce((sum, item) => sum + itemTotal(item), 0),
      items: items.map((item) => ({
        item_name: item.nome,
        item_variant: item.bebida || undefined,
        price: itemTotal(item) / item.qtd,
        quantity: item.qtd,
      })),
    });
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function parsePrice(text) {
    const match = String(text || '').match(/(\d+(?:\.\d{3})*),(\d{2})/);
    return match ? Number(match[1].replace(/\./g, '') + '.' + match[2]) : 0;
  }

  function titleCase(text) {
    const clean = String(text || '').trim();
    if (clean !== clean.toUpperCase()) return clean;
    return clean
      .toLowerCase()
      .replace(/(^|[\s-])(\p{L})/gu, (match, sep, letter) => sep + letter.toUpperCase())
      .replace(/\s(C\/|Com|E|De|Da|Do)\s/g, (match) => match.toLowerCase());
  }

  // "Morango c/ Chocolate" → "morango-com-chocolate"
  function slugify(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/\bc\s*\/\s*/g, 'com ')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  function itemTotal(item) {
    const extras = (item.adicionais || []).reduce((sum, add) => sum + add.preco, 0);
    return (item.preco + extras) * item.qtd;
  }

  function cartCount() {
    return cart.reduce((sum, item) => sum + item.qtd, 0);
  }

  function cartTotal() {
    return cart.reduce((sum, item) => sum + itemTotal(item), 0);
  }

  // ---------- Estrutura fixa: botão do carrinho, janela do item e gaveta ----------

  document.body.insertAdjacentHTML(
    'beforeend',
    `
    <button type="button" class="pedido-fab" hidden aria-label="Abrir carrinho">
      <span class="pedido-fab__icon"><i class="fa-solid fa-bag-shopping" aria-hidden="true"></i>
        <span class="pedido-fab__count">0</span></span>
      <span class="pedido-fab__text"><small>Ver pedido</small><strong class="pedido-fab__total">R$ 0,00</strong></span>
    </button>

    <div class="pedido-layer" data-layer="item" hidden>
      <div class="pedido-backdrop" data-close></div>
      <section class="pedido-sheet pedido-sheet--item" role="dialog" aria-modal="true" aria-labelledby="pedido-item-title">
        <button type="button" class="pedido-close" data-close aria-label="Fechar"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
        <div class="pedido-sheet__scroll" data-item-content></div>
        <footer class="pedido-sheet__footer" data-item-footer></footer>
      </section>
    </div>

    <div class="pedido-layer" data-layer="cart" hidden>
      <div class="pedido-backdrop" data-close></div>
      <section class="pedido-sheet pedido-sheet--cart" role="dialog" aria-modal="true" aria-labelledby="pedido-cart-title">
        <header class="pedido-cart__header">
          <h2 id="pedido-cart-title">Seu pedido</h2>
          <button type="button" class="pedido-close" data-close aria-label="Fechar"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
        </header>
        <div class="pedido-sheet__scroll" data-cart-content></div>
        <footer class="pedido-sheet__footer" data-cart-footer></footer>
      </section>
    </div>
  `
  );

  const fab = document.querySelector('.pedido-fab');
  const itemLayer = document.querySelector('[data-layer="item"]');
  const cartLayer = document.querySelector('[data-layer="cart"]');
  const itemContent = itemLayer.querySelector('[data-item-content]');
  const itemFooter = itemLayer.querySelector('[data-item-footer]');
  const cartContent = cartLayer.querySelector('[data-cart-content]');
  const cartFooter = cartLayer.querySelector('[data-cart-footer]');

  function openLayer(layer) {
    if (!document.querySelector('.pedido-layer:not([hidden])')) {
      lastFocus = document.activeElement;
    }
    layer.hidden = false;
    layer.querySelectorAll('.pedido-sheet__scroll').forEach((scroller) => {
      scroller.scrollTop = 0;
    });
    document.body.classList.add('pedido-lock');
    requestAnimationFrame(() => {
      layer.classList.add('is-open');
      const focusTarget = layer.querySelector('.pedido-close');
      if (focusTarget) focusTarget.focus({ preventScroll: true });
    });
  }

  function closeLayer(layer) {
    layer.classList.remove('is-open');
    layer.hidden = true;
    if (!document.querySelector('.pedido-layer:not([hidden])')) {
      document.body.classList.remove('pedido-lock');
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus({ preventScroll: true });
    }
  }

  [itemLayer, cartLayer].forEach((layer) => {
    layer.addEventListener('click', (event) => {
      if (event.target.closest('[data-close]')) closeLayer(layer);
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const open = [itemLayer, cartLayer].filter((layer) => !layer.hidden);
    if (open.length) closeLayer(open[open.length - 1]);
  });

  // ---------- Lanches: botão "Adicionar" em cada card ----------

  function enhanceMenuCards() {
    document.querySelectorAll('#menu-principal .menu-category').forEach((section) => {
      if (section.id === 'bebidas') return;

      section.querySelectorAll('.menu-card').forEach((card) => {
        const titleEl = card.querySelector('.menu-card__title');
        const priceEl = card.querySelector('.menu-card__price');
        const footer = card.querySelector('.menu-card__footer');
        if (!titleEl || !priceEl || !footer || card.querySelector('.menu-card__add')) return;

        const media = card.querySelector('.menu-card__media');
        const img = media ? media.querySelector('img') : null;
        const product = {
          nome: titleCase(titleEl.textContent),
          descricao: (card.querySelector('.menu-card__description') || {}).textContent || '',
          preco: parsePrice(priceEl.textContent),
          imagem: img ? img.getAttribute('src') : '',
          semFoto: !img || media.classList.contains('menu-card__media--arte'),
          secao: section.id,
          secaoNome: (section.querySelector('.menu-category__header h2') || {}).textContent || '',
        };

        products.set(slugify(product.nome), product);

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'menu-card__add';
        button.innerHTML = '<i class="fa-solid fa-plus" aria-hidden="true"></i> Adicionar';
        button.setAttribute('aria-label', 'Adicionar ' + product.nome + ' ao pedido');
        footer.appendChild(button);

        // O cartão inteiro abre o produto; o clique no botão também chega aqui.
        card.addEventListener('click', () => {
          button.focus({ preventScroll: true });
          openProduct(product);
        });
      });
    });
  }

  // Foto para miniaturas: a arte "tentamos tirar foto" não dá para ler pequena.
  function thumb(product) {
    if (!product.semFoto) return product.imagem;
    return 'images/' + (product.secao.startsWith('hamburgueres') ? 'burger' : 'crepe') + '-icon.svg';
  }

  function lineImage(item) {
    const product = item.tipo === 'lanche' && products.get(slugify(item.nome));
    return product ? thumb(product) : item.imagem;
  }

  // ---------- Mais pedidos ----------

  function renderTopProducts() {
    const section = document.querySelector('#mais-pedidos');
    if (!section) return;
    const list = section.querySelector('.menu-top__lista');
    const top = (config.maisPedidos || []).map((name) => products.get(slugify(name))).filter(Boolean);
    if (!top.length) return;

    list.innerHTML = top
      .map(
        (product) => `
        <li><button type="button" class="top-card" data-produto="${slugify(product.nome)}">
          <span class="top-card__foto${product.semFoto ? ' top-card__foto--icone' : ''}"><img src="${escapeHtml(thumb(product))}" alt="" loading="lazy" decoding="async" /></span>
          <strong>${escapeHtml(product.nome)}</strong>
          <span class="top-card__pe">${formatMoney(product.preco)}<span class="top-card__mais" aria-hidden="true"><i class="fa-solid fa-plus"></i></span></span>
        </button></li>`
      )
      .join('');
    list.addEventListener('click', (event) => {
      const card = event.target.closest('[data-produto]');
      if (card) openProduct(products.get(card.dataset.produto));
    });
    section.hidden = false;

    // Setas do computador
    const arrows = Array.from(section.querySelectorAll('[data-mover]'));
    const refreshArrows = () => {
      arrows[0].disabled = list.scrollLeft < 4;
      arrows[1].disabled = list.scrollLeft > list.scrollWidth - list.clientWidth - 4;
    };
    arrows.forEach((arrow) =>
      arrow.addEventListener('click', () =>
        list.scrollBy({ left: Number(arrow.dataset.mover) * list.clientWidth * 0.8, behavior: 'smooth' })
      )
    );
    list.addEventListener('scroll', refreshArrows, { passive: true });
    window.addEventListener('resize', refreshArrows);
    refreshArrows();
  }

  function openProduct(product) {
    const categoryIds = config.adicionaisPorSecao[product.secao] || [];
    let qtd = 1;

    const categoriesHtml = categoryIds
      .map((id) => {
        const cat = config.adicionais[id];
        if (!cat) return '';
        const options = cat.opcoes
          .map(
            (option, index) => `
            <label class="pedido-option">
              <input type="checkbox" data-add="${escapeHtml(id)}" value="${escapeHtml(option)}" />
              <span class="pedido-option__box" aria-hidden="true"><i class="fa-solid fa-check"></i></span>
              <span class="pedido-option__name">${escapeHtml(option)}</span>
              <span class="pedido-option__price">+ ${formatMoney(cat.preco)}</span>
            </label>`
          )
          .join('');

        return `
          <div class="pedido-acc" data-acc="${escapeHtml(id)}">
            <button type="button" class="pedido-acc__head" aria-expanded="false" aria-controls="pedido-acc-${escapeHtml(id)}">
              <span class="pedido-acc__name">${escapeHtml(cat.nome)}</span>
              <span class="pedido-acc__meta">${formatMoney(cat.preco)} cada</span>
              <span class="pedido-acc__badge" hidden>0</span>
              <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
            </button>
            <div class="pedido-acc__body" id="pedido-acc-${escapeHtml(id)}" hidden>${options}</div>
          </div>`;
      })
      .join('');

    itemContent.innerHTML = `
      ${product.imagem ? `<figure class="pedido-item__media"><img src="${escapeHtml(product.imagem)}" alt="" /></figure>` : ''}
      <div class="pedido-item__intro">
        <span class="pedido-item__section">${escapeHtml(product.secaoNome)}</span>
        <h2 id="pedido-item-title">${escapeHtml(product.nome)}</h2>
        <p>${escapeHtml(product.descricao)}</p>
        <strong class="pedido-item__price">${formatMoney(product.preco)}</strong>
      </div>
      ${
        categoriesHtml
          ? `<div class="pedido-block">
              <div class="pedido-block__title">
                <h3>Adicionais</h3>
                <span>Opcional</span>
              </div>
              <p class="pedido-hint"><i class="fa-solid fa-circle-info" aria-hidden="true"></i> ${escapeHtml(config.avisoAdicionais)}</p>
              ${categoriesHtml}
            </div>`
          : ''
      }
      <div class="pedido-block">
        <div class="pedido-block__title"><h3>Alguma observação?</h3><span>Opcional</span></div>
        <textarea class="pedido-textarea" data-obs rows="2" maxlength="200" placeholder="Ex.: sem tomate, trocar milho por azeitona..."></textarea>
      </div>
    `;

    itemFooter.innerHTML = `
      <div class="pedido-qty" role="group" aria-label="Quantidade">
        <button type="button" data-qty="-1" aria-label="Diminuir quantidade"><i class="fa-solid fa-minus" aria-hidden="true"></i></button>
        <output data-qty-value>1</output>
        <button type="button" data-qty="1" aria-label="Aumentar quantidade"><i class="fa-solid fa-plus" aria-hidden="true"></i></button>
      </div>
      <button type="button" class="pedido-primary" data-confirm>
        <span>Adicionar</span><strong data-item-total>${formatMoney(product.preco)}</strong>
      </button>
    `;

    function currentAdicionais() {
      return Array.from(itemContent.querySelectorAll('input[data-add]:checked')).map((input) => {
        const cat = config.adicionais[input.dataset.add];
        return { categoria: cat.nome, nome: input.value, preco: cat.preco };
      });
    }

    function refresh() {
      const adicionais = currentAdicionais();
      const unit = product.preco + adicionais.reduce((sum, add) => sum + add.preco, 0);
      itemFooter.querySelector('[data-item-total]').textContent = formatMoney(unit * qtd);
      itemFooter.querySelector('[data-qty-value]').textContent = qtd;
      itemFooter.querySelector('[data-qty="-1"]').disabled = qtd <= 1;

      itemContent.querySelectorAll('[data-acc]').forEach((acc) => {
        const count = acc.querySelectorAll('input:checked').length;
        const badge = acc.querySelector('.pedido-acc__badge');
        badge.hidden = count === 0;
        badge.textContent = count;
      });
    }

    itemContent.onclick = (event) => {
      const head = event.target.closest('.pedido-acc__head');
      if (!head) return;
      const body = head.nextElementSibling;
      const expanded = head.getAttribute('aria-expanded') === 'true';
      head.setAttribute('aria-expanded', String(!expanded));
      head.parentElement.classList.toggle('is-open', !expanded);
      body.hidden = expanded;
    };
    itemContent.onchange = refresh;

    itemFooter.onclick = (event) => {
      const qtyButton = event.target.closest('[data-qty]');
      if (qtyButton) {
        qtd = Math.max(1, Math.min(50, qtd + Number(qtyButton.dataset.qty)));
        refresh();
        return;
      }

      if (event.target.closest('[data-confirm]')) {
        addToCart({
          tipo: 'lanche',
          nome: product.nome,
          preco: product.preco,
          imagem: product.imagem,
          adicionais: currentAdicionais(),
          obs: itemContent.querySelector('[data-obs]').value.trim(),
          qtd,
        });
        closeLayer(itemLayer);
      }
    };

    refresh();
    itemContent.scrollTop = 0;
    openLayer(itemLayer);
  }

  // ---------- Bebidas: tamanho → bebida disponível ----------

  function renderDrinkSection() {
    const grid = document.querySelector('[data-bebidas-grid]');
    if (!grid) return;

    grid.innerHTML = config.bebidas
      .map(
        (size) => `
        <article class="menu-card" data-drink="${escapeHtml(size.id)}"
          data-busca="${escapeHtml('bebida refrigerante ' + size.opcoes.map((option) => option.nome).join(' '))}">
          <figure class="menu-card__media menu-card__media--drink">
            ${
              size.imagem
                ? `<img src="${escapeHtml(size.imagem)}" alt="Bebida tamanho ${escapeHtml(size.nome)}" loading="lazy" decoding="async" />`
                : '<span class="menu-card__drink-icon" aria-hidden="true"><i class="fa-solid fa-glass-water"></i></span>'
            }
          </figure>
          <div class="menu-card__body">
            <header class="menu-card__header">
              <h3 class="menu-card__title">${escapeHtml(size.nome)}</h3>
            </header>
            <p class="menu-card__description">${escapeHtml(size.detalhe)}</p>
            <div class="menu-card__footer">
              <span class="menu-card__price">${formatMoney(size.preco)}</span>
              <button type="button" class="menu-card__add" aria-label="Escolher bebida ${escapeHtml(size.nome)}">
                <i class="fa-solid fa-plus" aria-hidden="true"></i> Escolher
              </button>
            </div>
          </div>
        </article>`
      )
      .join('');

    grid.addEventListener('click', (event) => {
      const card = event.target.closest('[data-drink]');
      if (!card) return;
      card.querySelector('.menu-card__add').focus({ preventScroll: true });
      openDrinks(card.dataset.drink);
    });
  }

  function drinkItem(size, choice, qtd) {
    const ask = choice === config.bebidaPerguntar;
    const option = size.opcoes.find((entry) => entry.nome === choice);
    return {
      tipo: 'bebida',
      nome: 'Bebida ' + size.nome + ' (' + size.detalhe + ')',
      preco: size.preco,
      imagem: (option && option.imagem) || size.imagem,
      bebida: ask ? '' : choice,
      perguntar: ask,
      adicionais: [],
      obs: '',
      qtd,
    };
  }

  function openDrinks(initialSizeId) {
    let size = config.bebidas.find((entry) => entry.id === initialSizeId) || config.bebidas[0];
    let choice = null;
    let qtd = 1;

    function optionsHtml() {
      const list = size.opcoes
        .map(
          (option) => `
          <label class="pedido-option pedido-option--radio">
            <input type="radio" name="pedido-bebida" value="${escapeHtml(option.nome)}" ${choice === option.nome ? 'checked' : ''} />
            <span class="pedido-option__box" aria-hidden="true"></span>
            ${option.imagem ? `<img class="pedido-option__thumb" src="${escapeHtml(option.imagem)}" alt="" loading="lazy" />` : ''}
            <span class="pedido-option__name">${escapeHtml(option.nome)}</span>
          </label>`
        )
        .join('');

      return `
        ${list}
        <label class="pedido-option pedido-option--radio pedido-option--ask">
          <input type="radio" name="pedido-bebida" value="${escapeHtml(config.bebidaPerguntar)}" ${choice === config.bebidaPerguntar ? 'checked' : ''} />
          <span class="pedido-option__box" aria-hidden="true"></span>
          <span class="pedido-option__thumb pedido-option__thumb--icon" aria-hidden="true"><i class="fa-brands fa-whatsapp"></i></span>
          <span class="pedido-option__name">${escapeHtml(config.bebidaPerguntar)}
            <small>A gente confirma no WhatsApp quais sabores de ${escapeHtml(size.nome.toLowerCase())} tem hoje.</small></span>
        </label>`;
    }

    function render() {
      itemContent.innerHTML = `
        <div class="pedido-item__intro pedido-item__intro--drink">
          <span class="pedido-item__section">Bebidas</span>
          <h2 id="pedido-item-title">Escolha sua bebida</h2>
          <p>Primeiro o tamanho, depois a bebida.</p>
        </div>
        <div class="pedido-block">
          <div class="pedido-block__title"><h3>1. Tamanho</h3><span>Obrigatório</span></div>
          <div class="pedido-sizes" role="radiogroup" aria-label="Tamanho da bebida">
            ${config.bebidas
              .map(
                (entry) => `
              <button type="button" role="radio" class="pedido-size${entry.id === size.id ? ' is-active' : ''}"
                aria-checked="${entry.id === size.id}" data-size="${escapeHtml(entry.id)}">
                <strong>${escapeHtml(entry.nome)}</strong>
                <small>${escapeHtml(entry.detalhe)}</small>
                <span>${formatMoney(entry.preco)}</span>
              </button>`
              )
              .join('')}
          </div>
        </div>
        <div class="pedido-block">
          <div class="pedido-block__title"><h3>2. Qual bebida ${escapeHtml(size.nome.toLowerCase())}?</h3><span>Obrigatório</span></div>
          <div class="pedido-drinks" data-drink-options>${optionsHtml()}</div>
        </div>
      `;
    }

    itemFooter.innerHTML = `
      <div class="pedido-qty" role="group" aria-label="Quantidade">
        <button type="button" data-qty="-1" aria-label="Diminuir quantidade"><i class="fa-solid fa-minus" aria-hidden="true"></i></button>
        <output data-qty-value>1</output>
        <button type="button" data-qty="1" aria-label="Aumentar quantidade"><i class="fa-solid fa-plus" aria-hidden="true"></i></button>
      </div>
      <button type="button" class="pedido-primary" data-confirm>
        <span data-confirm-label>Adicionar</span><strong data-item-total></strong>
      </button>
    `;

    function refresh() {
      const confirm = itemFooter.querySelector('[data-confirm]');
      itemFooter.querySelector('[data-item-total]').textContent = formatMoney(size.preco * qtd);
      itemFooter.querySelector('[data-qty-value]').textContent = qtd;
      itemFooter.querySelector('[data-qty="-1"]').disabled = qtd <= 1;
      confirm.disabled = !choice;
      itemFooter.querySelector('[data-confirm-label]').textContent = choice ? 'Adicionar' : 'Escolha a bebida';
    }

    itemContent.onclick = (event) => {
      const sizeButton = event.target.closest('[data-size]');
      if (!sizeButton || sizeButton.dataset.size === size.id) return;
      size = config.bebidas.find((entry) => entry.id === sizeButton.dataset.size);
      choice = size.opcoes.length ? null : config.bebidaPerguntar;
      render();
      refresh();
      const next = itemContent.querySelector('[data-drink-options]');
      if (next) next.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };

    itemContent.onchange = (event) => {
      if (event.target.name === 'pedido-bebida') {
        choice = event.target.value;
        refresh();
      }
    };

    itemFooter.onclick = (event) => {
      const qtyButton = event.target.closest('[data-qty]');
      if (qtyButton) {
        qtd = Math.max(1, Math.min(50, qtd + Number(qtyButton.dataset.qty)));
        refresh();
        return;
      }

      if (event.target.closest('[data-confirm]') && choice) {
        addToCart(drinkItem(size, choice, qtd));
        closeLayer(itemLayer);
      }
    };

    if (!size.opcoes.length) choice = config.bebidaPerguntar;
    render();
    refresh();
    itemContent.scrollTop = 0;
    openLayer(itemLayer);
  }

  // ---------- Carrinho ----------

  function signature(item) {
    return JSON.stringify([item.tipo, item.nome, item.bebida, item.perguntar, item.obs, item.adicionais]);
  }

  function addToCart(item) {
    const existing = cart.find((entry) => signature(entry) === signature(item));
    if (existing) {
      existing.qtd += item.qtd;
    } else {
      cart.push(item);
    }
    persistCart();
    track('add_to_cart', [item]);
    updateFab(true);
    showToast(item.qtd + 'x ' + (item.bebida || item.nome) + ' no pedido');
  }

  function persistCart() {
    saveJson(CART_KEY, cart);
  }

  function updateFab(bump) {
    const count = cartCount();
    fab.hidden = count === 0;
    document.body.classList.toggle("pedido-has-cart", count > 0);
    fab.querySelector('.pedido-fab__count').textContent = count;
    fab.querySelector('.pedido-fab__total').textContent = formatMoney(cartTotal());
    if (bump) {
      fab.classList.remove('is-bump');
      void fab.offsetWidth;
      fab.classList.add('is-bump');
    }
  }

  let toastTimer = null;
  function showToast(message) {
    let toast = document.querySelector('.pedido-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'pedido-toast';
      toast.setAttribute('role', 'status');
      document.body.appendChild(toast);
    }
    toast.innerHTML = '<i class="fa-solid fa-circle-check" aria-hidden="true"></i> ' + escapeHtml(message);
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2200);
  }

  function describeItem(item) {
    const lines = [];
    if (item.tipo === 'bebida') {
      lines.push(item.perguntar ? 'Quais bebidas tem disponíveis nesse tamanho?' : item.bebida);
    }
    (item.adicionais || []).forEach((add) => lines.push('+ ' + add.nome + ' (' + add.categoria + ')'));
    if (item.obs) lines.push('Obs.: ' + item.obs);
    return lines;
  }

  // Só sugere o que falta: bebida se não tem bebida, doce se não tem doce.
  function suggestions() {
    const names = config.sugestoes || {};
    const list = [];
    if (!cart.some((item) => item.tipo === 'bebida')) {
      (names.bebidas || []).forEach((name) => {
        const size = config.bebidas.find((entry) => entry.opcoes.some((option) => option.nome === name));
        if (size) list.push({ nome: name, foto: drinkItem(size, name, 1).imagem, item: drinkItem(size, name, 1), bebida: true });
      });
    }
    const isSweet = (item) => (products.get(slugify(item.nome)) || {}).secao === 'crepes-doces';
    if (!cart.some(isSweet)) {
      (names.doces || []).forEach((name) => {
        const product = products.get(slugify(name));
        if (!product) return;
        const item = { tipo: 'lanche', nome: product.nome, preco: product.preco, imagem: product.imagem, adicionais: [], obs: '', qtd: 1 };
        list.push({ nome: product.nome, foto: thumb(product), item, avela: /avelã/i.test(product.descricao) });
      });
    }
    return list;
  }

  function suggestionsHtml() {
    const list = suggestions();
    if (!list.length) return '';
    const drink = list.some((entry) => entry.bebida);
    const sweet = list.some((entry) => !entry.bebida);
    const title = drink && sweet ? 'Vai uma bebida ou um doce?' : drink ? 'Vai uma bebida?' : 'Que tal um doce para fechar?';
    return `
      <section class="pedido-sugestoes" aria-label="Sugestões">
        <h3>${title}</h3>
        <ul>
          ${list
            .map(
              (entry) => `
            <li><button type="button" data-sugestao="${escapeHtml(entry.nome)}" aria-label="Adicionar ${escapeHtml(entry.nome)}${entry.avela ? ', com creme de avelã' : ''}, ${formatMoney(entry.item.preco)}">
              <img src="${escapeHtml(entry.foto)}" alt="" class="${entry.bebida ? 'is-bebida' : ''}" />
              <span><strong>${escapeHtml(entry.nome)}</strong>${entry.avela ? '<small>com creme de avelã</small>' : ''}${formatMoney(entry.item.preco)}</span>
              <i class="fa-solid fa-plus" aria-hidden="true"></i>
            </button></li>`
            )
            .join('')}
        </ul>
      </section>`;
  }

  function renderCart() {
    if (!cart.length) {
      cartContent.innerHTML = `
        <div class="pedido-empty">
          <i class="fa-solid fa-bag-shopping" aria-hidden="true"></i>
          <strong>Seu pedido está vazio</strong>
          <p>Escolha um crepe, hambúrguer ou bebida para começar.</p>
          <button type="button" class="pedido-secondary" data-close>Ver cardápio</button>
        </div>`;
      cartFooter.innerHTML = '';
      cartFooter.hidden = true;
      return;
    }

    const payments = config.pagamentos
      .map((option) => `<option value="${escapeHtml(option)}" ${customer.pagamento === option ? 'selected' : ''}>${escapeHtml(option)}</option>`)
      .join('');
    const delivery = customer.entrega !== 'Retirada';
    const predio = customer.tipoLocal !== 'Casa';

    cartContent.innerHTML = `
      <ul class="pedido-list">
        ${cart
          .map(
            (item, index) => `
          <li class="pedido-line">
            ${item.imagem ? `<img class="pedido-line__thumb" src="${escapeHtml(lineImage(item))}" alt="" />` : '<span class="pedido-line__thumb pedido-line__thumb--icon"><i class="fa-solid fa-glass-water" aria-hidden="true"></i></span>'}
            <div class="pedido-line__info">
              <strong>${escapeHtml(item.nome)}</strong>
              ${describeItem(item).map((line) => `<small>${escapeHtml(line)}</small>`).join('')}
              <div class="pedido-line__row">
                <div class="pedido-qty pedido-qty--small" role="group" aria-label="Quantidade de ${escapeHtml(item.nome)}">
                  <button type="button" data-line-qty="-1" data-index="${index}" aria-label="${item.qtd === 1 ? 'Remover' : 'Diminuir'}">
                    <i class="fa-solid ${item.qtd === 1 ? 'fa-trash-can' : 'fa-minus'}" aria-hidden="true"></i></button>
                  <output>${item.qtd}</output>
                  <button type="button" data-line-qty="1" data-index="${index}" aria-label="Aumentar"><i class="fa-solid fa-plus" aria-hidden="true"></i></button>
                </div>
                <span class="pedido-line__price">${formatMoney(itemTotal(item))}</span>
              </div>
            </div>
          </li>`
          )
          .join('')}
      </ul>

      ${suggestionsHtml()}

      <form class="pedido-form" novalidate>
        <h3>Seus dados</h3>
        <label class="pedido-field">
          <span>Nome</span>
          <input type="text" name="nome" autocomplete="name" required value="${escapeHtml(customer.nome || '')}" placeholder="Como devemos te chamar?" />
        </label>

        <fieldset class="pedido-toggle">
          <legend>Como você quer receber?</legend>
          <label><input type="radio" name="entrega" value="Entrega" ${delivery ? 'checked' : ''} />
            <span><i class="fa-solid fa-motorcycle" aria-hidden="true"></i> Entrega</span></label>
          <label><input type="radio" name="entrega" value="Retirada" ${delivery ? '' : 'checked'} />
            <span><i class="fa-solid fa-store" aria-hidden="true"></i> Retirar no quiosque</span></label>
        </fieldset>

        <div class="pedido-address" ${delivery ? '' : 'hidden'}>
          <fieldset class="pedido-toggle">
            <legend>É prédio ou casa?</legend>
            <label><input type="radio" name="tipo_local" value="Prédio" ${predio ? 'checked' : ''} />
              <span><i class="fa-solid fa-building" aria-hidden="true"></i> Prédio</span></label>
            <label><input type="radio" name="tipo_local" value="Casa" ${predio ? '' : 'checked'} />
              <span><i class="fa-solid fa-house" aria-hidden="true"></i> Casa</span></label>
          </fieldset>

          <label class="pedido-field">
            <span>CEP <em>(opcional, ajuda a preencher)</em></span>
            <input type="text" name="cep" inputmode="numeric" maxlength="9" autocomplete="postal-code"
              value="${escapeHtml(customer.cep)}" placeholder="00000-000" />
            <small class="pedido-cep__status" data-cep-status hidden></small>
          </label>

          <label class="pedido-field">
            <span>Quadra ou endereço</span>
            <input type="text" name="rua" autocomplete="address-line1" value="${escapeHtml(customer.rua)}" placeholder="${ruaPlaceholder(predio)}" />
          </label>

          <div class="pedido-grid pedido-grid--predio" data-predio ${predio ? '' : 'hidden'}>
            <label class="pedido-field">
              <span>Bloco</span>
              <input type="text" name="bloco" autocomplete="off" autocapitalize="characters" value="${escapeHtml(customer.bloco)}" placeholder="Ex.: B" />
            </label>
            <label class="pedido-field">
              <span>Apartamento</span>
              <input type="text" name="apto" inputmode="numeric" autocomplete="off" value="${escapeHtml(customer.apto)}" placeholder="Ex.: 304" />
            </label>
          </div>

          <label class="pedido-field" data-casa ${predio ? 'hidden' : ''}>
            <span>Número ou lote</span>
            <input type="text" name="numero" autocomplete="off" value="${escapeHtml(customer.numero)}" placeholder="Ex.: 12" />
          </label>

          <label class="pedido-field">
            <span>Bairro <em>(opcional)</em></span>
            <input type="text" name="bairro" value="${escapeHtml(customer.bairro)}" placeholder="Ex.: Asa Norte" />
          </label>

          <label class="pedido-field">
            <span>Complemento ou referência <em>(opcional)</em></span>
            <input type="text" name="complemento" value="${escapeHtml(customer.complemento)}" placeholder="Ex.: deixar na portaria" />
          </label>
        </div>

        <label class="pedido-field">
          <span>Forma de pagamento</span>
          <select name="pagamento" required>
            <option value="">Selecione</option>
            ${payments}
          </select>
        </label>

        <label class="pedido-field pedido-change" ${customer.pagamento === 'Dinheiro' ? '' : 'hidden'}>
          <span>Troco para quanto? <em>(opcional)</em></span>
          <input type="text" name="troco" inputmode="decimal" value="${escapeHtml(customer.troco || '')}" placeholder="Ex.: 50" />
        </label>

        <p class="pedido-error" role="alert" hidden></p>
      </form>
    `;

    const aberto = isOpen();
    cartFooter.hidden = false;
    cartFooter.innerHTML = `
      <div class="pedido-summary">
        <span>Total dos itens</span>
        <strong>${formatMoney(cartTotal())}</strong>
      </div>
      <p class="pedido-summary__note">${delivery ? ENTREGA_NOTA : 'Retirada na SQN 306, Asa Norte.'}</p>
      ${statusLine()}
      <button type="button" class="pedido-primary pedido-primary--whatsapp${aberto ? '' : ' is-closed'}" data-send>
        <i class="fa-brands fa-whatsapp" aria-hidden="true"></i><span>Finalizar no WhatsApp</span>
      </button>
    `;
  }

  function ruaPlaceholder(predio) {
    return predio ? 'Ex.: SQN 306' : 'Ex.: SHIGN 707 Bloco F';
  }

  // ---------- Horário de funcionamento ----------

  function isOpen() {
    return !window.MaximoHorario || window.MaximoHorario.estaAberto();
  }

  function statusLine() {
    if (!window.MaximoHorario) return '';
    const aberto = window.MaximoHorario.estaAberto();
    return `<p class="pedido-status${aberto ? '' : ' pedido-status--closed'}">
      <i class="fa-solid fa-${aberto ? 'circle-check' : 'clock'}" aria-hidden="true"></i>
      ${escapeHtml(window.MaximoHorario.textoStatus())}
    </p>`;
  }

  let countdownTimer = null;

  function showClosed() {
    const horario = window.MaximoHorario;
    const { titulo, texto } = horario.mensagemFechada();

    cartContent.innerHTML = `
      <div class="pedido-empty pedido-empty--closed">
        <i class="fa-solid fa-utensils" aria-hidden="true"></i>
        <strong>${escapeHtml(titulo)}</strong>
        <p>${escapeHtml(texto)}</p>
        <div class="pedido-countdown">
          <span>Abrimos ${escapeHtml(horario.quandoAbreTexto())}</span>
          <strong data-countdown>${escapeHtml(horario.tempoTexto(horario.faltaParaAbrir()))}</strong>
        </div>
        <p class="pedido-countdown__note">
          ${escapeHtml(horario.textoHorario())}.<br />
          Seu pedido fica guardado aqui até lá.
        </p>
      </div>`;
    cartFooter.innerHTML = `
      <button type="button" class="pedido-secondary" data-back-to-cart>Voltar para o meu pedido</button>
    `;

    clearInterval(countdownTimer);
    countdownTimer = setInterval(() => {
      const value = cartContent.querySelector('[data-countdown]');
      if (!value) {
        clearInterval(countdownTimer);
        return;
      }
      if (horario.estaAberto()) {
        clearInterval(countdownTimer);
        renderCart();
        showToast('Abrimos agora! Pode finalizar seu pedido.');
        return;
      }
      value.textContent = horario.tempoTexto(horario.faltaParaAbrir());
    }, 30000);
  }

  function readCustomer() {
    const form = cartContent.querySelector('.pedido-form');
    if (!form) return customer;
    const data = new FormData(form);
    const text = (name) => String(data.get(name) || '').trim();
    customer = {
      nome: text('nome'),
      entrega: data.get('entrega') || 'Entrega',
      cep: text('cep'),
      rua: text('rua'),
      bairro: text('bairro'),
      tipoLocal: data.get('tipo_local') || 'Prédio',
      bloco: text('bloco'),
      apto: text('apto'),
      numero: text('numero'),
      complemento: text('complemento'),
      pagamento: data.get('pagamento') || '',
      troco: text('troco'),
    };
    saveJson(CUSTOMER_KEY, customer);
    return customer;
  }

  cartContent.addEventListener('click', (event) => {
    const button = event.target.closest('[data-sugestao]');
    if (!button) return;
    const chosen = suggestions().find((entry) => entry.nome === button.dataset.sugestao);
    if (!chosen) return;
    readCustomer();
    addToCart(chosen.item);
    renderCart();
    const next = cartContent.querySelector('[data-sugestao]') || cartLayer.querySelector('.pedido-close');
    next.focus({ preventScroll: true });
  });

  cartContent.addEventListener('click', (event) => {
    const qtyButton = event.target.closest('[data-line-qty]');
    if (!qtyButton) return;
    readCustomer();
    const item = cart[Number(qtyButton.dataset.index)];
    if (!item) return;
    item.qtd += Number(qtyButton.dataset.lineQty);
    if (item.qtd <= 0) cart.splice(cart.indexOf(item), 1);
    persistCart();
    updateFab(false);
    renderCart();
    if (!cart.length) cartContent.querySelector('[data-close]').focus();
  });

  function addressField(name) {
    return cartContent.querySelector('[name="' + name + '"]');
  }

  // Prédio: se o endereço já trouxer bloco ou apto, leva para o campo certo.
  // Casa: devolve o bloco ao endereço ("SHIGN 707 Bloco F" faz parte dele).
  function organizeAddress(tipoMudou) {
    const rua = addressField('rua');
    const bloco = addressField('bloco');
    const apto = addressField('apto');

    if (addressField('tipo_local').form.elements.tipo_local.value === 'Prédio') {
      const parts = splitAddress(rua.value);
      if (parts.bloco || parts.apto) {
        rua.value = parts.rua;
        if (parts.bloco) bloco.value = parts.bloco;
        if (parts.apto) apto.value = parts.apto;
      }
    } else if (tipoMudou && rua.value.trim() && bloco.value.trim()) {
      rua.value = rua.value.trim() + ' ' + blocoText(bloco.value);
      bloco.value = '';
    }
    rua.placeholder = ruaPlaceholder(addressField('tipo_local').form.elements.tipo_local.value === 'Prédio');
  }

  cartContent.addEventListener('change', (event) => {
    if (event.target.name === 'rua') organizeAddress(false);
    if (event.target.name === 'tipo_local') organizeAddress(true);
    const current = readCustomer();
    if (event.target.name === 'entrega') {
      cartContent.querySelector('.pedido-address').hidden = current.entrega === 'Retirada';
      cartFooter.querySelector('.pedido-summary__note').textContent =
        current.entrega === 'Retirada' ? 'Retirada na SQN 306, Asa Norte.' : ENTREGA_NOTA;
    }
    if (event.target.name === 'pagamento') {
      cartContent.querySelector('.pedido-change').hidden = current.pagamento !== 'Dinheiro';
    }
    if (event.target.name === 'tipo_local') {
      cartContent.querySelector('[data-predio]').hidden = current.tipoLocal !== 'Prédio';
      cartContent.querySelector('[data-casa]').hidden = current.tipoLocal !== 'Casa';
    }
  });

  cartContent.addEventListener('input', (event) => {
    if (event.target.name === 'cep') formatCepField(event.target);
    readCustomer();
  });

  // ---------- CEP: formata e busca o endereço (ViaCEP) ----------

  let cepLookup = null;

  function formatCepField(field) {
    const digits = field.value.replace(/\D/g, '').slice(0, 8);
    field.value = digits.length > 5 ? digits.slice(0, 5) + '-' + digits.slice(5) : digits;
    field.classList.remove('is-invalid');

    if (digits.length === 8) {
      if (digits !== cepLookup) findCep(digits);
    } else {
      cepLookup = null;
      setCepStatus('');
    }
  }

  function setCepStatus(message, state) {
    const status = cartContent.querySelector('[data-cep-status]');
    if (!status) return;
    status.textContent = message;
    status.hidden = !message;
    status.className = 'pedido-cep__status' + (state ? ' is-' + state : '');
  }

  async function findCep(digits) {
    cepLookup = digits;
    setCepStatus('Buscando endereço...', 'loading');

    try {
      const response = await fetch('https://viacep.com.br/ws/' + digits + '/json/');
      const data = await response.json();
      if (cepLookup !== digits) return; // o cliente já digitou outro CEP

      if (data.erro) {
        setCepStatus('CEP não encontrado. Pode escrever o endereço à mão.', 'error');
        return;
      }

      const rua = addressField('rua');
      const bairro = addressField('bairro');
      if (rua && data.logradouro) {
        rua.value = data.logradouro;
        organizeAddress(false);
      }
      if (bairro && data.bairro) bairro.value = data.bairro;
      setCepStatus([data.localidade, data.uf].filter(Boolean).join(' - '), 'ok');
      readCustomer();

      // Só pula para o próximo campo se a pessoa ainda estiver no CEP.
      if (document.activeElement === addressField('cep')) {
        const pending = (customer.tipoLocal === 'Casa' ? ['rua', 'numero'] : ['rua', 'bloco', 'apto']).find((name) => !customer[name]);
        if (pending) addressField(pending).focus();
      }
    } catch (error) {
      console.error('Falha ao buscar CEP:', error);
      setCepStatus('Não deu para buscar o CEP agora. Escreva o endereço à mão.', 'error');
    }
  }

  function validate(current) {
    const form = cartContent.querySelector('.pedido-form');
    const error = form.querySelector('.pedido-error');
    const problems = [];
    let firstInvalid = null;

    form.querySelectorAll('.is-invalid').forEach((field) => field.classList.remove('is-invalid'));

    function fail(name, message) {
      const field = form.querySelector('[name="' + name + '"]');
      field.classList.add('is-invalid');
      if (!firstInvalid) firstInvalid = field;
      problems.push(message);
    }

    if (!current.nome) fail('nome', 'seu nome');

    if (current.entrega === 'Entrega') {
      if (!current.rua) fail('rua', 'a quadra ou endereço');
      if (current.tipoLocal === 'Prédio') {
        if (!cleanBloco(current.bloco)) fail('bloco', 'o bloco');
        if (!cleanApto(current.apto)) fail('apto', 'o apartamento');
      } else if (!current.numero) {
        fail('numero', 'o número ou lote');
      }
    }

    if (!current.pagamento) fail('pagamento', 'a forma de pagamento');

    error.hidden = problems.length === 0;
    if (problems.length) {
      error.textContent = 'Falta preencher ' + problems.join(', ').replace(/, ([^,]*)$/, ' e $1') + '.';
      firstInvalid.focus();
    }
    return problems.length === 0;
  }

  // "B" → "Bloco B"; "Torre 2" ou "Edifício X" ficam como a pessoa escreveu.
  function blocoText(value) {
    const bloco = cleanBloco(value);
    return bloco.length <= 3 ? 'Bloco ' + bloco : bloco;
  }

  // Prédio: "SQN 306, Bloco B, Apto 304" | Casa: "SHIGN 707 Bloco F, nº 12"
  function addressText(current) {
    if (current.tipoLocal === 'Prédio') {
      return [splitAddress(current.rua).rua || current.rua, blocoText(current.bloco), 'Apto ' + cleanApto(current.apto)].join(', ');
    }
    return current.rua + ', ' + (/^\d/.test(current.numero) ? 'nº ' : '') + current.numero;
  }

  function buildMessage(current) {
    const lines = ['*Novo pedido pelo site — Máximo Crepes* 🥞', ''];

    cart.forEach((item) => {
      lines.push('*' + item.qtd + 'x ' + item.nome + '* — ' + formatMoney(itemTotal(item)));
      describeItem(item).forEach((detail) => lines.push('   ' + detail));
      lines.push('');
    });

    lines.push('*Total dos itens: ' + formatMoney(cartTotal()) + '*');
    if (current.entrega === 'Entrega') lines.push('_Taxa de entrega a confirmar_');
    lines.push('');
    lines.push('*Nome:* ' + current.nome);

    if (current.entrega === 'Entrega') {
      lines.push('*Entrega:* ' + addressText(current));
      if (current.bairro) lines.push('*Bairro:* ' + current.bairro);
      if (current.cep.replace(/\D/g, '').length === 8) lines.push('*CEP:* ' + current.cep);
      lines.push('*Local:* ' + current.tipoLocal);
      if (current.complemento) lines.push('*Complemento/referência:* ' + current.complemento);
    } else {
      lines.push('*Retirada no quiosque* (SQN 306)');
    }

    let payment = current.pagamento;
    if (payment === 'Dinheiro' && current.troco) payment += ' (troco para R$ ' + current.troco.replace(/^R\$\s*/i, '') + ')';
    lines.push('*Pagamento:* ' + payment);

    return lines.join('\n');
  }

  cartFooter.addEventListener('click', (event) => {
    if (!event.target.closest('[data-send]')) return;

    // Fora do horário: mostra a mensagem com a contagem em vez de abrir o WhatsApp.
    if (!isOpen()) {
      readCustomer();
      showClosed();
      cartContent.scrollTop = 0;
      return;
    }

    const current = readCustomer();
    if (!validate(current)) return;

    const url = 'https://api.whatsapp.com/send?phone=' + config.whatsapp + '&text=' + encodeURIComponent(buildMessage(current));
    window.open(url, '_blank', 'noopener');
    track('finalizar_whatsapp', cart);

    cartContent.innerHTML = `
      <div class="pedido-empty pedido-empty--sent">
        <i class="fa-brands fa-whatsapp" aria-hidden="true"></i>
        <strong>Pedido pronto no WhatsApp!</strong>
        <p>É só apertar <b>enviar</b> na conversa. A gente confirma o valor final e o tempo de preparo por lá.</p>
        <button type="button" class="pedido-secondary" data-reopen>O WhatsApp não abriu? Toque aqui</button>
      </div>`;
    // É botão, e não link, de propósito: o Analytics registra o destino dos links
    // externos clicados, e este endereço contém o nome e o endereço do cliente.
    cartContent.querySelector('[data-reopen]').addEventListener('click', () => window.open(url, '_blank', 'noopener'));
    cartFooter.innerHTML = `
      <button type="button" class="pedido-secondary" data-new-order>Esvaziar carrinho e fazer outro pedido</button>
    `;
  });

  cartFooter.addEventListener('click', (event) => {
    if (!event.target.closest('[data-back-to-cart]')) return;
    clearInterval(countdownTimer);
    renderCart();
    cartContent.scrollTop = 0;
  });

  cartFooter.addEventListener('click', (event) => {
    if (!event.target.closest('[data-new-order]')) return;
    cart = [];
    persistCart();
    updateFab(false);
    closeLayer(cartLayer);
  });

  function openCart() {
    renderCart();
    cartContent.scrollTop = 0;
    openLayer(cartLayer);
    track('view_cart', cart);
  }

  fab.addEventListener('click', openCart);

  // Botões "Fazer pedido" do cardápio levam para o início do cardápio.
  document.querySelectorAll('[data-pedido-start]').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (cartCount() > 0) {
        event.preventDefault();
        openCart();
      }
    });
  });

  // Selo "aberto agora / fechado" no topo do cardápio
  function updateHorarioPill() {
    const pill = document.querySelector('[data-horario-pill]');
    if (!pill || !window.MaximoHorario) return;
    const aberto = window.MaximoHorario.estaAberto();
    pill.hidden = false;
    pill.classList.toggle('is-closed', !aberto);
    pill.innerHTML =
      '<i class="fa-solid fa-' + (aberto ? 'circle-check' : 'clock') + '" aria-hidden="true"></i> ' +
      escapeHtml(window.MaximoHorario.textoStatus());
  }

  // Link vindo da home: cardapio.html?pedir=crepe-do-papai abre a janela do produto.
  function openProductFromUrl() {
    const params = new URLSearchParams(window.location.search);
    if (!params.has('pedir')) return;
    const product = products.get(slugify(params.get('pedir')));

    // Tira o "pedir" do endereço para a janela não reabrir ao atualizar a página.
    params.delete('pedir');
    const query = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (query ? '?' + query : '') + window.location.hash);

    if (product) openProduct(product);
  }

  enhanceMenuCards();
  renderTopProducts();
  openProductFromUrl();
  renderDrinkSection();
  updateFab(false);
  updateHorarioPill();
  setInterval(updateHorarioPill, 60000);
})();
