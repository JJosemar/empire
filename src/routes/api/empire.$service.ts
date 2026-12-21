import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/api/empire/$service')({
 server: { handlers: {
  POST: async ({ request, params }) => { const { dispatchEmpire } = await import('@/lib/empire/dispatch.server'); return dispatchEmpire(params.service, request, false); },
 } },
});
