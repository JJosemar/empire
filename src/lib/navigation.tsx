import { Link as RouterLink, Outlet, useParams as useRouterParams, useRouter, useRouterState } from '@tanstack/react-router';
import { useCallback, useMemo, type ComponentProps } from 'react';

export { Outlet };
export function useNavigate() {
  const router = useRouter();
  return useCallback((to: string | number, options?: { replace?: boolean; state?: Record<string, unknown> }) => {
    if (typeof to === 'number') { router.history.go(to); return; }
    return router.navigate({ to, ...(options?.replace !== undefined ? { replace: options.replace } : {}) });
  }, [router]);
}
export function useParams() { return useRouterParams({ strict: false }); }
export function useLocation() {
  return useRouterState({ select: s => s.location });
}
export function useSearchParams() {
  const location = useLocation();
  const router = useRouter();
  const params = useMemo(() => new URLSearchParams(location.searchStr), [location.searchStr]);
  const setParams = useCallback((next: Record<string, string> | URLSearchParams, options?: { replace?: boolean }) => {
    const query = new URLSearchParams(next).toString();
    return router.navigate({ to: `${location.pathname}${query ? '?' + query : ''}`, ...(options?.replace !== undefined ? { replace: options.replace } : {}) });
  }, [router, location.pathname]);
  return [params, setParams] as const;
}
export function Link(props: Omit<ComponentProps<typeof RouterLink>, 'to'> & { to: string }) {
  return <RouterLink {...props} />;
}
