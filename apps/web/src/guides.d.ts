/** Guides are Markdown files turned into HTML at build time (`scripts/markdown.ts`). */
declare module '*.md' {
  const html: string;
  export default html;
}
