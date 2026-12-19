# New static site

This is an isolated Astro foundation, not the live site. It contains
Belgium, the Netherlands, Spain, the Canary Islands, the Balearic Islands,
Tenerife, France and Mallorca destination pages,
places and the existing travel articles. These are initial adaptations, not
a completed migration or independently verified travel advice. The editor,
publication workflow and translations have not yet been migrated. The privacy
and disclaimer pages are incomplete drafts, not approved legal documents. Preview
builds are deliberately marked `noindex`.

Use Node.js 22.23.4 or newer (Node 24 LTS is recommended):

```sh
npm ci
npm run dev
npm test
npm run build
npm run build:preview
npm run preview
```

For testing on the local network, the development server can listen on the
development machine's LAN address, for example:

```sh
SITE_URL=http://192.168.10.120:4321 npm run dev -- --host 192.168.10.120 --port 4321 --strictPort
```

This is an unauthenticated development server over HTTP, not production
hosting. Anyone able to reach that address can access it. Browser features
such as geolocation generally require HTTPS on a phone.

For a separate static staging preview with production content (excluding
drafts):

```sh
SITE_URL=http://192.168.10.120:4322 npm run build
SITE_URL=http://192.168.10.120:4322 SITE_INCLUDE_DRAFTS=0 npm run preview -- --host 192.168.10.120 --port 4322 --strictPort
```

The development and staging servers can run simultaneously. Stop both before
rebuilding staging to avoid shared-cache conflicts and serving partially
written files, then restart them. Staging does not update until rebuilt.
Both builds write to `dist/`, so a draft-enabled build would replace the staging
content. Staging is also unauthenticated HTTP and retains `noindex`; its
generated absolute URLs use the staging address. Astro's preview server does
not run PHP or apply Apache `.htaccess` rules, so it cannot test the contact
API or Apache redirects. Analytics does not send data to the production Matomo
instance from this address.

The static output is in `dist/`. Do not deploy it over the Jekyll site: it is
incomplete, and URL, legal and deployment compatibility still need review.

The GitHub Actions workflow builds and tests Astro on `release/astro` and
`main`, and uploads the generated site as an artifact. Pushes never deploy.
Its builds require the `MAPBOX_ACCESS_TOKEN` repository variable containing
the production public `pk.` token; a missing value or one without the `pk.`
prefix fails the build instead of using the local development token. The
prefix check does not verify the token or its restrictions with Mapbox.
Deployment through the existing FTPS configuration requires a manual
workflow run on `main`, its deploy input selected, and the repository variable
`ENABLE_PRODUCTION_DEPLOY` set to `true`. Leave that variable unset until the
deployment and launch checklist is complete. A qualifying deployment run
builds with `SITE_RELEASE=1`; the build fails while either legal page has
`publication: draft` or retains a draft description, notice or known review placeholders.
After the final privacy and
disclaimer texts have been reviewed and approved, replace their draft notices
and content and set `publication: approved` in each page's frontmatter.
This explicit status records approval; it does not itself constitute legal
review. Release builds exclude travel drafts, use the production origin and
allow indexing. Pushes and other builds stay `noindex`. The generated 404 page
always stays `noindex`. This gate applies only to the Astro workflow;
disable or restrict any legacy deployment workflow separately when preserving
the Jekyll branch. GitHub Actions can execute workflow code from the selected
branch, so protect the deployment credentials and branch as appropriate.

After FTPS completes, `scripts/check-deployment.mjs` compares the live homepage,
robots, sitemap, feed, search manifest and generated assets with the release
artifact. It checks cache and security headers, permanent redirects, the custom 404 and the
contact CAPTCHA proxy. Any failure marks the workflow as failed; it does not
roll back the upload. These checks use GET only and do not send contact mail.
Mail delivery, session handling and validation still need an end-to-end check
on the target host. FTPS continues to update the live directory in place.
To repeat the smoke checks against production with a local release artifact:

```sh
node scripts/check-deployment.mjs dist/
```

The generated Apache configuration requires static HTML and mutable data to
be revalidated (`Cache-Control: no-cache`). Content-hashed assets under
`/_astro/` use a one-year immutable cache instead. Backend responses under
`/system/` retain their own cache headers. Verify `mod_headers`, `mod_rewrite`,
the proxy modules and `SSLProxyEngine On` on the host. If certificate renewal
uses webroot ACME challenges, the dot-path restriction also needs a host-specific
exception for `/.well-known/acme-challenge/`. The host must also permit
`Options -MultiViews`; content negotiation is disabled to keep Astro routes
explicit, and directory indexes use only `index.html`.

Security headers apply to successful responses, redirects and errors, with
duplicate upstream values removed. They include HSTS, MIME-sniffing protection,
an explicit referrer policy and a CSP restricting base URLs, form submissions
and incoming frames to the same origin and disabling plugin objects. Existing
Mapbox, Matomo and AllTrails allowances remain unchanged. HTTP and noncanonical
hostnames redirect to the fixed `https://vakantievibes.be` origin rather than
reflecting the supplied host. Configure the server's default virtual host to
reject unrelated hostnames as an additional hosting-level safeguard.

The Astro project contains its own configuration, Apache template and search
engine verification files. Migration checks compare the migrated content with
the snapshot in `test/fixtures/legacy-content.json`; they do not need the
original Jekyll files. This snapshot records the routes, marker data, gallery
images, embedded trails, heading fragments and partner links being preserved;
change it only when intentionally changing those migration guarantees.

The build generates `404.html`, an official Astro sitemap and `robots.txt`.
The existing `/sitemap.xml` URL serves a copy of the sitemap index, which
links to the generated sitemap files. These list HTML pages at the configured
`SITE_URL` and exclude the 404 and data endpoints. Preview pages are still
marked `noindex`, even though the sitemap is generated for inspection.
The generated `robots.txt` retains the sitemap URL, asks crawlers to avoid
the `/system/` backend and blocks MJ12bot, Exabot and proximic. Robots rules
are requests to crawlers, not access controls.

### SEO metadata

The shared layout uses `astro-seo` for canonical URLs, Open Graph and Twitter
cards. Canonicals use the configured `SITE_URL`, omit query strings and
fragments, and retain each page's own path, including paginated lists.
Content pages use their existing cover photo; pages without one use the
homepage image. Image descriptions accompany social previews.

JSON-LD is checked against `schema-dts` types: the site and publisher,
individual web pages, story publication dates, collections, place coordinates,
and breadcrumbs matching the visible navigation. No ratings, modification
dates or translations are invented. The 404 page has neither a canonical
link nor structured data. Preview builds remain `noindex`; only release
builds permit indexing. Run `node --test checks/seo-build.mjs` after a build
to validate the generated metadata.

Map filters preserve the loaded map while updating the canonical, social
metadata and JSON-LD to match the selected URL. Loading additional result
pages does not change the current URL or its metadata.

### Draft content

The development server and `npm run build:preview` include content inside
`_drafts` folders. The default `npm run build` excludes it from pages, maps,
search, feeds and generated redirects. Both builds use `dist/`; the most
recent build replaces the previous output. Preview builds must never be
deployed as releases, and neither build is production-ready yet.

The Andalusia collection and its place records and translations are in
`_drafts` folders. To publish a place, move both its shared record and its
translations out of `_drafts`; move a collection out only when all referenced
places are published. Drafts remain readable to anyone with repository access.
The northeast Tenerife collection is also a draft, with all 26 original marker
locations and six walking embeds retained on its pin pages. Its Taborno
viewpoint is a separate location from the existing Roque de Taborno hiking
departure pin. Some source markers have no detailed text or photos yet.
Existing old URLs for excluded collections receive no generated redirect to
the draft; decide how to handle those URLs before launch.

Shared destination and place facts live in `src/content/destinations/` and
`src/content/places/`. Localized Markdown lives in
`src/content/destination-texts/{locale}/`, `src/content/place-texts/{locale}/`
and `src/content/guides/{locale}/`; place and destination texts refer to shared
records by stable IDs. A guide's locale folder must match its `locale` field. Place
files and their localized texts can be organized in destination subfolders.
Dutch editorial content and draft folders use Dutch destination names; shared
destination and place records retain language-independent IDs. Content
filenames do not determine the public URLs, which come from localized metadata.
The place ID is its JSON filename without `.json`, independent of the folder;
place filenames must be globally unique, even across different folders. Keep
each translation's `placeId` and homepage selections aligned with that ID.
Each place has an ordered `photos` list, which may be empty; the first photo,
when present, is its cover. Photo-free pins use text-only cards and a compact
hero, and their map popups omit the image. Every
localized place text must provide an alt description for each photo ID.
Images must use the existing HTTPS image proxy. Pin galleries open in a
keyboard- and touch-accessible photo viewer; without JavaScript, the links
open the full-size image. Thumbnails and viewer images use separate responsive
widths to avoid reusing a thumbnail-sized URL for the enlarged image. Card
image sizes follow their layouts, including the homepage grid, collection
rows and map results.

### Information pages

The shared header offers a destination menu with countries and islands from
the destination content, plus a link to the full overview. It opens on hover
with a mouse and can also be opened by click, touch or keyboard; the native
disclosure works without JavaScript.

The footer links to the migrated about page at its existing `/about/` URL and
local contact, privacy and disclaimer pages, alongside site navigation and
social links. The existing `/uitgetest/` partners page is also available and
its affiliate links retain their tracking parameters and disclosure. Review
partner availability and claims before launch. The contact page uses the
existing server-side contact API and CAPTCHA, with email as a fallback. The API
and its deployed configuration must be tested end to end on staging, including
mail delivery, session cookies, error handling and accessibility; the local
development server does not provide these endpoints. The reviewed local API
source rejects accented characters and apostrophes in names; verify and correct
the deployed API before launch so that visitors can use their actual names.

The draft pages in `src/content/pages/nl/` must be reviewed before launch.
Confirm the controller's identity and contact details, hosting and server logs,
purposes and legal bases, retention periods, recipients and international
transfers, individual rights and complaint details. Audit Mapbox, the image
proxy, AllTrails embeds, affiliate tracking and any other third-party requests
for their actual data handling, cookies and consent requirements. Revisit this
if analytics, geolocation, a contact form or other features are added. Check
the disclaimer's ownership, copyright, liability and collaboration language.
Do not treat these drafts as a substitute for legal review.

After a build, `node --test checks/footer-build.mjs` verifies footer links and
the draft notices in the generated pages.

### External maps and trails

Mapbox maps and AllTrails embeds load only when the visitor activates each
one. Leaving or reloading the page stops the loaded map or embed; neither
choice is stored. Map pages retain their place lists
without maps or JavaScript; trail embeds include a direct AllTrails link.
AllTrails iframes in Markdown must use `class="alltrails"` and a
`https://www.alltrails.com/widget/trail/` URL so the Markdown transform can
make them inactive. The build checks that generated embeds have no active
source. Review these controls and provider processing before launch.

Matomo uses the URL and site ID in `site.config.json`. On the
production origin only, it records page views without analytics cookies unless
the visitor opts out using the footer control. The choice is stored in browser
local storage; inaccessible storage prevents tracking. URLs sent to Matomo omit
the current page's query and fragment, and referrers are reduced to their
origin. No events or link tracking are configured. Development and other
origins do not send analytics to the production Matomo instance.

Cookieless tracking can still process personal data and recognise visits.
Before launch, check the Belgian legal position and lawful basis, actual IP
masking and geolocation settings, Matomo data retention, server logs and
backups. Review the privacy notice and opt-out; do not assume that disabling
cookies makes analytics anonymous or automatically consent-exempt.
The operator reports that Hetzner HTTP-log cleanup is set to 14 days for the
site, image proxy and Matomo. Matomo IP masking is set to two bytes, but masked
IPs are not currently used for visit enrichment. The operator reports that
Matomo is configured to automatically delete raw records after 180 days while
retaining aggregated records indefinitely. An hourly, exclusive archiving job
is configured, and the operator reports a successful run on 15 December 2026.
Continued scheduled execution remains to be verified. The operator reports
having backups; their Matomo database coverage and restorability remain to be
verified, including whether aggregated reports can be restored.

### Inspiration themes

The seven legacy `/inspiratie/` pages remain as themed landing pages, linked
from the inspiration overview in the footer. Guide frontmatter uses English
`themes` IDs such as `road-trip` and `weekend`; the available IDs are defined
in the guides schema, and Dutch titles and descriptions live in the
localization file. Walking and accommodation pages also show a selection
of matching places and link to their map filters. Other themes do not infer
that a place is suitable from its type. Draft guides and places follow the
same publication rules as elsewhere.

After a build, `node --test checks/inspiration-build.mjs` checks the legacy
URLs, their links and representative themed content.

### Travel articles

The static RSS 2.0 feed at `/feed.xml` contains Dutch travel stories and
collections, newest
first, with their summaries and publication dates; it does not contain pins.
Stories with a cover include Media RSS image metadata; display depends on the
feed reader.
The footer links to it and pages advertise it for feed-reader discovery.
Entry IDs retain the old article URLs without trailing slashes. This replaces
the Jekyll site's Atom feed at the same URL; some readers may treat entries as
new or need resubscription despite the retained IDs. There is not yet a
separate last-modified date for entries.

Production builds use `https://vakantievibes.be` for absolute feed URLs by
default. Set `SITE_URL` to the intended HTTP(S) origin when building for
another host, for example `SITE_URL=https://staging.example.com npm run build`.
The development server instead uses the request origin for its feed links.
Review the canonical origin and feed compatibility before launch. The future
English domain and feed are not configured.
After a build, `node --test checks/feed-build.mjs` verifies the generated feed.

The 13 published posts and the Andalusia draft source have been migrated to
`src/content/guides/nl/` as Dutch Markdown. Two remain stories; the Mallorca and Tenerife accommodation
articles are now collections at `/collecties/overnachten-op-mallorca/` and
`/collecties/overnachten-op-tenerife/`. Publication dates and gallery photos
are preserved, with hotel details and photos moved to their pins. Northwest
Tenerife is a regional collection at `/collecties/noordwest-tenerife/`, with
ten pins in four groups. The other Tenerife regional collections are
`/collecties/noord-tenerife/` (31 pins), `/collecties/zuid-tenerife/` (25 pins)
and `/collecties/nationaal-park-teide/` (17 pins). Their place details, gallery
photos and trail embeds now live on the corresponding pins. Teide retains
overarching preparation advice and the licensed caldera photo with attribution.
The north Tenerife collection also includes the Roque de Taborno hike in Anaga.
Old article URLs redirect to these collections and old heading fragments are
preserved. Route distances and visiting advice still need factual review.
Mallorca's regional collections are `/collecties/oost-mallorca/` and
`/collecties/west-mallorca/`, each with 15 pins. Dordrecht is a compact
three-pin weekend collection at `/collecties/weekend-dordrecht/`. Their
replaced URLs, old section fragments and gallery photos are preserved.
Luberon and Vaucluse are collections at `/collecties/luberon/` and
`/collecties/vaucluse/`; their photos and walking embeds are on their pins.
Andalusia is a draft collection at `/collecties/andalusie/` in draft-enabled
previews. Its coordinates, practical advice and photos still need checking.
The `/reisverhalen/` page lists both formats, destination pages
show related collections and articles before individual pins, and pins link to their corresponding local
articles. Published pins from an article are also linked back from the
article, including links in relevant sections. Pin pages hold the practical
place details, while links to guides lead to the wider travel story rather
than describing it as the original article. Images remain on the existing image proxy; embedded trails remain
third-party embeds.

Guide heroes display the title and description. Start the Markdown body with
an introduction that adds to the description, rather than repeating either
the title or summary; use `##` for main sections and deeper headings for
subsections. The empty spans at the start of some migrated guides preserve old
opening-heading fragment links and should remain in place.

### Booking links

The optional `travelInfo` ID in a destination translation or guide refers to
`src/content/travel-info/{locale}/{id}.json` for that page's locale. A destination's links also appear on its
pins; guides opt in separately. Omit the field where no links are appropriate.
Each file contains ordered `groups` with a localized `title` and `links` with
a `title`, HTTPS `href` and explicit `affiliate` boolean. Add only relevant
categories and links; individual hotel recommendations do not belong in this
sidebar. Missing referenced files fail the build. Affiliate links receive
`rel="nofollow sponsored"` and a sidebar disclosure; non-affiliate links do
not receive that attribute. The optional
`accommodationCollectionId` references a guide ID (its content path relative
to the locale folder, without `.md`). It must resolve to a collection in the
page's locale. This
renders a separate internal accommodation link, without affiliate attributes
or disclosure. It is omitted on accommodation pins and collections containing
only accommodation pins, as well as on the linked collection itself. Other
travel information and hotel-specific booking links remain available.

Accommodation pin heroes show their title rather than repeating the opening
hotel description. Their copy appears in the page body; the description field
still supplies metadata, card summaries and map popups.

The Tenerife and Mallorca links were copied from the old site. Their current
destinations, affiliate program status and tracking need verification before
publication. Mallorca's package-holiday links to TUI, Sunweb and Corendon are
direct, non-affiliate links until destination-wide affiliate URLs are supplied.
The two existing
accommodation collections reference their hotel pins separately.
After a build, run `node --test checks/booking-build.mjs` to check the rendered
sidebars and optional-page behavior.

The current editorial review retains these stories:

- Beekse Bergen and Pairi Daiza describe personal accommodation experiences;
  Eindhoven Zoo is also included in the Beekse Bergen story.
- The Luberon and Vaucluse collections group nearby places and link the two regions.
- The Mallorca regional collections group places by area; Dordrecht combines
  the city, Biesbosch and Kinderdijk in a weekend collection.
- The Tenerife and Mallorca accommodation collections compare areas and
  reference hotel pins rather than repeating their detailed descriptions.
- The four Tenerife regional collections group existing pins, with detailed
  visiting advice and trail embeds on the individual pin pages.
- The Andalusia collection groups existing pins and retains additional city ideas.

Keep the personal Beekse Bergen and Pairi Daiza accommodation experiences as
stories. A static HTML redirect alone cannot route old fragment links to
different pins, so collection pages preserve their old fragment targets.

#### Collections and redirects

A guide with `kind: collection` has ordered `groups`. Each group has an
English-source `id`, localized `title`, optional `description` and a `places`
list of stable `placeId` references. Optional group and place `anchor` values
preserve old fragment targets. Missing localized pins and duplicate group,
place or anchor references fail the build. The collection has its own static
map data, regional quick links and compact cards. A configured travel sidebar
sits alongside the collection on desktop and follows it on mobile. Photo-free
pins use a neutral map-pin placeholder in all card lists, including collections.
Long regional/practical
advice can be kept in an expandable Markdown `<details>` block.
Its native `<summary>` control has a touch-friendly bordered header, pointer
cursor, expand/collapse chevron and visible keyboard focus.

When changing a guide or collection URL, list its previous paths in
`legacyPaths`, without leading or trailing slashes. The build generates
`dist/.htaccess` from the root `.htaccess` template without modifying it,
and inserts exact permanent (301) redirects before
the generic index-page rules. The former `/bestemming/belgië/` URL also
redirects to `/bestemming/belgie/`. It supports old URLs with or without trailing
slashes and `/index.html`; Apache matches decoded paths, including spaces
and accents. Query strings and fragments are retained. Feed entry IDs stay
on the original URL while feed links point to the new page.

Missing redirect targets, still-published sources, invalid paths and duplicate
sources fail the build. This currently covers guide/collection URL changes;
other URL migrations must be added deliberately. Deploy the hidden
`dist/.htaccess` too, and verify Apache `mod_rewrite` and `AllowOverride`
on the intended host. Astro's dev/preview servers do not execute `.htaccess`.
The inherited security headers, proxy rules and canonical-domain handling
still need deployment review before replacing the live Jekyll site.

The copied guides are independent of the Jekyll posts: edit the new Markdown
for the new site. `source` records the original post or draft for migration
tracking and is not required for new articles. The original Andalusia source
is retained as a Jekyll draft, not a published Jekyll post. Its cover image is
unavailable, so that article is displayed without one until a suitable image
is available.
Run `npm test` to check source coverage, original article routes, gallery
photos and local pin-to-guide paths. The old site is unchanged.

### Legacy marker migration

All 176 legacy post and Andalusia draft marker references now point to pin records in the
draft-enabled preview; Andalusia remains excluded from the default build. The
remaining 115 coordinate-backed drafts were promoted into the preview,
including 23 accommodation pins; no marker was discarded. Original
coordinates and attached photos were preserved, without stock photos.
105 of the newly promoted pins have no photo. Andalusia imports currently
belong to the Spain destination; a dedicated regional landing page is future
work. Non-accommodation imports without detailed pin text have a minimal
location page and link to their local source story. These need editorial
enrichment and coordinate/visiting-information review before launch; a valid
coordinate is not evidence that the imported advice is current or accurate.

`src/content/legacy-marker-migrations.json` retains the source post,
one-based marker index, original title and published pin ID for every marker.
`src/content/place-drafts/` remains available for future incomplete imports,
but none of the current coordinate-backed legacy markers remain there.
This optional directory is absent from fresh checkouts when it is empty.
Git content and the LAN preview are not private. A private draft editor and
controlled publication workflow have not been implemented.

Accommodation pins use `type: accommodation`; each localized place text
requires a nonempty `bookingLinks` array with `title`, HTTPS `href` and an
explicit `affiliate` boolean. Links are not shared or inherited between
translations. Preserve the hotel-specific links and their tracking parameters;
check whether links are appropriate for the intended market as well as language.
Affiliate links receive `rel="nofollow sponsored"` and a disclosure.
Parador de Las Cañadas del Teide currently uses its official hotel link,
explicitly marked `affiliate: false`; it has no invented affiliate URL.
Existing plain hotel links also remain non-affiliate. Provider availability
and program status have not been freshly verified.

Run `npm test` after changing legacy posts or migration records. It checks
that every source marker is accounted for exactly once, that draft snapshots
still match their source and that migrated place IDs exist. An intentional
source marker change or reorder requires updating its corresponding record.
This migration check is part of the test suite, not the build command.
After a build, run `node --test checks/pin-collections-build.mjs` to verify
photo-free output, hotel links, collection cards/maps and generated redirects.

Application source names and identifiers are in English. Dutch interface text
and route prefixes live in `src/i18n/nl.ts`; localized editorial text remains
in the content files. Dutch place pages use `/ontdek/{slug}/`, independently
of the English source filenames. The existing Tenerife destination path is
preserved. The English site's route prefix has not been chosen yet.

The map groups the existing `city` and `village` place types into one
“Steden en dorpen” filter at `/kaart/soort/steden-en-dorpen/`. Both types
remain distinct in content; lists, viewport results and map clusters use the
same combined filter. Circular markers use the original site's icons and
colours. A place can specify `mapIcon` independently of its filter `type`;
when omitted, its type supplies a default icon. The migrated icons and sprite
come from the original site's marker metadata and theme.

The build checks schemas, destination and place references, duplicate localized
paths and slugs, and photo IDs and descriptions. A place requires a destination
translation in the same locale. Destination records can have a `parentId`;
parent pages and pin breadcrumbs use the localized ancestor chain, and parent
pages show their descendant places and guides. Guides linked to a destination
use its ancestor chain too; other guides link to the story index. The
`/bestemmingen/` index lists translated countries and is linked from the main
navigation. Each parent needs a translation in the same locale, and child paths
must fall below the parent's path. Cycles and missing parents fail the build.
Only Dutch pages are generated for now;
an English domain and publishing workflow still need to be configured before
English pages can be published.

### Search

The search page at `/zoeken/` searches Dutch place, destination, collection
and story pages. A local static index is generated from their titles,
descriptions, categories and Markdown text; queries do not go to an external
search service. Listing and map pages are excluded to avoid duplicate results.
Searches match word prefixes without requiring accents. The browser only loads
the relevant index chunks and result details in batches.

`npm run build` generates `dist/search-data/`; the development server generates
the same data from current content. Search needs JavaScript; the rest of the
site remains available without it. The future English site needs its own
localized search interface and index.
After a build, `node --test checks/destinations-build.mjs` checks the generated
breadcrumbs, child links and descendant content.

The interactive maps use the same Mapbox GL JS version and standard style as
the Jekyll site, and show only the places in this new build. They load when
approaching the viewport. The build creates a hierarchical spatial index under
`dist/map-data/`; the browser fetches only populated tiles intersecting the
visible map at the appropriate zoom level. Nearby places are grouped, with
type-specific counts when a filter is active. Selecting a group zooms to it;
at the highest detail level, overlapping places are listed in a popup. Place
pages with one marker do not need the index. Deploy the map data with the HTML
from the same build. The number of generated files and build time grow with the
number and geographic spread of places; this has not been load-tested for a
large production catalogue.

The pages and place lists remain usable without JavaScript or if the map
fails. Map tiles and styles are fetched from Mapbox; the place index is served
by the site. The map does not request the visitor's location.

The Dutch discovery page at `/kaart/` filters the list and map by each place's
`type`; each type, including animal parks, has its own marker icon. The list
loads 12 places at a time as the visitor scrolls, with a "Meer plekken" link.
Static page and filter links also work without JavaScript, and provide
discoverable paths for every result. Hovering over or focusing a card highlights
its visible map marker or cluster without moving the map. The list is filtered
by type and, after the visitor moves or zooms the map, by the visible map
area. Selecting a type resets the map to that type's overview and shows all
matching places until the map is moved again. A separate static spatial index
under `dist/explore-data/` supports viewport counts and paginated results
without downloading the full catalogue. The matching cards come from the
corresponding static list pages; deploy both indexes and the HTML from the
same build. Loaded cards stay in the document while scrolling; very long
sessions may eventually need list virtualization.

Edit `src/content/home/nl.json` to select the homepage hero image, its
description and caption, the featured destination ID, and the ordered place,
destination and guide IDs for the inspiration section. Guide IDs are their
content paths relative to the locale folder, without `.md`. Use `null` for no featured destination and empty
arrays for no featured places, destinations or guides.
IDs must refer to existing content with Dutch translations; duplicates
or missing references fail the build. The homepage map still shows all Dutch
places. This is currently a file edit, not an editor interface.

Local builds read the Mapbox **public** development token from `site.config.json`.
Set `PUBLIC_MAPBOX_ACCESS_TOKEN` to a public `pk.` token to override it, for
example in a separate build environment. GitHub Actions sets this override
from the `MAPBOX_ACCESS_TOKEN` repository variable. The token is included in
the static site, so never use a secret token. Check domain restrictions and
Mapbox usage, costs and privacy disclosures before staging or launch.

The npm scripts disable Astro's anonymous telemetry. On this development host,
Node 24 is installed at `~/.local/opt/node-v24.22.3/bin`; add that directory to
`PATH` when Node is not otherwise available. Astro 6 is used because the Astro 7
compiler's native binary is incompatible with this host's virtual CPU.
