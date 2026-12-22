# Plugins

A PostHTML plugin receives the HTML tree. It can run synchronously, return a
Promise or take a second argument for a completion callback. Save each example
as a separate ES module and pass the exported function to `posthtml([plugin])`.

## Synchronous

```js
export default function wrapImages(tree) {
  tree.match({ tag: 'img' }, node => ({
    tag: 'span',
    attrs: { class: 'img-wrapper' },
    content: node
  }))
}
```

## Asynchronous

For a callback-based API, declare both `tree` and `done`. This plugin reads a
local build ID and adds it to the root element. It calls `done` once, even
when the document contains no `<html>` tag.

```js
import { readFile } from 'node:fs'

export default function stampBuild(tree, done) {
  readFile(new URL('./build-id.txt', import.meta.url), 'utf8', (error, id) => {
    if (error) return done(error)

    tree.match({ tag: 'html' }, node => {
      node.attrs = { ...node.attrs, 'data-build': id.trim() }
      return node
    })
    done(null, tree)
  })
}
```

## Asynchronous with async/await

`walk` and `match` callbacks are synchronous. Await the data in the plugin
before visiting nodes. For example, use a build manifest such as
`{"/logo.svg": "/assets/logo.8a9b.svg"}` to update asset URLs.

```js
import { readFile } from 'node:fs/promises'

export default async function assetUrls(tree) {
  const file = new URL('./assets.json', import.meta.url)
  const assets = JSON.parse(await readFile(file, 'utf8'))

  tree.match({ tag: 'img' }, node => {
    const src = node.attrs?.src
    if (src && Object.hasOwn(assets, src)) node.attrs.src = assets[src]
    return node
  })
}
```

## Return values

### From a plugin

| Plugin returns | Result |
| --- | --- |
| nothing (`undefined`) or another falsy value | the same tree is passed on, with all changes made in place |
| a tree (array or node) | the returned tree replaces the current one |
| a Promise | its resolved value follows the same rules |

Async callback plugins (`(tree, cb)`) follow the same rules for the value passed
to `cb(err, result)`.

Changing the tree in place and returning nothing is enough in most plugins. If a
plugin returns a new tree, changes made to the old tree are kept only if they
are part of the new one.

### From `walk` and `match` callbacks

The callback return value **always** replaces the node, so return the node even
if it was changed in place.

| Callback returns | Result |
| --- | --- |
| the node | the node is kept, with all changes made in place |
| a new node or a string | replaces the node |
| an array of nodes and strings | replaces the node with several nodes |
| `null`, `undefined`, `false` or `''` | omits the node from rendered HTML |

The returned value stays in the tree until rendering. Use `''` to remove a
node when another plugin will call `match()`: matching an object against a
`null` entry can throw. `walk()` also visits text nodes, so return them too:

```js
export default function removeDrafts(tree) {
  tree.walk(node => {
    if (node?.attrs?.['data-remove'] !== undefined) return ''
    return node
  })
}
```

Returned nodes are walked again. Do not put the current node back into an
array (`[node, extra]` or `{ tag: 'span', content: [node] }`): the callback
would match it again forever. To wrap a node, pass it as the content directly:
`{ tag: 'span', content: node }`.

## Messages

A plugin can report file dependencies to the build tool through `result.messages`.

```js
export default function trackHeader(tree) {
  tree.messages.push({
    type: 'dependency',
    file: 'header.html',
    from: tree.options.from
  })
}
```

## parser

Use `tree.parser` to turn a trusted HTML fragment into nodes so later plugins
can transform them.

```js
export default function addLogo(tree) {
  const logo = '<img src="/logo.svg" alt="Example">'
  tree.match({ tag: 'site-logo' }, () => tree.parser(logo))
}
```

## render

Use `tree.render` to collect serialized SVGs while keeping them on the page.

```js
export default function collectIcons(tree) {
  tree.match({ tag: 'svg' }, node => {
    tree.messages.push({ type: 'icon', html: tree.render([node]) })
    return node
  })
}
```
