import posthtml from 'posthtml';
import { parser } from 'posthtml-parser';
import { render } from 'posthtml-render';

const processor = posthtml([
  tree => {
    tree.walk(node => node);
    return tree;
  }
]);
const output = await processor.process('<p>Hello</p>', { parser, render });
const html: string = output.html;
void html;

// @ts-expect-error Sync mode is a boolean option.
processor.process('<p>Hello</p>', { sync: 'yes' });

// Sync mode returns the result directly.
const syncResult = processor.process('<p>Hello</p>', { sync: true });
const syncHtml: string = syncResult.html;
void syncHtml;
// @ts-expect-error Sync mode does not return a Promise.
void processor.process('<p>Hello</p>', { sync: true }).then;
const asyncResult: Promise<posthtml.Result<unknown>> = processor.process('<p>Hello</p>', { sync: false });
void asyncResult;
// Options passed through from callers keep the Promise type unless sync is literally true.
declare const userOptions: posthtml.Options;
void processor.process('<p>Hello</p>', { ...userOptions, parser }).then(result => result.html);
const forcedSync: posthtml.Result<unknown> = processor.process('<p>Hello</p>', { ...userOptions, sync: true });
void forcedSync;

// Parser and render options are accepted.
processor.process('<image/>', {
  xmlMode: true,
  recognizeSelfClosing: true,
  directives: [{ name: '?php', start: '<', end: '>' }],
  sourceLocations: true,
  singleTags: ['image', /^x-/],
  closingSingleTag: 'slash',
  quoteAllAttributes: false
});
// @ts-expect-error Unknown closing format.
processor.process('<br>', { closingSingleTag: 'self' });

// Callbacks may remove or replace nodes.
posthtml([
  tree => {
    tree.match({ tag: 'p' }, () => null);
    tree.match({ tag: 'p' }, () => false);
    tree.match({ tag: 'p' }, () => '');
    tree.match({ tag: 'p' }, () => undefined);
    tree.walk(node => (node.tag === 'script' ? 'text' : node));
    tree.walk(node => [node, { tag: 'hr', attrs: undefined }]);
    // @ts-expect-error Numbers are not nodes.
    tree.walk(() => 1);
  }
]);

// A tree returned by the parser can be processed without parsing it again.
const preParsed = parser('prefix <p>Hello</p>');
const preParsedAsync: Promise<posthtml.Result<unknown>> = processor.process(preParsed, { skipParse: true });
const preParsedSync: posthtml.Result<unknown> = processor.process(preParsed, { skipParse: true, sync: true });
void preParsedAsync;
void preParsedSync;
// @ts-expect-error Array input is not valid when parsing is enabled.
processor.process(preParsed);
// @ts-expect-error Array input is not valid when skipParse is false.
processor.process(preParsed, { skipParse: false });

// Keep the existing fallback signature available to wrappers using Parameters.
const forwardedArgs: Parameters<typeof processor.process> = ['<p>Hello</p>'];
void processor.process(...forwardedArgs).then(result => result.html);
