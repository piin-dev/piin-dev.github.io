# Piin website

[Home](https://piin.dev/) · [Demo](https://piin.dev/demo/) · [Docs](https://piin.dev/docs/) · [Source](https://github.com/piin-dev/piin)

Serve this folder over HTTP to preview the site. No build step is required.

- `index.html`, `home.css` and `home.js` contain the bilingual landing page.
- `docs/` contains the guides. Keep navigation, page titles and search terms together in `docs/docs.js`.
- `scripts/sync-ui.mjs` dynamically syncs the real web UI (`internal/piin/ui/*`), design handbook, `llms.txt`, and build-time release metadata (`demo/meta.js`, `demo/meta.json`) from the neighboring Piin repository locally, or from the latest published GitHub Release (`--remote`) during Pages deployment. Keep demo fixtures and simulated responses in `demo/mock-backend.js`.
- Use the [design handbook](./docs/design.html) to review spacing, alignment, typography and control sizes. Edit the source in the Piin repository. The UI sync script refreshes the handbook, `llms.txt` and shared styles.

To check a release, open both languages on desktop and mobile. Verify that switching rooms inside the embedded demo updates the full-screen link, that platform-specific commands copy correctly, and that refreshing the demo resets its sample data.
