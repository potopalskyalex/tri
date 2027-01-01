# Tryzub Catalog

Static Ukrainian trident catalog. The public site is made of plain HTML, CSS, JS, and JSON data, so it can be hosted on a simple FTP server.

## Structure

- `index.html` - landing page; `all.html` - full catalog.
- `categories/` - generated category pages.
- `tridents/` - generated detail pages for each trident.
- `data/` - canonical catalog and category data.
- `assets/tridents/` - locally stored artwork downloaded from the public API.
- `css/` - shared visual styles.
- `js/` - shared page behavior.
- `scripts/` - API-to-static-site generator and local quality checks.

## Look and themes

The site uses the shared bendband look: Roboto Flex and one palette, with a light
theme (default) and a dark theme. All colours are variables at the top of
`css/style.css`. `js/theme.js` keeps the visitor's choice in the `bb-theme` cookie
for `.bendband.net`, so other bendband sites can read it.

The sidebar lists the categories; the first trident of each category is its icon.
On narrower screens it shows icons only, and on phones it moves to the bottom.

One-colour SVG artwork is drawn as a CSS mask and follows the theme. Artwork with
several colours is shown as a normal image, with near-black parts recoloured.

## Regenerate from the API

The generator reads published tridents from `https://api.bendband.net/api/v1/works?type=trident`,
downloads their public SVG/preview files into `assets/tridents/`, and regenerates
the JSON catalog, index, tag pages, and detail pages. It does not request or
store user records; the API's public works endpoint supplies display names only.

Run this before uploading the generated site to its static host:

```bash
npm run build
```

The generated pages and artwork can be copied to the static host. Re-run the
build after a trident is published to refresh the site.

## Deploy

`.github/workflows/deploy.yml` runs on every push to `main` and can also be
dispatched manually. It rebuilds
from the public API, validates the output, then syncs the static files to
`tri.bendband.net` over SSH. The repository needs an Actions secret named
`DEPLOY_SSH_KEY`; its public key must also be added to the Ukraine.com.ua account
and bound to the hosting account. The SSH host key is pinned in
`.github/deploy_known_hosts`.

The deploy removes stale files only from the generated `categories/`,
`tridents/`, and `assets/tridents/` directories. It does not mirror-delete the
site root or touch unrelated host configuration files.

## Checks

Run after generating or editing pages:

```bash
npm test
```

The validator checks local links, expected page counts, category references, and basic page structure.
