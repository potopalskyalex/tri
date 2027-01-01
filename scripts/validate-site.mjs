import fs from "node:fs";
import path from "node:path";
import { recolorBlackArtwork } from "./svg-colors.mjs";

const root = process.cwd();
const errors = [];

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8"));
}

// Only the pages that are deployed: the site root plus the generated directories.
function listPages() {
  return ["", "categories", "tridents"].flatMap((directory) =>
    fs.readdirSync(path.join(root, directory), { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".html"))
      .filter((entry) => directory || ["index.html", "all.html"].includes(entry.name))
      .map((entry) => path.join(root, directory, entry.name)));
}

function relative(filePath) {
  return path.relative(root, filePath).replaceAll(path.sep, "/");
}

function assert(condition, message) {
  if (!condition) errors.push(message);
}

const tridents = readJson("data/tridents.json");
const categories = readJson("data/categories.json");
const categorySlugs = new Set(categories.map((category) => category.slug));
assert(tridents.length > 0, "The catalog has no tridents.");
const tridentSlugs = new Set(tridents.map((trident) => trident.slug));
const excludedCategorySlugs = new Set(["contemporary", "suchasni"]);

assert(tridents.length === tridentSlugs.size, "data/tridents.json has duplicate slugs.");
assert(categories.length === categorySlugs.size, "data/categories.json has duplicate slugs.");
assert(!categories.some((category) => excludedCategorySlugs.has(category.slug)),
  "The contemporary category must not be generated.");

for (const trident of tridents) {
  assert(Number.isInteger(trident.id), `Trident ${trident.slug} has a non-integer id.`);
  assert(trident.name, `Trident ${trident.slug} is missing a name.`);
  assert(Array.isArray(trident.categories), `Trident ${trident.slug} categories must be an array.`);
  assert(Array.isArray(trident.credits), `Trident ${trident.slug} credits must be an array.`);
  assert(Array.isArray(trident.files), `Trident ${trident.slug} files must be an array.`);
  assert(!(trident.tags || []).some((tag) => excludedCategorySlugs.has(String(tag).toLowerCase())),
    `Trident ${trident.slug} still has the excluded contemporary tag.`);

  for (const category of trident.categories || []) {
    assert(categorySlugs.has(category), `Trident ${trident.slug} references unknown category ${category}.`);
  }

  const detailPath = path.join(root, "tridents", `${trident.slug}.html`);
  assert(fs.existsSync(detailPath), `Missing detail page for ${trident.slug}.`);
  if (fs.existsSync(detailPath)) {
    const detailHtml = fs.readFileSync(detailPath, "utf8");
    assert(!/<p class="eyebrow">Тризуб ·/.test(detailHtml),
      `Detail page for ${trident.slug} still shows the internal trident slug.`);
    assert(!/<div class="chips">/.test(detailHtml),
      `Detail page for ${trident.slug} still shows category tags.`);
  }
  for (const file of trident.files || []) {
    assert(typeof file.url === "string" && fs.existsSync(path.join(root, file.url)),
      `Missing local asset for ${trident.slug}: ${file.url}`);
    if (file.type === "svg" && typeof file.url === "string" && fs.existsSync(path.join(root, file.url))) {
      const svg = fs.readFileSync(path.join(root, file.url), "utf8");
      assert(recolorBlackArtwork(svg) === svg, `SVG artwork for ${trident.slug} still uses black.`);
    }
  }
}

for (const category of categories) {
  assert(category.name, `Category ${category.slug} is missing a name.`);
  assert(/[\u0400-\u04ff]/i.test(category.name), `Category ${category.slug} is not translated into Ukrainian.`);
  assert(fs.existsSync(path.join(root, "categories", `${category.slug}.html`)), `Missing category page for ${category.slug}.`);
  const categoryPath = path.join(root, "categories", `${category.slug}.html`);
  const works = tridents.filter((trident) => trident.categories.includes(category.slug));
  const count = works.length;
  const firstImage = works[0]?.files.find((file) => file.type === "svg") ??
    works[0]?.files.find((file) => file.type === "preview");
  assert(count > 0, `Category ${category.slug} has no tridents.`);
  if (fs.existsSync(categoryPath)) {
    const categoryHtml = fs.readFileSync(categoryPath, "utf8");
    assert(categoryHtml.split('class="tile"').length - 1 === count,
      `Category ${category.slug} does not show exactly its ${count} tridents.`);
    assert(categoryHtml.includes(`categories/${category.slug}.html" aria-current="page"`),
      `Category ${category.slug} is not marked as the current category.`);
    const item = categoryHtml.split('class="side__item"')
      .find((part) => part.includes(`categories/${category.slug}.html"`));
    assert(!firstImage || item?.includes(`${firstImage.url}?v=${firstImage.version}`),
      `Category ${category.slug} is missing its first trident as a sidebar icon.`);
  }
}

const htmlFiles = listPages();
const hrefPattern = /href="([^"]+)"/g;

for (const file of htmlFiles) {
  const html = fs.readFileSync(file, "utf8");
  assert(/<main[\s>]/.test(html), `${relative(file)} is missing a <main> element.`);
  assert(/<h1[\s>]/.test(html), `${relative(file)} is missing an <h1> element.`);
  assert(!html.includes("Сучасні") && !/categories\/(?:contemporary|suchasni)\.html/.test(html),
    `${relative(file)} still references the excluded contemporary category.`);
  assert(/<html[^>]* data-theme="light"/.test(html) && /js\/theme\.js/.test(html) && /class="theme"/.test(html),
    `${relative(file)} is missing the theme switch.`);
  for (const category of categories) {
    assert(html.includes(`categories/${category.slug}.html"`),
      `${relative(file)} has no sidebar link to category ${category.slug}.`);
  }

  for (const match of html.matchAll(hrefPattern)) {
    const href = match[1];
    if (/^(https?:|mailto:|tel:|#)/.test(href) || href.startsWith("data:")) continue;

    const cleanHref = href.split("#")[0].split("?")[0];
    const target = path.resolve(path.dirname(file), cleanHref);
    assert(fs.existsSync(target), `${relative(file)} links to missing target ${href}.`);
  }
}

const rootPageCount = 2;
const expectedHtmlCount = tridents.length + categories.length + rootPageCount;
assert(htmlFiles.length === expectedHtmlCount, `Expected ${expectedHtmlCount} HTML files, found ${htmlFiles.length}.`);

if (errors.length > 0) {
  console.error("Site validation failed:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`Site validation passed: ${htmlFiles.length} HTML files, ${tridents.length} tridents, ${categories.length} categories.`);
