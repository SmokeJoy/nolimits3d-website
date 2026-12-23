import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

import { findPost } from '../../content/blog';
import { pageMeta } from './navigation';

export function titleFor(pathname: string): string {
  if (pathname === '/') return pageMeta['/']?.title ?? 'NoLimits3D';
  const title = pageMeta[pathname]?.title ?? findPost(pathname.replace('/blog/', ''))?.title;
  return title ? `${title} · NoLimits3D` : 'NoLimits3D';
}

export function useDocumentTitle(): void {
  const { pathname } = useLocation();

  useEffect(() => {
    document.title = titleFor(pathname);
  }, [pathname]);
}
