import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isSingleColor, recolorBlackArtwork } from "./svg-colors.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const apiUrl = "https://api.bendband.net/api/v1/works?type=trident";
const apiOrigin = new URL(apiUrl).origin;
const maxFileSize = 10 * 1024 * 1024;
const generatedAssets = new Set();
const staticVersions = { css: "", js: "", theme: "", story: "" };
const applicationFormUrl = "https://forms.gle/ZnUj7rQsCii3wPNa9";
// The start page shows these signs first; the rest of the catalog follows by itself.
const storySigns = ["trident-11", "trident-12", "trident-14", "trident-06", "trident-10", "trident-15"];
const excludedCategorySlugs = new Set(["contemporary", "suchasni"]);
const categoryNames = {
  artistic: "Мистецькі",
  mystetski: "Мистецькі",
  charity: "Благодійні",
  goverment: "Державні",
  government: "Державні",
  history: "Історичні",
  historical: "Історичні",
  historic: "Історичні",
  istorychni: "Історичні",
  international: "Міжнародні",
  mizhnarodni: "Міжнародні",
  military: "Військові",
  vijskovi: "Військові",
  regional: "Регіональні",
  rehionalni: "Регіональні",
  state: "Державні",
};
const navIcons = {
  sun: `<svg class="lucide theme__sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" /></svg>`,
  moon: `<svg class="lucide theme__moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.2A8.3 8.3 0 0 1 9.8 4 8.3 8.3 0 1 0 20 14.2Z" /></svg>`,
  home: `<svg class="lucide lucide-house" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" /><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>`,
  all: `<svg class="lucide lucide-shapes" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z" /><rect x="3" y="14" width="7" height="7" rx="1" /><circle cx="17.5" cy="17.5" r="3.5" /></svg>`,
  goverment: `<svg class="lucide lucide-landmark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 9-7 9 7" /><path d="M4 10h16" /><path d="M5 10v9" /><path d="M9 10v9" /><path d="M15 10v9" /><path d="M19 10v9" /><path d="M3 22h18" /></svg>`,
  government: `<svg class="lucide lucide-landmark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 9-7 9 7" /><path d="M4 10h16" /><path d="M5 10v9" /><path d="M9 10v9" /><path d="M15 10v9" /><path d="M19 10v9" /><path d="M3 22h18" /></svg>`,
  military: `<svg class="lucide lucide-shield" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /></svg>`,
  artistic: `<svg class="lucide lucide-palette" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z" /><circle cx="13.5" cy="6.5" r=".5" fill="currentColor" /><circle cx="17.5" cy="10.5" r=".5" fill="currentColor" /><circle cx="6.5" cy="12.5" r=".5" fill="currentColor" /><circle cx="8.5" cy="7.5" r=".5" fill="currentColor" /></svg>`,
  tag: `<svg class="lucide lucide-tag" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41 11 3.83A2 2 0 0 0 9.59 3H4a1 1 0 0 0-1 1v5.59A2 2 0 0 0 3.59 11l9.58 9.59a2 2 0 0 0 2.83 0l4.59-4.59a2 2 0 0 0 0-2.59Z" /><circle cx="7.5" cy="7.5" r=".5" fill="currentColor" /></svg>`,
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function toCategorySlug(value) {
  const slug = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!slug) throw new Error(`Tag cannot be converted to a category slug: ${value}`);
  return slug;
}

function getCategoryName(tag) {
  const slug = toCategorySlug(tag);
  return categoryNames[slug] ?? tag.trim();
}

// Short content hash for ?v= links, so browsers refetch a file only when it changes.
function contentVersion(contents) {
  return createHash("sha256").update(contents).digest("hex").slice(0, 8);
}

async function staticFileVersion(relativePath) {
  const text = await fs.readFile(path.join(root, relativePath), "utf8");
  return contentVersion(text.replaceAll("\r\n", "\n"));
}

function hasName(value) {
  return /[\p{L}\p{N}]/u.test(value ?? "");
}

const pluralRules = new Intl.PluralRules("uk");
function tridentCount(count) {
  const forms = { one: "тризуб", few: "тризуби" };
  return `${count} ${forms[pluralRules.select(count)] ?? "тризубів"}`;
}

function validateWorks(payload) {
  if (!payload || !Array.isArray(payload.works)) {
    throw new Error("API response must contain a works array.");
  }

  const seenSlugs = new Set();
  return payload.works
    .filter((work) => work?.type === "trident" && work?.status === "published")
    .map((work) => {
      if (typeof work.slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(work.slug)) {
        throw new Error("A published trident has an invalid slug.");
      }
      if (seenSlugs.has(work.slug)) throw new Error(`Duplicate API slug: ${work.slug}`);
      seenSlugs.add(work.slug);
      if (typeof work.translations?.uk?.title !== "string" || !work.translations.uk.title.trim()) {
        throw new Error(`Published trident ${work.slug} is missing its Ukrainian title.`);
      }
      if (!Array.isArray(work.files) || !Array.isArray(work.tags) || !Array.isArray(work.credits) ||
          work.tags.some((tag) => typeof tag !== "string" || !tag.trim()) ||
          work.credits.some((credit) =>
            !credit || typeof credit.role !== "string" || typeof credit.displayName !== "string")) {
        throw new Error(`Published trident ${work.slug} has invalid files, tags, or credits.`);
      }
      return work;
    });
}

function fileExtension(url, type) {
  const extension = path.posix.extname(new URL(url).pathname).toLowerCase();
  const allowed = type === "svg"
    ? [".svg"]
    : type === "preview"
      ? [".png", ".jpg", ".jpeg", ".webp"]
      : [];
  if (!allowed.includes(extension)) {
    throw new Error(`Unsupported ${type} file extension: ${extension || "(none)"}`);
  }
  return extension;
}

async function downloadFile(work, file, index) {
  if (!file || !["svg", "preview"].includes(file.type) || typeof file.url !== "string") {
    throw new Error(`Published trident ${work.slug} has an invalid file entry.`);
  }
  const remoteUrl = new URL(file.url);
  if (remoteUrl.protocol !== "https:" || remoteUrl.origin !== apiOrigin ||
      !remoteUrl.pathname.startsWith("/uploads/")) {
    throw new Error(`Refusing file URL outside the public API uploads: ${file.url}`);
  }

  const extension = fileExtension(file.url, file.type);
  const filename = `${work.slug}-${file.type}-${index + 1}${extension}`;
  const relativePath = `assets/tridents/${filename}`;
  const response = await fetch(remoteUrl, {
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Failed to download ${file.url}: HTTP ${response.status}`);

  const declaredSize = Number(response.headers.get("content-length"));
  if (declaredSize > maxFileSize) throw new Error(`File exceeds 10 MiB: ${file.url}`);
  let singleColor = false;
  let contents = Buffer.from(await response.arrayBuffer());
  if (contents.length > maxFileSize) throw new Error(`File exceeds 10 MiB: ${file.url}`);
  if (file.type === "svg") {
    const svg = contents.toString("utf8");
    if (!/^\uFEFF?\s*(?:(?:<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?\s*>)\s*)*<svg[\s>]/i.test(svg)) {
      throw new Error(`Downloaded SVG is not a valid SVG document: ${file.url}`);
    }
    const recolored = recolorBlackArtwork(svg);
    singleColor = isSingleColor(recolored);
    contents = Buffer.from(recolored, "utf8");
  }

  await fs.mkdir(path.join(root, "assets", "tridents"), { recursive: true });
  await fs.writeFile(path.join(root, relativePath), contents);
  generatedAssets.add(filename);
  const result = { type: file.type, url: relativePath, version: contentVersion(contents) };
  return singleColor ? { ...result, singleColor } : result;
}

// One-colour artwork is drawn as a CSS mask, so it takes the colour of the current theme.
// The SVG stays a separate file: markup from the API is never inlined into a page.
function renderImage(work, base, className) {
  const file = work.files.find((entry) => entry.type === "svg") ??
    work.files.find((entry) => entry.type === "preview");
  if (!file) return `<span class="${className} artwork-placeholder" aria-hidden="true">Т</span>`;
  const src = `${base}${file.url}?v=${file.version}`;
  if (file.singleColor) {
    const url = escapeHtml(src);
    return `<span class="${className} artwork-mask" role="img" aria-label="${escapeHtml(work.translations.uk.title)}" style="-webkit-mask-image:url('${url}');mask-image:url('${url}')"></span>`;
  }
  return `<img class="${className}" src="${escapeHtml(src)}" alt="${escapeHtml(work.translations.uk.title)}" loading="lazy">`;
}

function renderCard(work, base) {
  return `
        <a class="card" href="${base}tridents/${escapeHtml(work.slug)}.html">
          <span class="card-roundel">${renderImage(work, base, "card-artwork")}</span>
          <span class="card-name">${escapeHtml(work.translations.uk.title)}</span>
        </a>`;
}

function renderSidebar({ base, active, categories }) {
  const item = (key, href, label, icon) => `
    <a class="rail-item${active === key ? " active" : ""}" href="${href}" data-tip="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">
      <span class="rail-icon" aria-hidden="true">${icon}</span>
    </a>`;
  const categoryIcon = (category) => {
    if (!category.firstWork) throw new Error(`Category ${category.slug} has no trident artwork.`);
    return renderImage(category.firstWork, base, "rail-trident-icon");
  };
  return `
  <nav class="sidebar" aria-label="Каталог">
    ${item("home", `${base}index.html`, "Домашня сторінка", navIcons.home)}
    ${item("all", `${base}all.html`, "Усі тризуби", navIcons.all)}
    <div class="rail-sep"></div>
    ${categories.map((category) => item(
      `category:${category.slug}`,
      `${base}categories/${category.slug}.html`,
      category.name,
      categoryIcon(category),
    )).join("")}
  </nav>
  <button class="rail-item theme" type="button" data-tip="Змінити тему" aria-label="Змінити тему">${navIcons.sun}${navIcons.moon}</button>`;
}

function renderLayout({ title, base, active, categories, content, scripts = "" }) {
  return `<!doctype html>
<html lang="uk" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="view-transition" content="same-origin">
<title>${escapeHtml(title)} · Тризуби</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Roboto+Flex:opsz,wdth,wght@8..144,25..151,100..1000&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${base}css/style.css?v=${staticVersions.css}">
<script src="${base}js/theme.js?v=${staticVersions.theme}"></script>
</head>
<body>
${renderSidebar({ base, active, categories })}
${content}
<script src="${base}js/main.js?v=${staticVersions.js}" defer></script>${scripts}
</body>
</html>
`.replace(/[ \t]+$/gm, "");
}

function renderHome(works, categories) {
  const count = tridentCount(works.length);
  const place = (work) => (storySigns.indexOf(work.slug) + 1) || storySigns.length + 1;
  const signs = [...works].sort((a, b) => place(a) - place(b))
    .map((work) => work.files.find((file) => file.type === "svg"))
    .filter(Boolean)
    .map((file) => `${file.url}?v=${file.version}`);
  return renderLayout({
    title: "Домашня",
    base: "",
    active: "home",
    categories,
    scripts: `\n<script src="js/morph.js?v=${staticVersions.morph}" defer></script>\n<script src="js/story.js?v=${staticVersions.story}" defer></script>`,
    content: `<main>
  <section class="path" aria-label="Шлях знака">
    <div class="path__pin">
      <div class="path__texts">
        <article class="is-on"><h1 class="title">Тризуби</h1><p>Як малюнок, повз який усі проходять, стає частиною відкритої колекції.</p>
          <div class="acts"><a class="go" href="all.html">Переглянути ${count}</a><button class="play" type="button" aria-label="Зупинити анімацію"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-pause" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/><path class="i-play" d="M8 4.5v15l12-7.5z"/></svg></button></div></article>
        <article><h2>Інфоскаути шукають</h2><p>Вивіски, реклама, мурали, щось на вулиці або в стрічці. Побачив знак – сфоткав, зберіг джерело, кинув у спільну базу.</p></article>
        <article><h2>Датамайнери копають</h2><p>Де стоїть, звідки взявся, коли зʼявився. Трохи детективної роботи, трохи фактчеку – і в тризуба вже є коротка історія.</p></article>
        <article><h2>Ілюстратори відмальовують</h2><p>З фото дістаємо форму: чистимо шум, ловимо контур, точно збираємо пропорції, вигини й дрібні особливості знака.</p></article>
        <article><h2>Програмісти збирають</h2><p>Знак оживає, і все збирається на сторінку.</p></article>
        <article><h2>Колекція працює</h2><p>Люди шукають знаки, порівнюють стилі й бачать, як одна знахідка стає частиною великої колекції.</p><p class="count"><b>${works.length}</b> ${count.replace(/^\d+ /, "")} уже тут</p></article>
      </div>
      <canvas class="film" role="img" aria-label="Тризуби з каталогу: один знак перетікає в інший" data-signs="${escapeHtml(JSON.stringify(signs))}"></canvas>
    </div>
  </section>
  <section class="end">
    <h2>Знайшов тризуб? Покажи.</h2>
    <p>Залиш заявку як інфоскаут або подивися, що вже зібрали інші.</p>
    <div class="acts"><a class="go" href="${applicationFormUrl}" target="_blank" rel="noopener">Додати знахідку</a><a class="more" href="all.html">Відкрити колекцію: ${count}</a></div>
  </section>
</main>`,
  });
}

function renderListing({ title, description, works, categories, active, base, compact }) {
  const cards = works.map((work) => renderCard(work, base)).join("\n");
  return renderLayout({
    title,
    base,
    active,
    categories,
    content: `<main class="main listing-main">
    <header class="hero${compact ? " hero-compact" : ""}">
      <p class="eyebrow">Каталог · ${works.length} шт.</p>
      <h1 class="title">${escapeHtml(title)}</h1>${description ? `
      <p class="lede">${escapeHtml(description)}</p>` : ""}
    </header>
    <section class="grid trident-icon-grid" aria-label="${escapeHtml(title)}">
      ${cards || '<p class="lede">Поки що опублікованих тризубів немає.</p>'}
    </section>
  </main>`,
  });
}

function renderDetail(work, index, works, categories) {
  const previous = works[(index - 1 + works.length) % works.length];
  const next = works[(index + 1) % works.length];
  const credits = work.credits.filter((credit) => hasName(credit.displayName)).map((credit) => `
          <div class="role">
            <span class="role-label">${escapeHtml(credit.role)}</span>
            <span class="role-name">${escapeHtml(credit.displayName)}</span>
          </div>`).join("");
  const author = hasName(work.authorDisplay)
    ? `<div class="role"><span class="role-label">Автор роботи</span><span class="role-name">${escapeHtml(work.authorDisplay)}</span></div>`
    : "";
  const description = work.translations.uk.description?.trim()
    ? `<p class="work-description">${escapeHtml(work.translations.uk.description)}</p>`
    : "";

  return renderLayout({
    title: work.translations.uk.title,
    base: "../",
    active: "",
    categories,
    scripts: `\n<script src="../js/morph.js?v=${staticVersions.morph}" defer></script>\n<script src="../js/flip.js?v=${staticVersions.flip}" defer></script>`,
    content: `<main class="main detail" data-prev="../tridents/${escapeHtml(previous.slug)}.html" data-next="../tridents/${escapeHtml(next.slug)}.html">
    <a class="nav-arrow nav-prev" href="../tridents/${escapeHtml(previous.slug)}.html" aria-label="Попередній тризуб"><svg class="lucide" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6" /></svg></a>
    <a class="nav-arrow nav-next" href="../tridents/${escapeHtml(next.slug)}.html" aria-label="Наступний тризуб"><svg class="lucide" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6" /></svg></a>
    <article class="detail-card">
      <span class="detail-roundel">${renderImage(work, "../", "detail-artwork")}</span>
      <h1 class="title">${escapeHtml(work.translations.uk.title)}</h1>
      ${description}
      <div class="roles">${author}${credits}</div>
    </article>
  </main>`,
  });
}

async function writeText(relativePath, contents) {
  const fullPath = path.join(root, relativePath);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, contents, "utf8");
}

async function replaceGeneratedPages(directory, pages) {
  const fullPath = path.join(root, directory);
  await fs.mkdir(fullPath, { recursive: true });
  for (const entry of await fs.readdir(fullPath, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith(".html") && !pages.has(entry.name)) {
      await fs.unlink(path.join(fullPath, entry.name));
    }
  }
  await Promise.all([...pages].map(([filename, contents]) =>
    writeText(path.join(directory, filename), contents)));
}

async function main() {
  const response = await fetch(apiUrl, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`API request failed: HTTP ${response.status}`);
  const works = validateWorks(await response.json());
  // The deploy deletes pages that were not generated, so an empty answer would wipe the site.
  if (works.length === 0) throw new Error("API returned no published tridents; keeping the current site.");
  staticVersions.css = await staticFileVersion("css/style.css");
  staticVersions.js = await staticFileVersion("js/main.js");
  staticVersions.theme = await staticFileVersion("js/theme.js");
  staticVersions.story = await staticFileVersion("js/story.js");
  staticVersions.morph = await staticFileVersion("js/morph.js");
  staticVersions.flip = await staticFileVersion("js/flip.js");

  for (const work of works) {
    const localFiles = [];
    for (let index = 0; index < work.files.length; index += 1) {
      localFiles.push(await downloadFile(work, work.files[index], index));
    }
    work.files = localFiles;
  }

  const categoryMap = new Map();
  for (const work of works) {
    work.tags = work.tags.filter((tag) => {
      if (typeof tag !== "string" || !tag.trim()) throw new Error(`Invalid tag in ${work.slug}.`);
      return !excludedCategorySlugs.has(toCategorySlug(tag));
    });
    work.categories = [...new Set(work.tags.map((tag) => {
      const slug = toCategorySlug(tag);
      if (!categoryMap.has(slug)) {
        const name = getCategoryName(tag);
        categoryMap.set(slug, { slug, name, desc: `Тризуби категорії «${name}»` });
      }
      return slug;
    }))];
    work.id = works.indexOf(work) + 1;
    work.name = work.translations.uk.title;
  }
  const categories = [...categoryMap.values()];
  for (const category of categories) {
    category.firstWork = works.find((work) => work.categories.includes(category.slug));
  }

  const allPage = renderListing({
    title: "Усі тризуби",
    description: "Опубліковані роботи з каталогу bendband.",
    works,
    categories,
    active: "all",
    base: "",
    compact: false,
  });
  const detailPages = new Map(works.map((work, index) => [
    `${work.slug}.html`,
    renderDetail(work, index, works, categories),
  ]));
  const categoryPages = new Map(categories.map((category) => {
    const taggedWorks = works.filter((work) => work.categories.includes(category.slug));
    return [`${category.slug}.html`, renderListing({
      title: category.name,
      works: taggedWorks,
      categories,
      active: `category:${category.slug}`,
      base: "../",
      compact: true,
    })];
  }));

  await writeText("data/tridents.json", `${JSON.stringify(works, null, 2)}\n`);
  const categoryData = categories.map(({ slug, name, desc }) => ({ slug, name, desc }));
  await writeText("data/categories.json", `${JSON.stringify(categoryData, null, 2)}\n`);
  await writeText("index.html", renderHome(works, categories));
  await writeText("all.html", allPage);
  await replaceGeneratedPages("tridents", detailPages);
  await replaceGeneratedPages("categories", categoryPages);

  const assetDirectory = path.join(root, "assets", "tridents");
  await fs.mkdir(assetDirectory, { recursive: true });
  for (const entry of await fs.readdir(assetDirectory, { withFileTypes: true })) {
    if (entry.isFile() && !generatedAssets.has(entry.name)) {
      await fs.unlink(path.join(assetDirectory, entry.name));
    }
  }
  console.log(`Generated site from ${works.length} published tridents and ${categories.length} tags.`);
}

main().catch((error) => {
  console.error(`Site generation failed: ${error.message}`);
  process.exitCode = 1;
});
