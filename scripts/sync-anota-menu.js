const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const ROOT_DIR = path.resolve(__dirname, "..");
const STORE_SLUG = process.env.ANOTA_STORE_SLUG || "mximo-crepes";
const STORE_REFERER = "https://pedido.anota.ai/";
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36";

const TOKEN_URL = `https://api.anota.ai/noauth/access/get-token/${STORE_SLUG}`;
const MENU_URL =
  "https://api.anota.ai/clientauth/nm-category/menu-merchant?displaySources=DIGITAL_MENU";

const CARDAPIO_PATH = path.join(ROOT_DIR, "src", "cardapio.html");
const INDEX_PATH = path.join(ROOT_DIR, "index.html");
const OUTPUT_DIR = path.join(ROOT_DIR, "src", "images", "cardapio", "anota");
const SNAPSHOT_PATH = path.join(ROOT_DIR, "src", "data", "anota-menu.json");
const REPORT_PATH = path.join(ROOT_DIR, "src", "data", "anota-sync-report.json");

const CARDAPIO_IMAGE_PREFIX = "images/cardapio/anota/";
const INDEX_IMAGE_PREFIX = "src/images/cardapio/anota/";
const DEFAULT_PLACEHOLDER_IMAGE = "https://i.postimg.cc/XrDm7QXs/foto-sem-foto2.png";
const HOME_FEATURED_LIMIT = 4;

// Arte "Tentamos tirar foto..." usada quando o item não tem foto própria.
const NO_PHOTO_IMAGE = "images/cardapio/sem-foto.png";
// Na Anota Aí estes itens usam a foto de outro produto (X-Salada usa a do
// X-Bacon). Tire da lista quando o item ganhar foto própria.
const WRONG_PHOTO_ITEMS = new Set(["x salada"]);
// Uma mesma imagem em vários itens é arte genérica, não foto do prato.
const ART_MIN_ITEMS = 3;

// Nomes que o site escreve diferente da Anota Aí (chaves já normalizadas).
const DISPLAY_TITLES = new Map([
  ["crepe da mamae", "Crepe da Mamãe"],
  ["crepe mamae", "Crepe da Mamãe"],
  ["x burger", "X-Burger"],
  ["classico", "Clássico"],
]);

const SMALL_TITLE_WORDS = new Set([
  "a",
  "ao",
  "as",
  "com",
  "da",
  "das",
  "de",
  "do",
  "dos",
  "e",
  "na",
  "nas",
  "no",
  "nos",
  "o",
  "os",
  "sem",
]);

const TITLE_ALIASES = new Map([
  ["american burger", "american"],
  ["salad burger", "salad"],
  ["caramelizado burger", "caramelizado"],
  ["morango com chocolate", "morango c chocolate"],
  ["banana com chocolate", "banana c chocolate"],
]);

const PLACEHOLDER_IMAGE_PATTERNS = [
  /pedido\.anota\.ai\/assets\/item_no_image/i,
];

const CATEGORY_CONFIG = new Map([
  [
    "crepes tradicionais",
    {
      id: "crepes-salgados",
      heading: "Crepes salgados",
      navLabel: "Crepes salgados",
      description:
        "Receitas clássicas com massa leve e recheios generosos para qualquer momento do dia.",
      homeTag: "Tradicional",
      homeMetaLabel: "Crepe tradicional",
      includeInHome: true,
    },
  ],
  [
    "crepes especiais",
    {
      id: "crepes-especiais",
      heading: "Crepes especiais",
      navLabel: "Crepes especiais",
      description:
        "Combinações exclusivas com borda de queijo e ingredientes selecionados.",
      homeTag: "Especial",
      homeMetaLabel: "Crepe especial",
      includeInHome: true,
    },
  ],
  [
    "crepes vegetarianos",
    {
      id: "crepes-vegetarianos",
      heading: "Crepes vegetarianos",
      navLabel: "Crepes vegetarianos",
      description:
        "Opções leves e cheias de sabor, sem abrir mão da cremosidade.",
      homeTag: "Veggie",
      homeMetaLabel: "Crepe vegetariano",
      includeInHome: true,
    },
  ],
  [
    "crepes doces",
    {
      id: "crepes-doces",
      heading: "Crepes doces",
      navLabel: "Crepes doces",
      description:
        "Combinações doces para fechar o pedido com chave de ouro. O chocolate dos nossos crepes é creme de avelã: se você tem alergia, avise no pedido.",
      homeTag: "Doce",
      homeMetaLabel: "Crepe doce",
      includeInHome: true,
    },
  ],
  [
    "hamburgueres tradicionais",
    {
      id: "hamburgueres-tradicionais",
      heading: "Hambúrgueres tradicionais",
      navLabel: "Hambúrgueres tradicionais",
      description:
        "Lanches práticos e cheios de recheio para acompanhar seu crepe preferido.",
      homeTag: "Burger",
      homeMetaLabel: "Burger tradicional",
      includeInHome: true,
    },
  ],
  [
    "hamburgueres artesanais",
    {
      id: "hamburgueres-artesanais",
      heading: "Hambúrgueres artesanais",
      navLabel: "Hambúrgueres artesanais",
      description:
        "Blends selecionados com 180 g e combinações autorais.",
      homeTag: "Artesanal",
      homeMetaLabel: "Burger artesanal",
      includeInHome: true,
    },
  ],
  [
    "bebidas",
    {
      id: "bebidas",
      heading: "Bebidas",
      navLabel: "Bebidas",
      description:
        "Escolha o tamanho e depois a bebida gelada para acompanhar o seu pedido.",
      homeTag: "Bebida",
      homeMetaLabel: "Bebida gelada",
      includeInHome: false,
    },
  ],
]);

// Destaques da home, na ordem em que aparecem.
const HOME_FEATURED_ORDER = [
  "crepe do papai",
  "bacon supreme",
  "morango com chocolate",
  "maximo burger",
];

const HOME_LABELS = new Map([
  ["crepes tradicionais", "Crepe Salgado Tradicional"],
  ["crepes especiais", "Crepe Salgado Especial"],
  ["crepes vegetarianos", "Crepe Vegetariano"],
  ["crepes doces", "Crepe Doce"],
  ["hamburgueres tradicionais", "Burger Tradicional"],
  ["hamburgueres artesanais", "Burger Artesanal"],
]);

const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function stripTags(value) {
  return String(value || "").replace(/<[^>]+>/g, "");
}

function decodeHtmlEntities(value) {
  return String(value || "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function repairMojibake(value) {
  if (!/[ÃÂ]/.test(value)) {
    return value;
  }

  try {
    const repaired = Buffer.from(value, "latin1").toString("utf8");
    return repaired.includes("\uFFFD") ? value : repaired;
  } catch {
    return value;
  }
}

function cleanText(value) {
  return repairMojibake(decodeHtmlEntities(stripTags(value)))
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeTitle(value) {
  return cleanText(value)
    .replace(/\bc\s*\/\s*/gi, " com ")
    .replace(/\bburguer\b/gi, "burger")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function slugify(value) {
  return normalizeTitle(value).replace(/\s+/g, "-");
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isPlaceholderImage(url) {
  if (!url) {
    return true;
  }

  return PLACEHOLDER_IMAGE_PATTERNS.some((pattern) => pattern.test(url));
}

function extensionFromContentType(contentType) {
  if (!contentType) {
    return ".jpg";
  }

  if (contentType.includes("image/png")) return ".png";
  if (contentType.includes("image/webp")) return ".webp";
  if (contentType.includes("image/avif")) return ".avif";
  if (contentType.includes("image/gif")) return ".gif";
  if (contentType.includes("image/svg+xml")) return ".svg";
  return ".jpg";
}

function resolveProduct(normalizedTitle, itemMap) {
  const candidates = [normalizedTitle];
  const aliased = TITLE_ALIASES.get(normalizedTitle);

  if (aliased) {
    candidates.push(aliased);
  }

  if (normalizedTitle.endsWith(" burger")) {
    candidates.push(normalizedTitle.slice(0, -7).trim());
  }

  for (const candidate of candidates) {
    if (itemMap.has(candidate)) {
      return itemMap.get(candidate);
    }
  }

  return null;
}

function titleCaseToken(token, isFirstToken) {
  if (!token) {
    return token;
  }

  const lower = token.toLowerCase();

  if (SMALL_TITLE_WORDS.has(lower) && !isFirstToken) {
    return lower;
  }

  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function titleCaseUpperText(value) {
  const tokens = String(value || "").split(" ");
  let seenWord = false;

  return tokens
    .map((token) => {
      if (!token) {
        return token;
      }

      const segments = token.split("-").map((segment) => {
        const segmentValue = titleCaseToken(segment, !seenWord);
        if (segmentValue.trim()) {
          seenWord = true;
        }
        return segmentValue;
      });

      return segments.join("-");
    })
    .join(" ");
}

function toDisplayTitle(value) {
  const fixed = DISPLAY_TITLES.get(normalizeTitle(value));
  if (fixed) {
    return fixed;
  }

  // "Frango c/ Bacon" → "Frango com Bacon", "OVO C/ MILHO" → "OVO COM MILHO"
  const cleaned = cleanText(value)
    .replace(/\bC\s*\/\s*/g, "COM ")
    .replace(/\bc\s*\/\s*/g, "com ");
  const letters = cleaned.match(/\p{L}/gu);

  if (!cleaned || !letters || cleaned !== cleaned.toUpperCase()) {
    return cleaned;
  }

  return titleCaseUpperText(cleaned);
}

function formatCurrency(value) {
  const numericValue = Number(value || 0);
  return currencyFormatter.format(Number.isFinite(numericValue) ? numericValue : 0);
}

function replaceOnce(content, pattern, replacement, label) {
  if (!pattern.test(content)) {
    throw new Error(`Trecho não encontrado para atualizar: ${label}`);
  }

  return content.replace(pattern, replacement);
}

// "orégano E borda de queijo" → "orégano e borda de queijo"
// O chocolate dos crepes é creme de avelã: o site avisa por causa de alergia.
function toDisplayDescription(value) {
  return cleanText(value)
    .replace(/(\p{Ll}) E (?=\p{Ll})/gu, "$1 e ")
    .replace(/\bchocolate(?=\.?$)/iu, "creme de avelã");
}

function getImageSource(item, prefix) {
  if (WRONG_PHOTO_ITEMS.has(normalizeTitle(item.title))) {
    return prefix.replace("images/cardapio/anota/", NO_PHOTO_IMAGE);
  }

  if (item.localFileName) {
    return `${prefix}${item.localFileName}`;
  }

  if (item.imageUrl && !isPlaceholderImage(item.imageUrl)) {
    return item.imageUrl;
  }

  return DEFAULT_PLACEHOLDER_IMAGE;
}

async function fetchJson(url, headers) {
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`Falha em ${url}: ${response.status}`);
  }

  return response.json();
}

async function fetchMenuData() {
  const baseHeaders = {
    Accept: "application/json",
    Referer: STORE_REFERER,
    "User-Agent": USER_AGENT,
  };

  const tokenPayload = await fetchJson(TOKEN_URL, baseHeaders);
  if (!tokenPayload.token) {
    throw new Error("Token da Anota AI não encontrado.");
  }

  return fetchJson(MENU_URL, {
    ...baseHeaders,
    Authorization: tokenPayload.token,
  });
}

function buildSnapshot(menuPayload) {
  const categories = menuPayload.data.menu.menu.map((category) => ({
    title: cleanText(category.title),
    items: category.itens.map((item) => ({
      title: cleanText(item.title),
      description: cleanText(item.description),
      price: Number(item.price_base ?? item.price ?? 0),
      image: item.image || "",
      isPlaceholder: isPlaceholderImage(item.image),
    })),
  }));

  return {
    generatedAt: new Date().toISOString(),
    storeSlug: STORE_SLUG,
    storeName: cleanText(menuPayload.data.establishment.page.name),
    categories,
  };
}

async function prepareOutputDirectories() {
  await fs.rm(OUTPUT_DIR, { recursive: true, force: true });
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  await fs.mkdir(path.dirname(SNAPSHOT_PATH), { recursive: true });
}

async function downloadImage(url, fileBaseName) {
  const response = await fetch(url, {
    headers: {
      Referer: STORE_REFERER,
      "User-Agent": USER_AGENT,
    },
  });

  if (!response.ok) {
    throw new Error(`Falha ao baixar imagem ${url}: ${response.status}`);
  }

  const extension = extensionFromContentType(
    response.headers.get("content-type") || ""
  );
  const fileName = `${fileBaseName}${extension}`;
  const filePath = path.join(OUTPUT_DIR, fileName);
  const buffer = Buffer.from(await response.arrayBuffer());

  await fs.writeFile(filePath, buffer);
  return fileName;
}

async function hashImage(fileName) {
  const buffer = await fs.readFile(path.join(OUTPUT_DIR, fileName));
  return crypto.createHash("md5").update(buffer).digest("hex");
}

async function buildItemMap(menuPayload) {
  const itemMap = new Map();

  for (const category of menuPayload.data.menu.menu) {
    for (const item of category.itens) {
      const normalizedTitle = normalizeTitle(item.title);
      const current = itemMap.get(normalizedTitle);

      if (!current || (!current.imageUrl && item.image)) {
        itemMap.set(normalizedTitle, {
          title: cleanText(item.title),
          normalizedTitle,
          categoryTitle: cleanText(category.title),
          description: cleanText(item.description),
          price: Number(item.price_base ?? item.price ?? 0),
          imageUrl: item.image || "",
          localFileName: null,
        });
      }
    }
  }

  const imageTasks = [];
  for (const item of itemMap.values()) {
    if (!item.imageUrl || isPlaceholderImage(item.imageUrl)) {
      continue;
    }

    imageTasks.push(
      downloadImage(item.imageUrl, slugify(item.title))
        .then((fileName) => {
          item.localFileName = fileName;
          return hashImage(fileName);
        })
        .then((hash) => {
          item.imageHash = hash;
        })
        .catch((error) => {
          console.warn(`Aviso: ${item.title} não foi baixado (${error.message}).`);
        })
    );
  }

  await Promise.all(imageTasks);

  const itemsByHash = new Map();
  for (const { imageHash } of itemMap.values()) {
    if (imageHash) itemsByHash.set(imageHash, (itemsByHash.get(imageHash) || 0) + 1);
  }
  for (const item of itemMap.values()) {
    item.isArt =
      WRONG_PHOTO_ITEMS.has(item.normalizedTitle) ||
      (itemsByHash.get(item.imageHash) || 0) >= ART_MIN_ITEMS;
  }
  return itemMap;
}

function buildMenuCategories(menuPayload, itemMap) {
  const categories = [];

  for (const category of menuPayload.data.menu.menu) {
    if (!Array.isArray(category.itens) || category.itens.length === 0) {
      continue;
    }

    const categoryKey = normalizeTitle(category.title);
    const config = CATEGORY_CONFIG.get(categoryKey) || {
      id: slugify(category.title),
      heading: toDisplayTitle(category.title),
      navLabel: toDisplayTitle(category.title),
      description: "Itens sincronizados diretamente do Anota Aí.",
      homeTag: "Atualizado",
      homeMetaLabel: toDisplayTitle(category.title),
      includeInHome: true,
    };

    // Pula itens repetidos na categoria e itens a R$ 0,00 (ex.: combos que são
    // montados na Anota Aí): no carrinho do site eles sairiam de graça.
    const seenTitles = new Set();
    const uniqueItems = category.itens.filter((item) => {
      const key = normalizeTitle(item.title);
      const price = Number(item.price_base ?? item.price ?? 0);
      if (seenTitles.has(key) || !(price > 0)) return false;
      seenTitles.add(key);
      return true;
    });

    if (uniqueItems.length === 0) {
      continue;
    }

    const items = uniqueItems.map((item) => {
      const normalizedTitle = normalizeTitle(item.title);
      const product = resolveProduct(normalizedTitle, itemMap) || {
        title: cleanText(item.title),
        description: cleanText(item.description),
        price: Number(item.price_base ?? item.price ?? 0),
        imageUrl: item.image || "",
        localFileName: null,
      };

      return {
        title: toDisplayTitle(product.title || item.title),
        description:
          toDisplayDescription(product.description || item.description) ||
          "Descrição disponível no Anota Aí.",
        price: Number(product.price ?? item.price_base ?? item.price ?? 0),
        normalizedTitle,
        categoryKey,
        isArt: Boolean(product.isArt),
        categoryHeading: config.heading,
        homeTag: config.homeTag,
        homeMetaLabel: config.homeMetaLabel,
        includeInHome: config.includeInHome !== false,
        cardapioImageSrc: getImageSource(product, CARDAPIO_IMAGE_PREFIX),
        indexImageSrc: getImageSource(product, INDEX_IMAGE_PREFIX),
      };
    });

    categories.push({
      key: categoryKey,
      id: config.id,
      heading: config.heading,
      navLabel: config.navLabel,
      description: config.description,
      homeTag: config.homeTag,
      homeMetaLabel: config.homeMetaLabel,
      includeInHome: config.includeInHome !== false,
      items,
    });
  }

  return categories;
}

function buildHomeFeaturedItems(menuCategories) {
  const availableItems = menuCategories
    .filter((category) => category.includeInHome)
    .flatMap((category) => category.items);

  const itemMap = new Map(
    availableItems.map((item) => [item.normalizedTitle, item])
  );
  const selectedItems = [];
  const selectedKeys = new Set();

  for (const preferredTitle of HOME_FEATURED_ORDER) {
    const item = resolveProduct(preferredTitle, itemMap);

    if (item && !selectedKeys.has(item.normalizedTitle)) {
      selectedItems.push(item);
      selectedKeys.add(item.normalizedTitle);
    }
  }

  for (const item of availableItems) {
    if (selectedItems.length >= HOME_FEATURED_LIMIT) {
      break;
    }

    if (!selectedKeys.has(item.normalizedTitle)) {
      selectedItems.push(item);
      selectedKeys.add(item.normalizedTitle);
    }
  }

  return selectedItems.slice(0, HOME_FEATURED_LIMIT);
}

function renderCardapioMobileNav(categories) {
  const lines = [
    '          <li class="nav-item"><a href="#cardapio-hero">Topo</a></li>',
    ...categories.map(
      (category) =>
        `          <li class="nav-item"><a href="#${escapeHtml(
          category.id
        )}">${escapeHtml(category.navLabel)}</a></li>`
    ),
    '          <li class="nav-item"><a href="eventos.html">Eventos Goiás</a></li>',
    '          <li class="nav-item"><a href="../index.html#opiniao">Sua opinião</a></li>',
    '          <li class="nav-item"><a href="../index.html#home">Voltar para o site</a></li>',
  ];

  return `<ul id="mobile_nav_list">\n${lines.join("\n")}\n        </ul>`;
}

function renderCardapioTabs(categories) {
  const buttons = categories.map(
    (category, index) =>
      `          <button type="button" class="menu-tab${
        index === 0 ? " active" : ""
      }" data-target="#${escapeHtml(category.id)}">${escapeHtml(
        category.navLabel
      )}</button>`
  );

  return [
    "        <div",
    '          id="menu-tabs-panel"',
    '          class="menu-tabs__panel"',
    '          role="group"',
    '          aria-label="Categorias disponíveis"',
    "        >",
    buttons.join("\n"),
    "        </div>",
  ].join("\n");
}

function renderCardapioItem(item) {
  return [
    '            <article class="menu-card" data-anota-sync="true">',
    `              <figure class="menu-card__media${
      item.isArt ? " menu-card__media--arte" : ""
    }">`,
    `                <img src="${escapeHtml(
      item.cardapioImageSrc
    )}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async" />`,
    "              </figure>",
    '              <div class="menu-card__body">',
    '                <header class="menu-card__header">',
    `                  <h3 class="menu-card__title">${escapeHtml(
      item.title
    )}</h3>`,
    "                </header>",
    `                <p class="menu-card__description">${escapeHtml(
      item.description
    )}</p>`,
    '                <div class="menu-card__footer">',
    `                  <span class="menu-card__price">${escapeHtml(
      formatCurrency(item.price)
    )}</span>`,
    "                </div>",
    "              </div>",
    "            </article>",
  ].join("\n");
}

function renderCardapioSections(categories) {
  const sections = categories.map((category) =>
    [
      `        <section id="${escapeHtml(category.id)}" class="menu-category">`,
      '          <header class="menu-category__header">',
      `            <h2>${escapeHtml(category.heading)}</h2>`,
      `            <p>${escapeHtml(category.description)}</p>`,
      "          </header>",
      // Bebidas são montadas por tamanho pelo pedido.js (pedido-config.js).
      ...(category.id === "bebidas"
        ? ['          <div class="menu-grid" data-bebidas-grid></div>']
        : [
            '          <div class="menu-grid">',
            category.items.map((item) => renderCardapioItem(item)).join("\n"),
            "          </div>",
          ]),
      "        </section>",
    ].join("\n")
  );

  return [
    '      <section id="menu-principal" class="menu-sections">',
    sections.join("\n"),
    "      </section>",
  ].join("\n");
}

function renderHomeDish(item) {
  return [
    '          <article class="dish" data-anota-sync="true">',
    '            <div class="dish-media">',
    `              <span class="dish-category-label">${escapeHtml(
      HOME_LABELS.get(item.categoryKey) || item.categoryHeading
    )}</span>`,
    `              <img src="${escapeHtml(
      item.indexImageSrc
    )}" class="dish-image" alt="${escapeHtml(
      item.title
    )}" loading="lazy" decoding="async" />`,
    "            </div>",
    '            <div class="dish-content">',
    `              <h3 class="dish-title">${escapeHtml(item.title)}</h3>`,
    '              <p class="dish-description">',
    `                ${escapeHtml(item.description)}`,
    "              </p>",
    '              <div class="dish-meta">',
    '                <span class="dish-time">',
    '                  <i class="fa-solid fa-tag" aria-hidden="true"></i>',
    `                  ${escapeHtml(formatCurrency(item.price))}`,
    "                </span>",
    "              </div>",
    `              <a href="src/cardapio.html?pedir=${slugify(
      item.title
    )}" class="dish-action">`,
    '                <i class="fa-solid fa-cart-plus" aria-hidden="true"></i>',
    "                Pedir agora",
    "              </a>",
    "            </div>",
    "          </article>",
  ].join("\n");
}

async function updateCardapioPage(menuCategories) {
  let html = await fs.readFile(CARDAPIO_PATH, "utf8");

  html = replaceOnce(
    html,
    /<ul id="mobile_nav_list">[\s\S]*?<\/ul>/,
    renderCardapioMobileNav(menuCategories),
    "menu mobile do cardápio"
  );

  html = replaceOnce(
    html,
    /<div\s+id="menu-tabs-panel"[\s\S]*?<\/div>/,
    renderCardapioTabs(menuCategories),
    "abas do cardápio"
  );

  html = replaceOnce(
    html,
    /<section id="menu-principal" class="menu-sections">[\s\S]*?<\/section>\s*<\/main>/,
    `${renderCardapioSections(menuCategories)}\n    </main>`,
    "seções principais do cardápio"
  );

  await fs.writeFile(CARDAPIO_PATH, html, "utf8");

  return {
    file: path.relative(ROOT_DIR, CARDAPIO_PATH),
    categories: menuCategories.length,
    items: menuCategories.reduce(
      (total, category) => total + category.items.length,
      0
    ),
  };
}

async function updateIndexPage(menuCategories) {
  const featuredItems = buildHomeFeaturedItems(menuCategories);
  const syncedMenuCount = menuCategories
    .filter((category) => category.includeInHome)
    .reduce((total, category) => total + category.items.length, 0);

  let html = await fs.readFile(INDEX_PATH, "utf8");

  html = replaceOnce(
    html,
    /<div id="dishes" class="menu-dishes">[\s\S]*?<\/div>\s*<div class="menu-footer">/,
    `<div id="dishes" class="menu-dishes">\n\n${featuredItems
      .map((item) => renderHomeDish(item))
      .join("\n\n")}\n        </div>\n\n        <div class="menu-footer">`,
    "vitrine da home"
  );

  await fs.writeFile(INDEX_PATH, html, "utf8");

  return {
    file: path.relative(ROOT_DIR, INDEX_PATH),
    featuredItems: featuredItems.map((item) => item.title),
    syncedMenuCount,
  };
}

async function saveSnapshot(snapshot, report) {
  await fs.writeFile(SNAPSHOT_PATH, JSON.stringify(snapshot, null, 2), "utf8");
  await fs.writeFile(REPORT_PATH, JSON.stringify(report, null, 2), "utf8");
}

async function main() {
  console.log(`Sincronizando cardápio da Anota AI para "${STORE_SLUG}"...`);

  const menuPayload = await fetchMenuData();
  const snapshot = buildSnapshot(menuPayload);

  await prepareOutputDirectories();
  const itemMap = await buildItemMap(menuPayload);
  const menuCategories = buildMenuCategories(menuPayload, itemMap);
  const cardapioReport = await updateCardapioPage(menuCategories);
  const indexReport = await updateIndexPage(menuCategories);

  const downloadedCount = Array.from(itemMap.values()).filter(
    (item) => item.localFileName
  ).length;

  const report = {
    generatedAt: snapshot.generatedAt,
    storeSlug: snapshot.storeSlug,
    storeName: snapshot.storeName,
    downloadedImages: downloadedCount,
    categories: menuCategories.map((category) => ({
      id: category.id,
      title: category.heading,
      items: category.items.length,
    })),
    files: [cardapioReport, indexReport],
  };

  await saveSnapshot(snapshot, report);

  console.log(`Fotos baixadas: ${downloadedCount}`);
  console.log(
    `${cardapioReport.file}: ${cardapioReport.categories} categorias e ${cardapioReport.items} itens sincronizados.`
  );
  console.log(
    `${indexReport.file}: ${indexReport.featuredItems.length} destaques atualizados.`
  );
  console.log("Sincronização concluída.");
}

main().catch((error) => {
  console.error("Falha na sincronização da Anota AI.");
  console.error(error);
  process.exit(1);
});
