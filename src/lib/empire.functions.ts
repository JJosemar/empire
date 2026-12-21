import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { z } from 'zod';
export const invokeEmpireFunction = createServerFn({ method: 'POST' })
 .inputValidator(z.object({ name: z.string().regex(/^[a-z0-9-]+$/), body: z.string() }))
 .handler(async ({ data }) => {
   const { dispatchEmpire } = await import('./empire/dispatch.server');
   const original = getRequest();
   const request = new Request(new URL('/api/empire/' + data.name, original.url), { method: 'POST', headers: original.headers, body: data.body });
   const response = await dispatchEmpire(data.name, request, false);
   return { ok: response.ok, body: await response.text(), message: response.ok ? '' : 'Não foi possível concluir o pedido.' };
 });
