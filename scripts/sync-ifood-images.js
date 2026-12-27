const fs = require("fs/promises");
const path = require("path");

// Atualiza apenas as fotos do cardápio usando o catálogo do iFood.
// Diferente do sync da Anota AI, este script NÃO reescreve títulos, descrições
// ou preços: ele só troca o src/alt das imagens dos cards cujo título bate
// com um item do iFood.
//
// O iFood bloqueia requisições automatizadas, então o catálogo é lido de um
// arquivo JSON salvo a partir do navegador (src/data/ifood-catalog.json).

const ROOT_DIR = path.resolve(__dirname, "..");
const CARDAPIO_PATH = path.join(ROOT_DIR, "src", "cardapio.html");
const CATALOG_PATH =
  process.env.IFOOD_CATALOG_PATH ||
  path.join(ROOT_DIR, "src", "data", "ifood-catalog.json");
const OUTPUT_DIR = path.join(ROOT_DIR, "src", "images", "cardapio", "ifood");
const REPORT_PATH = path.join(ROOT_DIR, "src", "data", "ifood-sync-report.json");

const CARDAPIO_IMAGE_PREFIX = "images/cardapio/ifood/";
const IFOOD_IMAGE_BASE =
  "https://static.ifood-static.com.br/image/upload/t_high/pratos/";
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36";

// Títulos do site que têm nome diferente no iFood (chaves já normalizadas).
const TITLE_ALIASES = new Map([
  ["crepe mamae", "crepe da mamae"],
  ["american", "american burger"],
  ["salad", "salad burger"],
  ["caramelizado", "caramelizado burger"],
  ["calabresa e presunto", "calabresa com presunto"],
  ["carne com banana", "carne de sol com banana"],
]);

// No iFood estes itens não têm a foto certa: X-Salada usa a do X-Bacon e
// X-Burger usa o banner "Temos novidade". Mantém a imagem que já está no site.
// Tire da lista quando o item ganhar foto própria no iFood.
const WRONG_PHOTO_ITEMS = new Set(["x salada", "x burger"]);

// Uma mesma foto usada em vários produtos diferentes é banner genérico do
// iFood (ex.: "Temos novidade"), não foto do prato.
const PLACEHOLDER_MIN_ITEMS = 3;

function decodeHtmlEntities(value) {
  return String(value || "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function normalizeTitle(value) {
  return decodeHtmlEntities(value)
    .replace(/<[^>]+>/g, "")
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
    .replace(/"/g, "&quot;");
}

function extensionFromContentType(contentType) {
  if (contentType.includes("image/png")) return ".png";
  if (contentType.includes("image/webp")) return ".webp";
  if (contentType.includes("image/avif")) return ".avif";
  return ".jpg";
}

function toImageUrl(logoUrl) {
  if (/^https?:\/\//i.test(logoUrl)) {
    return logoUrl;
  }
  return `${IFOOD_IMAGE_BASE}${logoUrl}`;
}

// Percorre o JSON inteiro procurando itens com foto. Assim o script funciona
// com as diferentes versões de resposta do catálogo do iFood.
function collectCatalogItems(node, items = []) {
  if (Array.isArray(node)) {
    node.forEach((child) => collectCatalogItems(child, items));
    return items;
  }

  if (!node || typeof node !== "object") {
    return items;
  }

  const name = node.description || node.name || node.title;
  const logoUrl = node.logoUrl || node.imageUrl;
  if (typeof name === "string" && typeof logoUrl === "string" && logoUrl) {
    items.push({ name: name.trim(), imageUrl: toImageUrl(logoUrl) });
  }

  Object.values(node).forEach((child) => collectCatalogItems(child, items));
  return items;
}

function resolveCatalogItem(normalizedTitle, catalogMap) {
  const candidates = [normalizedTitle];
  const aliased = TITLE_ALIASES.get(normalizedTitle);
  if (aliased) candidates.push(aliased);
  if (normalizedTitle.endsWith(" burger")) {
    candidates.push(normalizedTitle.slice(0, -7).trim());
  } else {
    candidates.push(`${normalizedTitle} burger`);
  }

  for (const candidate of candidates) {
    if (catalogMap.has(candidate)) {
      return catalogMap.get(candidate);
    }
  }
  return null;
}

async function downloadImage(url, fileBaseName) {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Referer: "https://www.ifood.com.br/" },
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const extension = extensionFromContentType(
    response.headers.get("content-type") || ""
  );
  const fileName = `${fileBaseName}${extension}`;
  await fs.writeFile(
    path.join(OUTPUT_DIR, fileName),
    Buffer.from(await response.arrayBuffer())
  );
  return fileName;
}

async function main() {
  const catalog = JSON.parse(
    (await fs.readFile(CATALOG_PATH, "utf8")).replace(/^﻿/, "")
  );
  const catalogItems = collectCatalogItems(catalog);
  const namesByImage = new Map();
  for (const item of catalogItems) {
    const names = namesByImage.get(item.imageUrl) || new Set();
    names.add(normalizeTitle(item.name));
    namesByImage.set(item.imageUrl, names);
  }

  const catalogMap = new Map();
  for (const item of catalogItems) {
    const key = normalizeTitle(item.name);
    item.isPlaceholder =
      namesByImage.get(item.imageUrl).size >= PLACEHOLDER_MIN_ITEMS;
    if (!catalogMap.has(key)) catalogMap.set(key, item);
  }
  console.log(`Itens com foto no catálogo do iFood: ${catalogMap.size}`);

  await fs.mkdir(OUTPUT_DIR, { recursive: true });

  let html = await fs.readFile(CARDAPIO_PATH, "utf8");
  const cardPattern = /<article class="menu-card"[\s\S]*?<\/article>/g;
  const downloads = new Map();
  const updated = [];
  const missing = [];
  const placeholders = [];

  const cards = html.match(cardPattern) || [];
  for (const card of cards) {
    const titleMatch = card.match(/<h3 class="menu-card__title">([\s\S]*?)<\/h3>/);
    if (!titleMatch) continue;

    const title = decodeHtmlEntities(titleMatch[1]).trim();
    const item = resolveCatalogItem(normalizeTitle(title), catalogMap);
    if (!item) {
      missing.push(title);
      continue;
    }

    if (item.isPlaceholder || WRONG_PHOTO_ITEMS.has(normalizeTitle(title))) {
      placeholders.push(title);
      continue;
    }

    if (!downloads.has(item.imageUrl)) {
      downloads.set(
        item.imageUrl,
        downloadImage(item.imageUrl, slugify(item.name)).catch((error) => {
          console.warn(`Aviso: foto de "${item.name}" não baixada (${error.message}).`);
          return null;
        })
      );
    }
    const fileName = await downloads.get(item.imageUrl);
    if (!fileName) {
      missing.push(title);
      continue;
    }

    const newCard = card
      .replace(
        /<img\s+src="[^"]*"\s+alt="[^"]*"/,
        () => `<img src="${CARDAPIO_IMAGE_PREFIX}${fileName}" alt="${escapeHtml(title)}"`
      )
      .replace(" menu-card__media--arte", "");
    html = html.replace(card, () => newCard);
    updated.push({ title, ifoodItem: item.name, file: fileName });
  }

  await fs.writeFile(CARDAPIO_PATH, html, "utf8");
  await fs.writeFile(
    REPORT_PATH,
    JSON.stringify(
      { generatedAt: new Date().toISOString(), updated, placeholders, missing },
      null,
      2
    ),
    "utf8"
  );

  console.log(`Fotos atualizadas: ${updated.length}`);
  if (placeholders.length) {
    console.log(
      `Sem foto própria no iFood, imagem atual mantida (${placeholders.length}): ${placeholders.join(", ")}`
    );
  }
  if (missing.length) {
    console.log(`Sem correspondência no iFood (${missing.length}): ${missing.join(", ")}`);
  }
}

main().catch((error) => {
  console.error("Falha na sincronização das fotos do iFood.");
  console.error(error);
  process.exit(1);
});
