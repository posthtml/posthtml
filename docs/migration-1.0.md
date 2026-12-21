# Migrating from PostHTML 0.17 to 1.0

The 1.0 candidate uses the direct PostHTML parser and the JavaScript renderer.
An application that installs only PostHTML gets three production packages:
`posthtml`, `posthtml-parser` and `posthtml-render`. Plugins may bring their own
versions of these packages.

## Try the release candidate

Once the candidate is published, test it on a branch with your existing
templates and plugins. Keep your package manifest and lockfile together so you
can restore the previous installation.

```sh
npm install --save-dev --save-exact posthtml@1.0.0-rc.1
npm ls posthtml posthtml-parser posthtml-render
```

The candidate pins `posthtml-parser@1.0.0-rc.1` and
`posthtml-render@4.0.0-rc.1`. If you already depend on either package directly,
align that dependency as well. Check peer ranges before updating plugins.
Older plugins can rely on a different export shape; avoid forcing a single
parser version throughout the dependency tree.

Node.js support remains `^20.19.0 || >=22.12.0`. The CommonJS factory and
native ESM default import are unchanged. Existing sync, Promise and callback
plugins keep their signatures.

## Imports and custom parsers

Replace deep imports from `posthtml-parser/dist` and `posthtml-render/dist`
with package-root imports. Only applications that use these APIs directly
need to install the individual packages.

```js
import posthtml from 'posthtml'
import { parser } from 'posthtml-parser'
import { render } from 'posthtml-render'

const result = await posthtml().process('<p>Hello</p>', { parser, render })
console.log(result.html)
```

The new parser accepts a complete string. Passing the old `Tokenizer`
constructor to it throws `PPE_UNSUPPORTED`. To keep a custom tokenizer during
migration, install `posthtml-parser-legacy@npm:posthtml-parser@0.13.2` and pass
an adapter for the calls that need it:

```js
import posthtml from 'posthtml'
import { parser as legacy } from 'posthtml-parser-legacy'
import MyTokenizer from './my-tokenizer.js'

const result = await posthtml().process('<p>Hello</p>', {
  parser: (source, options) => legacy(source, { ...options, Tokenizer: MyTokenizer })
})
```

## Compare plugin input and rendered HTML

Check parent/child relationships, text boundaries and source locations before
rendering. Then compare the final output. Pay particular attention to:

- **Forms:** a button with `selectedcontent` stays inside its `select`.
  The parser preserves the source and leaves populating `selectedcontent`
  to the browser.
- **Omitted or incomplete tags:** adjacent table cells and sections, lists and
  paragraphs can now become siblings. Incomplete tags no longer leak fragments
  as trailing text.
- **SVG and MathML:** mixed-case roots switch to foreign content. CDATA on a
  foreign element such as `mi` or `foreignObject` keeps its markers as text.
  Inside an HTML child it becomes a comment through the first `>`. Plugins
  may now see elements previously hidden inside a comment.
- **XML feeds:** set `xmlMode: true` when processing XML. To read a CDATA
  section as plain text in HTML mode, use `recognizeCDATA: true`.
- **Attributes:** compare JSON-like values, embedded quotes and template
  expressions under the quote settings you use. The renderer retains the
  apostrophe fix from 3.1.3.

Report differences with a minimal input, parser and renderer options, plugin
order, both outputs and the versions from `npm ls`.
