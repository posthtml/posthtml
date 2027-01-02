const { it, describe } = require('mocha')
const { expect } = require('chai')

const posthtml = require('../lib')

const html = '<div class="messages">Messages</div>'
const expected = '<new-root><div class="messages">Messages</div></new-root>'
const messages = [
  {
    type: 'dependency',
    file: './path/to/1.html',
    from: undefined
  },
  {
    type: 'dependency',
    file: './path/to/2.html',
    from: undefined
  }
]

function test (html, done) {
  posthtml()
    .use(tree => {
      tree.messages.push({
        type: 'dependency',
        file: './path/to/1.html',
        from: tree.options.from
      })
      return tree
    })
    .use(tree => {
      tree.messages.push({
        type: 'dependency',
        file: './path/to/2.html',
        from: tree.options.from
      })

      return tree
    })
    .use(tree => ({
      tag: 'new-root',
      content: tree
    }))
    .process(html)
    .then(result => {
      expect(expected).to.eql(result.html)
      expect(messages).to.eql(result.messages)

      done()
    })
    .catch(error => {
      done(error)
    })
}

describe('Messages', () => {
  it('should expose messages via result.messages', done => {
    test(html, done)
  })

  it('should isolate messages between synchronous process() calls', () => {
    const ph = posthtml([tree => {
      tree.messages.push({ type: 'dependency', file: tree.options.from })
      return tree
    }])

    const first = ph.process('<p>one</p>', { sync: true, from: 'one.html' })
    const second = ph.process('<p>two</p>', { sync: true, from: 'two.html' })
    const empty = ph.process([{ tag: 'p' }], { sync: true, skipParse: true, from: 'three.html' })

    expect(first.messages).to.eql([{ type: 'dependency', file: 'one.html' }])
    expect(second.messages).to.eql([{ type: 'dependency', file: 'two.html' }])
    expect(empty.messages).to.eql([{ type: 'dependency', file: 'three.html' }])
    expect(first.messages).not.to.equal(second.messages)
    expect(ph.messages).to.equal(empty.messages)
  })

  it('should isolate messages between concurrent asynchronous process() calls', async () => {
    const ph = posthtml([
      async tree => {
        tree.messages.push({ type: 'start', file: tree.options.from })
        await new Promise(resolve => setTimeout(resolve, tree.options.delay))
        return tree
      },
      tree => {
        tree.messages.push({ type: 'end', file: tree.options.from })
        return { tag: 'div', content: tree }
      }
    ])

    const [first, second] = await Promise.all([
      ph.process('<p>one</p>', { delay: 10, from: 'one.html' }),
      ph.process('<p>two</p>', { delay: 1, from: 'two.html' })
    ])

    expect(first.messages).to.eql([
      { type: 'start', file: 'one.html' },
      { type: 'end', file: 'one.html' }
    ])
    expect(second.messages).to.eql([
      { type: 'start', file: 'two.html' },
      { type: 'end', file: 'two.html' }
    ])
  })

  it('should return no messages for a call without plugins after a call with messages', () => {
    const ph = posthtml([tree => {
      tree.messages.push({ type: 'warning' })
      return tree
    }])
    const first = ph.process('<p>one</p>', { sync: true })
    ph.plugins = []

    expect(ph.process('<p>two</p>', { sync: true }).messages).to.eql([])
    expect(first.messages).to.eql([{ type: 'warning' }])
  })
})
