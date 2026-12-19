# VakantieVibes

[VakantieVibes](https://vakantievibes.be) is a family travel website sharing
personal experiences, practical tips and interesting places to discover. Explore
destinations, travel stories, collections and a map of places, from beaches and
walks to towns and accommodation.

The website is built with [Astro](https://astro.build/) and its Dutch content
is maintained in this repository.

## Contributing

Suggestions, corrections and contributions are welcome! You can help by
reporting outdated information, improving accessibility, fixing a bug or
proposing a feature.

- [Open an issue](https://github.com/wimme/vakantievibes.be/issues) to report a
  problem or discuss an idea.
- To suggest a change, fork the repository, create a branch, make your changes
  and open a pull request describing what you changed and how you tested it.
- For travel content, check facts and links, and only contribute text or images
  you have permission to share.
- For business or editorial collaborations, use the site's
  [contact page](https://vakantievibes.be/contact/).

## Getting started

Install Node.js 22.23.4 or newer (Node 24 LTS is recommended), then run:

```sh
npm ci
npm run dev
```

Open the address printed by Astro. The development server includes draft
content; drafts are not private and should not contain secrets. It does not
provide the contact backend or apply Apache rules.

To check your changes:

```sh
npm test
npm run build
```

The build excludes drafts and writes the generated site to `dist/`. For a
draft-inclusive static build, use `npm run build:preview`. Builds and
previews are marked `noindex` unless explicitly built as a production release.

## Finding your way around

- [`src/content/`](src/content/) contains destinations, places, guides and
  other editorial content. Shared place data is JSON; localized text is Markdown.
- [`src/components/`](src/components/) and [`src/pages/`](src/pages/) contain
  the site's components and routes.
- [`src/i18n/nl.ts`](src/i18n/nl.ts) contains Dutch interface text.
- [`test/`](test/) and [`checks/`](checks/) contain source and generated-site
  checks.

For example, the [Dordrecht place record](src/content/places/netherlands/dordrecht.json)
and its [Dutch text](src/content/place-texts/nl/nederland/dordrecht.md) show how
shared place data and editorial content fit together. Schema definitions are in
[`src/content.config.ts`](src/content.config.ts).

See [AGENTS.md](AGENTS.md) for technical background, content conventions and
deployment safeguards. It is also useful to human contributors.
