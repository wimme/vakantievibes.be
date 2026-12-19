# Repository guidance

This file provides technical context for agents and contributors working on
VakantieVibes. Check the current implementation before changing behavior;
historical migration details are not a substitute for the code or tests.

## Project and validation

- This is an Astro static site. Keep application source names and identifiers
  in English; Dutch interface and editorial content remain localized.
- Use Node.js 22.23.4 or newer; Node 24 is used in CI. Run `npm test` for
  source tests and `npm run build` for type-checking, a draft-free build and
  its generated-site checks. Run relevant additional `checks/*.mjs` after a
  build; CI runs all of them.
- `npm run dev` and `npm run build:preview` include content in `_drafts`
  folders. `npm run build` excludes it. Both build commands write to `dist/`;
  stop development or preview servers before building if shared Astro/Vite
  caches cause conflicts, and restart them afterward.
- Development and non-release builds are `noindex`. A release requires
  `SITE_RELEASE=1`, the production origin, excluded drafts and approved legal
  pages. Do not remove these safeguards or treat approval metadata as legal
  review.
- Local development and Astro preview do not execute `.htaccess` or provide
  the contact backend. A LAN preview is unauthenticated; anyone who can reach
  it can access draft content.

## Content and compatibility

- Shared destinations and places are under `src/content/destinations/` and
  `src/content/places/`; localized Markdown is in `destination-texts/`,
  `place-texts/` and `guides/` under `src/content/`. The schema is defined in
  `src/content.config.ts`.
- A place ID is its JSON filename without the extension and must be globally
  unique. Keep localized `placeId` references and homepage selections aligned.
  Supply alt text for every photo ID. Accommodation texts require booking
  links; keep affiliate flags accurate.
- Set a place's optional `parentPlaceIds` when it belongs in one or more
  place overviews. Parent pages show descendants once on cards and maps.
  Breadcrumbs use an unambiguous parent chain; otherwise the place links to
  its direct parents separately. Select relationships editorially, not solely
  by distance. Missing parents, translations, duplicates and cycles fail validation.
- Publish a draft place by moving both its shared record and localized text
  out of `_drafts`. Publish a collection only when its referenced places are
  available. Content is visible to anyone with repository access.
- Preserve existing URLs, guide `legacyPaths` and historical fragment anchors
  when changing migrated content. Generated Apache redirects validate their
  targets. The migration fixture in `test/fixtures/legacy-content.json` records
  compatibility guarantees; change it only for intentional migrations.
- Guide collection groups reference stable place IDs. Keep referenced content,
  localization and destination relationships consistent. Check coordinates,
  practical advice, images and link permissions rather than assuming migrated
  material is current.
- Images use the existing HTTPS image proxy. AllTrails Markdown embeds must
  use `class="alltrails"` and a `https://www.alltrails.com/widget/trail/` URL
  so they remain inactive until requested.

## Site behavior and privacy

- Mapbox and AllTrails load only after visitor activation. Preserve the
  JavaScript-free place lists and direct trail links. The map and explorer use
  generated indexes; deploy them with the HTML from the same build.
- Map filter navigation updates canonical and social metadata and JSON-LD
  without replacing the map. Appending results does not change the URL or
  metadata.
- Matomo is active only on the production origin, without analytics cookies,
  unless the visitor opts out. Tracking strips the current URL's query and
  fragment and reduces referrers to their origin. Do not assume cookieless
  tracking is anonymous or automatically consent-exempt.
- Local builds use the public Mapbox token in `site.config.json`, or the
  `PUBLIC_MAPBOX_ACCESS_TOKEN` override. The token is included in client
  output: never use a secret token. CI uses the `MAPBOX_ACCESS_TOKEN`
  repository variable.
- The generated `robots.txt` links the sitemap, requests that crawlers avoid
  `/system/`, and blocks MJ12bot, Exabot and proximic. Robots rules do not
  provide access control.

## Hosting and deployment

- Pushes build but do not deploy. Deployment is a manual workflow run on
  `main` with the deploy input and `ENABLE_PRODUCTION_DEPLOY=true`; it creates
  a release build, uploads `dist/` over FTPS and runs deployment smoke checks.
  Protect the branch and deployment credentials.
- FTPS updates the live directory in place and is not atomic. A failed
  post-deployment check fails the workflow but does not roll back the upload.
  `node scripts/check-deployment.mjs dist/` repeats the GET-only checks against
  production using a local release artifact.
- Deploy the generated hidden `.htaccess`. Apache needs the relevant headers,
  rewrite and proxy modules, `AllowOverride` permitting the rules and
  `SSLProxyEngine On` at server or virtual-host level. The host must permit
  `Options -MultiViews`. Webroot ACME challenges need an appropriate exception
  to the dot-path restriction. A default virtual host should reject unrelated
  hostnames.
- Mutable static files are revalidated; hashed `/_astro/` assets are cached
  immutably for one year. `/system/` is proxied to the existing backend and
  retains its own cache headers. Smoke checks exercise the CAPTCHA, not mail
  delivery, sessions or form validation: verify those end to end on the host.
  The previously reviewed backend rejected accented characters and apostrophes
  in names; verify the deployed behavior before assuming it is fixed.
- Preserve security headers and the fixed canonical origin when changing Apache
  rules. Mapbox and other integrations depend on existing CSP allowances;
  test them before tightening the policy.
