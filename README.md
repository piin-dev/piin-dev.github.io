# Piin website

[Home](https://piin.dev/) · [Demo](https://piin.dev/demo/) · [Docs](https://piin.dev/docs/) · [Source](https://github.com/piin-dev/piin)

Serve this folder over HTTP to preview the site. No build step is required.

- `index.html`, `home.css` and `home.js` contain the bilingual landing page.
- `docs/` contains the guides. Keep navigation, page titles and search terms together in `docs/docs.js`.
- `scripts/sync-ui.mjs` dynamically syncs the real web UI (`internal/piin/ui/*`), design handbook, `llms.txt`, and build-time release metadata (`demo/meta.js`, `demo/meta.json`) from the neighboring Piin repository locally, or from the latest published GitHub Release (`--remote`) during Pages deployment. Keep demo fixtures and simulated responses in `demo/mock-backend.js`.
- Use the [design handbook](./docs/design.html) to review spacing, alignment, typography and control sizes. Edit the source in the Piin repository. The UI sync script refreshes the handbook, `llms.txt` and shared styles.

To check a release, open both languages on desktop and mobile. Verify that switching rooms inside the embedded demo updates the full-screen link, that platform-specific commands copy correctly, and that refreshing the demo resets its sample data.

## Publishing and verification

The Pages workflow publishes only from the current `main` commit. It checks the remote tip again after staging. Run the workflow on current `main` to replace a skipped, outdated build. The optional `ref` selects the **Piin** version to sync.

Cloudflare Pages serves `https://piin.dev/`, while GitHub Pages remains an independent fallback at `https://piin-dev.github.io/` (keeping `docs.html`). To configure the Cloudflare origin, create a Cloudflare Pages Direct Upload project with production branch `main`. In the `github-pages` environment, set secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` (Pages Edit on the target account), then set the variable `CLOUDFLARE_PAGES_PROJECT` to the project name. Cloudflare uses `_redirects` for the legacy docs URL and needs the root `404.html` to return 404 for missing assets.

Run `node scripts/verify-site.mjs --strict` locally with Chrome. Before switching DNS, run `node scripts/verify-pages.mjs <deployment-url> <Piin-tag>` against the Cloudflare deployment. Check `/docs/reference.html?lang=zh#utc` in a browser to confirm the anchor and language survive the redirect. Repeat on the custom domain after switching.
