import { useLoaderData } from 'react-router-dom';

import { findPost } from '../../../content/blog';
import { PageLayout } from './PageLayout';

const bodies = import.meta.glob<string>('../../../content/guides/*.md', { import: 'default' });

export interface GuideData {
  readonly slug: string;
  readonly html: string;
}

export async function loadGuide(slug: string | undefined): Promise<GuideData> {
  const load = slug && findPost(slug) ? bodies[`../../../content/guides/${slug}.md`] : undefined;
  // React Router turns a thrown Response into its 404 state.
  // eslint-disable-next-line @typescript-eslint/only-throw-error
  if (!slug || !load) throw new Response('Guida non trovata', { status: 404 });
  return { slug, html: await load() };
}

export function GuidePage() {
  const { slug, html } = useLoaderData<GuideData>();
  const guide = findPost(slug);

  return (
    <PageLayout heading={guide?.title ?? 'Guida'} lede={guide?.summary ?? ''}>
      {/* The HTML comes only from this repository's own Markdown, compiled at build time. */}
      <article className="prose" dangerouslySetInnerHTML={{ __html: html }} />
    </PageLayout>
  );
}
