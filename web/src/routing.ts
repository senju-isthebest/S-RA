export type PublicRoute = 'landing' | 'login' | 'app' | 'not-found';
export type AppSection = 'dashboard' | 'analytics' | 'library' | 'reader' | 'exams' | 'flashcards' | 'notes' | 'toolbox' | 'security' | 'owner';

const APP_SECTIONS: AppSection[] = ['dashboard', 'analytics', 'library', 'reader', 'exams', 'flashcards', 'notes', 'toolbox', 'security', 'owner'];

export interface RouteLocation {
  pathname: string;
  search: string;
  hash: string;
}

export type RouteResolution =
  | { page: Exclude<PublicRoute, 'app'> }
  | { page: 'app' }
  | { page: 'redirect'; to: string };

export function getRoutePage(pathname: string): PublicRoute {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (normalized === '/') return 'landing';
  if (normalized === '/login') return 'login';
  if (normalized === '/app' || normalized.startsWith('/app/')) return 'app';
  return 'not-found';
}

export function getAppSection(pathname: string): AppSection | undefined {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (normalized === '/app') return 'dashboard';
  const section = normalized.slice('/app/'.length) as AppSection;
  return APP_SECTIONS.includes(section) && normalized === `/app/${section}` ? section : undefined;
}

export function appPathForSection(section: AppSection): string {
  return section === 'dashboard' ? '/app' : `/app/${section}`;
}

export function safeAppDestination(candidate: string | null | undefined): string {
  if (!candidate || !candidate.startsWith('/') || candidate.startsWith('//') || candidate.includes('\\')) {
    return '/app';
  }
  try {
    const destination = new URL(candidate, 'https://sora.invalid');
    if (destination.origin !== 'https://sora.invalid' || getRoutePage(destination.pathname) !== 'app') return '/app';
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return '/app';
  }
}

export function getLoginDestination(search: string): string {
  return safeAppDestination(new URLSearchParams(search).get('next'));
}

export function resolveRoute(location: RouteLocation, authenticated: boolean): RouteResolution {
  const page = getRoutePage(location.pathname);
  if (page === 'app' && !authenticated) {
    const destination = `${location.pathname}${location.search}${location.hash}`;
    return { page: 'redirect', to: `/login?next=${encodeURIComponent(destination)}` };
  }
  if (page === 'login' && authenticated) {
    return { page: 'redirect', to: getLoginDestination(location.search) };
  }
  if (page === 'app' && !getAppSection(location.pathname)) return { page: 'not-found' };
  return { page };
}
