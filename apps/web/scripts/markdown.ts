import { marked } from 'marked';
import type { Plugin } from 'vite';

/** Turns the repository's own Markdown guides into HTML strings, so no parser ships to visitors. */
export function markdownPlugin(): Plugin {
  return {
    name: 'atlas-markdown',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('.md')) return undefined;
      const html = marked.parse(code, { async: false });
      return { code: `export default ${JSON.stringify(html)};`, map: null };
    },
  };
}
