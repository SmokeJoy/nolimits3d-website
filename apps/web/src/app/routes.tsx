import { Navigate, type RouteObject } from 'react-router-dom';

import { AppShell } from './AppShell';
import { SegmentErrorBoundary } from './SegmentErrorBoundary';
import { services } from '../content/site';
import { NotFound } from '../routes/NotFound';
import { redirects } from '../routes/public/navigation';
import { PublicHome } from '../routes/public/PublicHome';

/**
 * Only the homepage loads eagerly; every other page is a separate chunk.
 * `account` and `command` are separate segments that no public page links to.
 */
const publicError = <SegmentErrorBoundary segment="public" />;

const pages: readonly RouteObject[] = [
  {
    path: 'servizi',
    lazy: async () => ({
      Component: (await import('../routes/public/pages/ServiziPage')).ServiziPage,
    }),
  },
  ...services.map((service): RouteObject => ({
    path: service.path.slice(1),
    lazy: async () => ({
      Component: (await import('../routes/public/pages/ServicePage')).ServicePage,
    }),
  })),
  {
    path: 'realizzazioni',
    lazy: async () => ({
      Component: (await import('../routes/public/pages/RealizzazioniPage')).RealizzazioniPage,
    }),
  },
  {
    path: 'materiali',
    lazy: async () => ({
      Component: (await import('../routes/public/pages/MaterialiPage')).MaterialiPage,
    }),
  },
  {
    path: 'blog',
    lazy: async () => ({ Component: (await import('../routes/public/pages/BlogPage')).BlogPage }),
  },
  {
    path: 'blog/:slug',
    lazy: async () => {
      const { GuidePage, loadGuide } = await import('../routes/public/pages/GuidePage');
      return {
        Component: GuidePage,
        loader: ({ params }: { params: { slug?: string } }) => loadGuide(params.slug),
      };
    },
  },
  {
    path: 'eventi',
    lazy: async () => ({
      Component: (await import('../routes/public/pages/EventiPage')).EventiPage,
    }),
  },
  {
    path: 'nolimits3d/chi-siamo',
    lazy: async () => ({
      Component: (await import('../routes/public/pages/ChiSiamoPage')).ChiSiamoPage,
    }),
  },
  {
    path: 'nolimits3d/contatti',
    lazy: async () => ({
      Component: (await import('../routes/public/pages/ContattiPage')).ContattiPage,
    }),
  },
  {
    path: 'realizza/richiedi-progetto',
    lazy: async () => ({
      Component: (await import('../routes/public/pages/RichiediProgettoPage')).RichiediProgettoPage,
    }),
  },
  {
    path: 'legal',
    lazy: async () => ({ Component: (await import('../routes/public/pages/LegalPage')).LegalPage }),
  },
  {
    path: 'printflow',
    handle: { status: 'Coming Soon' },
    lazy: async () => ({
      Component: (await import('../routes/public/pages/PrintFlowPage')).PrintFlowPage,
    }),
  },
];

export const appRoutes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <PublicHome />, errorElement: publicError },
      ...pages.map((page) => ({ ...page, errorElement: publicError })),
      ...Object.entries(redirects).map(([from, to]) => ({
        path: from.slice(1),
        element: <Navigate to={to} replace />,
      })),
      {
        path: 'account',
        errorElement: <SegmentErrorBoundary segment="account" />,
        lazy: async () => ({
          Component: (await import('../routes/account/AccountHome')).AccountHome,
        }),
      },
      {
        path: 'command',
        errorElement: <SegmentErrorBoundary segment="command" />,
        lazy: async () => ({
          Component: (await import('../routes/command/CommandBoundary')).CommandBoundary,
        }),
      },
      { path: '*', element: <NotFound /> },
    ],
  },
];
