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
const staticVersions = { css: "", js: "", theme: "" };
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
const logo = `<svg viewBox="0 0 1410 345" aria-hidden="true"><path fill-rule="evenodd" d="M651.334 162.336C651.334 36.5888 434.573 77.7216 364.514 104.222L390.938 165.698C407.766 159.406 561.493 117.792 561.493 159.934C561.493 191.345 353.464 140.158 353.464 248.786C353.464 391.56 588.903 341.617 665.267 308.341L629.715 242.542C599.785 255.481 443.306 297.636 443.306 255.03C443.306 206.436 647.338 278.18 651.334 162.336Z"/><path fill-rule="evenodd" d="M0 0H91.283V125.903C123.695 108.341 154.058 88.9052 194 88.7091C260.642 88.3818 319.01 139.243 319.01 207.001C319.01 366.782 100.545 357.636 0 307.38V153.69V0ZM88.4003 251.667V175.783C125.398 138.798 227.727 135.95 227.727 205.08C227.727 272.072 132.615 277.999 88.4003 251.667Z"/><path fill-rule="evenodd" d="M1042.52 336.196H951.234V197.395C951.234 121.574 838.097 149.274 800.857 178.664V336.196H709.574V178.664V81.6477H800.857V126.837C825.308 101.691 851.69 76.8449 901.749 76.8449C995.594 76.8449 1042.52 115.908 1042.52 194.033V336.196Z"/><path fill-rule="evenodd" d="M1410.01 0H1318.73V125.903C1286.31 108.341 1255.95 88.9052 1216.01 88.7091C1149.37 88.3818 1091 139.243 1091 207.001C1091 366.782 1309.46 357.636 1410.01 307.38V153.69V0ZM1321.61 251.667V175.783C1284.61 138.798 1182.28 135.95 1182.28 205.08C1182.28 272.072 1277.4 277.999 1321.61 251.667Z"/></svg>`;
const icons = {
  sun: `<svg class="theme__sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" /></svg>`,
  moon: `<svg class="theme__moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.2A8.3 8.3 0 0 1 9.8 4 8.3 8.3 0 1 0 20 14.2Z" /></svg>`,
  home: `<svg viewBox="0 0 24 24"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" /><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>`,
  all: `<svg viewBox="0 0 24 24"><path d="M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z" /><rect x="3" y="14" width="7" height="7" rx="1" /><circle cx="17.5" cy="17.5" r="3.5" /></svg>`,
  previous: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>`,
  next: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>`,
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
function renderArtwork(work, base, { decorative = false } = {}) {
  const file = work.files.find((entry) => entry.type === "svg") ??
    work.files.find((entry) => entry.type === "preview");
  if (!file) return '<span class="artwork artwork--empty" aria-hidden="true">Т</span>';
  const src = escapeHtml(`${base}${file.url}?v=${file.version}`);
  const title = escapeHtml(work.translations.uk.title);
  if (file.singleColor) {
    const label = decorative ? 'aria-hidden="true"' : `role="img" aria-label="${title}"`;
    return `<span class="artwork artwork--mask" ${label} style="-webkit-mask-image:url('${src}');mask-image:url('${src}')"></span>`;
  }
  return `<img class="artwork" src="${src}" alt="${decorative ? "" : title}">`;
}

function renderCard(work, base) {
  const title = escapeHtml(work.translations.uk.title);
  return `
      <li><a class="tile" href="${base}tridents/${escapeHtml(work.slug)}.html" aria-label="${title}" title="${title}">
        <span class="tile__art">${renderArtwork(work, base, { decorative: true })}</span>
      </a></li>`;
}

function renderHeader(base) {
  return `<header class="bar">
  <a class="bar__logo" href="https://bendband.net/" aria-label="bendband, на головну">${logo}</a>
  <nav id="menu" popover aria-label="Основне меню">
    <a href="https://bendband.net/ruky/">Руки</a>
    <a href="${base}index.html" aria-current="true">Тризуби</a>
    <a href="https://wiki.bendband.net/">Вікі</a>
    <a href="https://blox.bendband.net/">Blox</a>
  </nav>
  <button class="theme" type="button" aria-label="Змінити тему">${icons.sun}${icons.moon}</button>
  <button class="bar__menu" type="button" popovertarget="menu">Меню</button>
</header>`;
}

// The first trident of each category is its icon.
function renderSidebar({ base, active, categories, total }) {
  const item = (key, href, name, icon, count = "") => `
    <a class="side__item" href="${href}"${active === key ? ' aria-current="page"' : ""} aria-label="${escapeHtml(name)}${count && `, ${count}`}">
      <span class="side__icon" aria-hidden="true">${icon}</span><span class="side__name">${escapeHtml(name)}</span><b>${count}</b>
    </a>`;
  return `<nav class="side" aria-label="Каталог">${
    item("home", `${base}index.html`, "Домашня", icons.home)}${
    item("all", `${base}all.html`, "Усі тризуби", icons.all, total)}
    <hr>${
    categories.map((category) => item(
      `category:${category.slug}`,
      `${base}categories/${category.slug}.html`,
      category.name,
      renderArtwork(category.firstWork, base, { decorative: true }),
      category.count,
    )).join("")}
  </nav>`;
}

function renderLayout({ title, base, active = "", categories, total, content }) {
  return `<!doctype html>
<html lang="uk" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} · Тризуби</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Roboto+Flex:opsz,wdth,wght@8..144,25..151,100..1000&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${base}css/style.css?v=${staticVersions.css}">
<script src="${base}js/theme.js?v=${staticVersions.theme}"></script>
</head>
<body>
<a class="skip" href="#content">До основного вмісту</a>
${renderHeader(base)}
<div class="layout">
  ${renderSidebar({ base, active, categories, total })}
${content}
</div>
<script src="${base}js/main.js?v=${staticVersions.js}" defer></script>
</body>
</html>
`.replace(/[ \t]+$/gm, "");
}

function renderHome(works, categories) {
  const mark = works[0]
    ? renderArtwork(works[0], "")
    : '<span class="artwork artwork--empty" aria-hidden="true">Т</span>';
  return renderLayout({
    title: "Домашня",
    base: "",
    active: "home",
    categories,
    total: works.length,
    content: `<main class="home" id="content">
  <div class="home__text">
    <h1>Тризуби</h1>
    <p>Відкрита колекція знаків майстерні bendband.</p>
    <a class="btn" href="all.html">Переглянути ${tridentCount(works.length)}</a>
  </div>
  <div class="panel">${mark}</div>
</main>`,
  });
}

function renderListing({ title, description, works, categories, total, active, base }) {
  const cards = works.map((work) => renderCard(work, base)).join("");
  return renderLayout({
    title,
    base,
    active,
    categories,
    total,
    content: `<main class="listing" id="content">
  <div class="top"><h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p></div>
  <ul class="grid">${cards}
  </ul>
</main>`,
  });
}

function renderDetail(work, index, works, categories) {
  const previous = works[(index - 1 + works.length) % works.length];
  const next = works[(index + 1) % works.length];
  const credit = (role, name) => `
      <div><dt>${escapeHtml(role)}</dt><dd>${escapeHtml(name)}</dd></div>`;
  const credits = [
    hasName(work.authorDisplay) ? credit("Автор роботи", work.authorDisplay) : "",
    ...work.credits.filter((entry) => hasName(entry.displayName))
      .map((entry) => credit(entry.role, entry.displayName)),
  ].join("");
  const description = work.translations.uk.description?.trim()
    ? `
    <p class="detail__about">${escapeHtml(work.translations.uk.description)}</p>`
    : "";
  const previousUrl = `../tridents/${escapeHtml(previous.slug)}.html`;
  const nextUrl = `../tridents/${escapeHtml(next.slug)}.html`;

  return renderLayout({
    title: work.translations.uk.title,
    base: "../",
    categories,
    total: works.length,
    content: `<main class="detail" id="content" data-prev="${previousUrl}" data-next="${nextUrl}">
  <div class="panel">${renderArtwork(work, "../")}</div>
  <article class="detail__text">
    <h1>${escapeHtml(work.translations.uk.title)}</h1>${description}
    ${credits ? `<dl class="credits">${credits}
    </dl>` : ""}
    <nav class="steps" aria-label="Сусідні тризуби">
      <a href="${previousUrl}" aria-label="Попередній тризуб">${icons.previous}</a>
      <a href="${nextUrl}" aria-label="Наступний тризуб">${icons.next}</a>
    </nav>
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
    const categoryWorks = works.filter((work) => work.categories.includes(category.slug));
    category.firstWork = categoryWorks[0];
    category.count = categoryWorks.length;
  }

  const allPage = renderListing({
    title: "Усі тризуби",
    description: "Відкрита колекція знаків майстерні bendband.",
    works,
    categories,
    total: works.length,
    active: "all",
    base: "",
  });
  const detailPages = new Map(works.map((work, index) => [
    `${work.slug}.html`,
    renderDetail(work, index, works, categories),
  ]));
  const categoryPages = new Map(categories.map((category) => {
    const taggedWorks = works.filter((work) => work.categories.includes(category.slug));
    return [`${category.slug}.html`, renderListing({
      title: category.name,
      description: `${tridentCount(taggedWorks.length)} у відкритій колекції майстерні bendband.`,
      works: taggedWorks,
      categories,
      total: works.length,
      active: `category:${category.slug}`,
      base: "../",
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
