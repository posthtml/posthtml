# Build workflows

Install `posthtml` directly in the project that runs your plugin. These examples
use ES modules. A build tool may have its own version of PostHTML; leave its
dependency tree intact.

## Check a static export

Duplicate IDs can send fragment links or form labels to the wrong element.
Run this check on the generated HTML, after layouts and components have been
combined. It reads each page without rewriting the files.

Save as `scripts/check-ids.mjs`:

```js
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import posthtml from 'posthtml'

const root = process.argv[2] ?? 'dist'
const entries = await readdir(root, { recursive: true, withFileTypes: true })
const pages = entries.filter(entry => entry.isFile() && entry.name.endsWith('.html'))
if (!pages.length) throw new Error(`No HTML pages in ${root}`)

for (const page of pages) {
  const file = join(page.parentPath, page.name)
  const input = await readFile(file, 'utf8')
  const ids = new Set()

  await posthtml([tree => {
    tree.walk(node => {
      const id = node.attrs?.id
      if (id) {
        if (ids.has(id)) {
          console.error(`${file}: duplicate id="${id}"`)
          process.exitCode = 1
        }
        ids.add(id)
      }
      return node
    })
  }]).process(input)
}
```

Add a script to your existing `package.json`:

```json
{
  "scripts": {
    "check:html": "node scripts/check-ids.mjs"
  }
}
```

Run the check after the build. Pass the directory that contains the static
pages if you changed the default output path.

| Build | Command |
| --- | --- |
| [Astro static build](https://docs.astro.build/en/reference/configuration-reference/#outdir) or Vite | `npm run check:html -- dist` |
| [Next.js with `output: 'export'`](https://nextjs.org/docs/app/guides/static-exports) | `npm run check:html -- out` |
| [Nuxt with `nuxt generate`](https://nuxt.com/docs/4.x/getting-started/deployment) | `npm run check:html -- .output/public` |

With pnpm, use `pnpm run check:html dist`. For a TypeScript project using
`tsx`, save the same code as `scripts/check-ids.mts` and change the script
to `"check:html": "tsx scripts/check-ids.mts"`. In a monorepo, run this task
after the site package's build so the HTML is available.

## Transform Eleventy pages

Use an [Eleventy transform](https://www.11ty.dev/docs/transforms/) to add
`loading="lazy"` to embedded video frames generated from Markdown. The
transform preserves explicit loading preferences and passes through feeds,
JSON and pages with no output path.

In an Eleventy 3 project, add this to `eleventy.config.mjs`:

```js
import posthtml from 'posthtml'

const lazyFrames = tree => tree.match({ tag: 'iframe' }, node => {
  node.attrs ??= {}
  node.attrs.loading ??= 'lazy'
  return node
})

export default function (eleventyConfig) {
  eleventyConfig.addTransform('lazy-frames', async function (content) {
    if (!(this.page.outputPath || '').endsWith('.html')) return content
    const result = await posthtml([lazyFrames]).process(content)
    return result.html
  })
}
```

Use a regular function for the transform so Eleventy can supply `this.page`.
For example, `<iframe src="/demo"></iframe>` becomes
`<iframe src="/demo" loading="lazy"></iframe>`.

## Prepare links in MJML email

An email client has no site origin for a link like `/offers`. After
[MJML](https://mjml.io/) renders the email, prefix root-relative links with
your site origin. Keep absolute URLs, `//` URLs, `mailto:` links and anchors
unchanged.

In a project with `mjml@5` and `posthtml`, save this as `email.mjs`:

```js
import mjml2html from 'mjml'
import posthtml from 'posthtml'

const source = `<mjml><mj-body><mj-section><mj-column>
  <mj-text><a href="/offers">See offers</a></mj-text>
</mj-column></mj-section></mj-body></mjml>`

const { html } = await mjml2html(source, { validationLevel: 'strict' })
const absoluteLinks = tree => tree.match({ tag: 'a' }, node => {
  const href = node.attrs?.href
  if (href?.startsWith('/') && !href.startsWith('//')) {
    node.attrs.href = `https://example.com${href}`
  }
  return node
})

const result = await posthtml([absoluteLinks]).process(html)
console.log(result.html)
```

Run `node email.mjs > email.html`. The generated email now links to
`https://example.com/offers`. Use your own origin before sending.
