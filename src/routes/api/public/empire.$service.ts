import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/api/public/empire/$service')({
 server: { handlers: {
  GET: async ({ request, params }) => { const { dispatchEmpire } = await import('@/lib/empire/dispatch.server'); return dispatchEmpire(params.service, request, true); },
  POST: async ({ request, params }) => { const { dispatchEmpire } = await import('@/lib/empire/dispatch.server'); return dispatchEmpire(params.service, request, true); },
  OPTIONS: () => new Response(null, { status: 204 }),
 } },
});
