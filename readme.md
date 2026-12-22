# PostHTML <img align="right" width="220" height="200" alt="PostHTML" src="https://raw.githubusercontent.com/posthtml/posthtml/master/logo.svg">

PostHTML transforms HTML and XML with JavaScript plugins. It parses a string into a tree, runs your plugins in order and renders the result when you read `result.html`.

[Documentation](https://github.com/posthtml/posthtml/tree/master/docs) · [Discussions](https://github.com/posthtml/posthtml/discussions) · [Report an issue](https://github.com/posthtml/posthtml/issues/new/choose)

## Install

Requires Node.js `^20.19.0 || >=22.12.0`.

```bash
npm i -D posthtml
```

See the [PostHTML 1.0 migration guide](https://github.com/posthtml/posthtml/blob/master/docs/migration-1.0.md) for the release candidate, plugin compatibility and changes to HTML parsing.

## Usage

Save the examples as `.mjs` files or set `"type": "module"` in `package.json`. For CommonJS, use `const posthtml = require('posthtml')`.

### Lazy-load selected images

Mark below-the-fold images with `data-lazy`. This plugin removes the marker and respects any existing `loading` value.

```js
import posthtml from 'posthtml'

const lazyImages = tree => tree.match({ tag: 'img', attrs: { 'data-lazy': true } }, node => {
  delete node.attrs['data-lazy']
  node.attrs.loading ??= 'lazy'
  return node
})

const input = '<img src="coast.jpg" alt="Rocky coast" data-lazy>'
const result = await posthtml([lazyImages]).process(input)
console.log(result.html)
```

```html
<img src="coast.jpg" alt="Rocky coast" loading="lazy">
```

`process()` returns a Promise by default. If every plugin is synchronous, use `process(input, { sync: true })` to get the result immediately.

### Build workflows

| Where you have HTML | Example |
| --- | --- |
| A file or shell pipeline | [Remove development-only markup with a Node.js CLI](#cli-remove-development-only-markup) |
| Vite entry points | [Remove test attributes during production builds](#strip-test-attributes-from-production-html-with-vite) |
| Static output from Astro, Next.js or Nuxt | [Check every page for duplicate IDs with Node.js or `tsx`](docs/integrations.md#check-a-static-export) |
| Eleventy pages | [Lazy-load embedded videos after template rendering](docs/integrations.md#transform-eleventy-pages) |
| MJML email | [Make links absolute before sending](docs/integrations.md#prepare-links-in-mjml-email) |

### CLI: remove development-only markup

Save this as `strip-dev.mjs`. It reads one UTF-8 document from a file or standard input, removes elements marked `data-dev-only` along with their contents, and writes the HTML to standard output.

```js
import { readFile } from 'node:fs/promises'
import { text } from 'node:stream/consumers'
import posthtml from 'posthtml'

const file = process.argv[2]
const input = file ? await readFile(file, 'utf8') : await text(process.stdin)
const stripDev = tree => tree.match({ attrs: { 'data-dev-only': true } }, () => '')

const result = await posthtml([stripDev]).process(input)
process.stdout.write(result.html)
```

```sh
printf '%s\n' '<main>Hello</main><aside data-dev-only>Debug</aside>' | node strip-dev.mjs
# <main>Hello</main>

node strip-dev.mjs index.html > index.prod.html
```

### Include a shared header in a static page

Create `header.html` next to your script with `<header>Site navigation</header>`. Read it once in the async plugin. The callbacks passed to `tree.match()` and `tree.walk()` run synchronously.

```js
import { readFile } from 'node:fs/promises'
import posthtml from 'posthtml'

async function includeHeader(tree) {
  const header = await readFile(new URL('./header.html', import.meta.url), 'utf8')
  tree.match({ tag: 'site-header' }, () => tree.parser(header.trim()))
}

const page = '<site-header></site-header><main>Welcome</main>'
const result = await posthtml([includeHeader]).process(page)
console.log(result.html)
```

```html
<header>Site navigation</header><main>Welcome</main>
```

### Strip test attributes from production HTML with Vite

In an existing Vite project, add this plugin to `vite.config.mjs`. It runs on HTML entry points during `vite build`. The dev server keeps `data-testid` for browser tests.

```js
import posthtml from 'posthtml'

const stripTestIds = tree => tree.walk(node => {
  if (node.attrs) delete node.attrs['data-testid']
  return node
})

export default {
  plugins: [{
    name: 'strip-html-test-ids',
    apply: 'build',
    async transformIndexHtml(html) {
      const result = await posthtml([stripTestIds]).process(html)
      return result.html
    }
  }]
}
```

### Set the page language after server-side rendering

For a server that returns a complete HTML document, set `lang` on the root element and send a matching `Content-Language` header. Install `posthtml` as a production dependency for this use case.

```js
import posthtml from 'posthtml'

export function pageResponse(html, locale) {
  const lang = locale === 'fr' ? 'fr' : 'en'
  const setLanguage = tree => tree.match({ tag: 'html' }, node => {
    node.attrs = { ...node.attrs, lang }
    return node
  })

  const result = posthtml([setLanguage]).process(html, { sync: true })
  return new Response(result.html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Language': lang }
  })
}
```

### Report missing image descriptions in CI

Save this as `check-alt.mjs` and run `node check-alt.mjs dist/index.html`. It reports each missing `alt` with its line and column and exits with a nonzero status. Decorative images with `alt=""` pass.

```js
import { readFile } from 'node:fs/promises'
import posthtml from 'posthtml'

const file = process.argv[2]
const checkAlt = tree => tree.match({ tag: 'img' }, node => {
  if (node.attrs?.alt === undefined) {
    const { line, column } = node.location.start
    tree.messages.push(`${file}:${line}:${column} Missing alt attribute`)
  }
  return node
})

const input = await readFile(file, 'utf8')
const { messages } = await posthtml([checkAlt]).process(input, {
  sourceLocations: true,
  lowerCaseTags: true,
  lowerCaseAttributeNames: true
})

for (const message of messages) console.error(message)
if (messages.length) process.exitCode = 1
```

Add `"check:html": "node check-alt.mjs dist/index.html"` to `scripts` in `package.json`. Run `npm run check:html` or `pnpm run check:html` after the build.

### Directives

Keep PHP instructions intact when processing a template:

```js
import posthtml from 'posthtml'

const result = await posthtml().process('<p><?php echo $article; ?></p>', {
  directives: [{ name: '?php', start: '<', end: '>' }]
})
console.log(result.html)
```

```html
<p><?php echo $article; ?></p>
```

## Custom parser and renderer

PostHTML uses [posthtml-parser](https://github.com/posthtml/posthtml-parser) and [posthtml-render](https://github.com/posthtml/posthtml-render) by default. Pass `parser` or `render` in the [process options](docs/core.md) to replace them.

## Plugins

Browse the [plugin catalog](https://posthtml.github.io/posthtml-plugins/) or learn [how to write a plugin](https://github.com/posthtml/posthtml/blob/master/docs/plugins/index.md).

## Contributing

Use Node.js 24 from `.nvmrc` and run `npm run check`. See the [contributor guide](https://github.com/posthtml/posthtml/blob/master/.github/contributing.md) for commands and releases, and [AGENTS.md](https://github.com/posthtml/posthtml/blob/master/AGENTS.md) for coordinated work on PostHTML, its parser and renderer.

## Contributors

[View all contributors on GitHub](https://github.com/posthtml/posthtml/graphs/contributors).
