# ablebodied.org

The website of Able Bodied Inc., built with [Astro](https://astro.build) as
plain pages and published on GitHub Pages: every push to `main` rebuilds and
publishes the site (`.github/workflows/deploy.yml`). It replaces the WordPress site; every
old address (pages, posts, images under `/wp-content/uploads/`) still works.

## Add a news post

1. Copy a file in `src/content/posts/`, e.g. to
   `src/content/posts/2026-12-01-winter-ride.md`.
2. Change the front matter at the top:

   ```yaml
   ---
   title: "Winter ride in Los Gatos"
   date: 2026-12-01
   slug: "winter-ride"            # the post's address: /2026/12/01/winter-ride/
   categories: ["events"]         # or "handcycle-conversions", or []
   cover: "/wp-content/uploads/2026/12/ride.jpg"   # optional
   description: "One or two sentences for the news list and link previews."
   ---
   ```

3. Write the post below it in Markdown. Put photos in
   `public/wp-content/uploads/YYYY/MM/` and use them like
   `![What the photo shows](/wp-content/uploads/2026/12/ride.jpg)`.
   They are shrunk and converted to WebP automatically when the site builds.

Set `draft: true` in the front matter to keep a post off the site.

## Change the pages

Pages are in `src/pages/` (`index.astro` is the home page). Contact details,
donation links and scheduling links are in `src/lib/site.ts`.

## Change the handcycling map

https://ablebodied.org/handcycle-map/ is also shown on the front page of
wiki.ablebodied.org. Its organizations are in `src/data/handcycle-map.json`,
one on each line. `type` is `program`, `maker` (of handcycles) or `equipment`
(a maker of other adaptive equipment). Without `latitude` and `longitude` an
organization is listed under "Not on the map". Set `exact` to `true` only when
they are its address and not just its town or street. A program's `handcycles`
start with the make ("Top End Force 3"), spelled like the maker's `brand`, so
the handcycle filter finds them.

The street map comes from [OpenFreeMap](https://openfreemap.org), which is free
and needs no key.

## The update form

It is a page of the wiki, in the wiki's look, that this repository holds. The wiki's
Worker (`cloudflare/wiki/worker.ts` in the TheSciClub repository) fetches it from
https://ablebodied.org/update/, which forwards visitors to the wiki's address. Its
top and foot are copies of the wiki's: `src/components/WikiHeader.astro`.

https://wiki.ablebodied.org/update is where people send changes to an organization,
a piece of equipment, a grant or a camp. Answers become rows in the "Form updates" tab of the handcycling
spreadsheet, for somebody to check; nothing on the wiki or map changes by
itself. `?org=ORG-012`, `?handcycle=bowhead-rx`, `?item=Bi-ski` (its name),
`?grant=kelly-brush` or `?camp=stowe-monoski-camp` opens it on that one, and
`?name=...` on an organization that the wiki doesn't have.
Links for photos only: `?org=ORG-012&sport=paddling#photos`,
`?org=ORG-012&item=Stricker+Lipo`, `?handcycle=bowhead-rx#photos`,
`?maker=Bowhead#photos` and `?item=Sit-ski#photos`, with `&name=...` for an
organization or handcycle that may not be known here.

- **Saving answers**: `scripts/update-form.gs` runs in the spreadsheet (the
  steps are at its top). Its address goes in `updateForm` in `src/lib/site.ts`.
  Photos go to a private folder in the Google Drive of whoever set it up.
  If that is empty, the form asks people to e-mail their update instead.
- **Handcycles and pictures** come from the wiki, the `wiki` folder of the
  TheSciClub repository. After adding some there, run
  `pnpm handcycles ../TheSciClub/wiki` with a checkout of it and commit what it
  changes. The manufacturers listed first are at the top of
  `scripts/handcycles.mjs`.
- **Other sports' equipment and pictures** come from the wiki's guides: run
  `pnpm equipment ../TheSciClub/wiki` and commit what it changes.
- **What is known of each organization, grant, camp and piece of equipment** is
  read from the wiki when the form opens (`src/lib/update-form/wiki.ts`). Every
  build of the wiki writes it (`wiki/form-data.ts` there), so there is nothing to
  run here. The map's data in `src/data/` adds what only the map knows, and fills
  in if the wiki does not answer. Answers about grants, camps and equipment have
  an ID that begins with `GRANT-`, `CAMP-` or `item-`; the spreadsheet's "About"
  column calls them Organization or Handcycle, the only two its script knows.

## Old addresses

Redirects for old WordPress addresses live in `astro.config.mjs` under
`redirects`. GitHub Pages has no server redirects, so each one is a small page
that forwards the visitor. `public/CNAME` tells GitHub Pages the domain.

## Run it on your computer

```bash
pnpm install
pnpm dev        # http://localhost:4321
pnpm build      # makes dist/, what GitHub Pages publishes
```
