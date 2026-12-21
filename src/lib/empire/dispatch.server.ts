import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database } from '@/integrations/supabase/types';

const handlers = {
 "ai-integration-assistant": () => import("./ai-integration-assistant.legacy.server.js"),
 "clickpay-integration": () => import("./clickpay-integration.legacy.server.js"),
 "create-notification": () => import("./create-notification.legacy.server.js"),
 "delete-user": () => import("./delete-user.legacy.server.js"),
 "e2payments-test-connection": () => import("./e2payments-test-connection.legacy.server.js"),
 "empire-pay-callback": () => import("./empire-pay-callback.legacy.server.js"),
 "empire-pay": () => import("./empire-pay.legacy.server.js"),
 "log-admin-access": () => import("./log-admin-access.legacy.server.js"),
 "login-guard": () => import("./login-guard.legacy.server.js"),
 "notify-webhook": () => import("./notify-webhook.legacy.server.js"),
 "paystack-test-connection": () => import("./paystack-test-connection.legacy.server.js"),
 "process-payment": () => import("./process-payment.legacy.server.js"),
 "register-push-subscription": () => import("./register-push-subscription.legacy.server.js"),
 "resend-facebook-events": () => import("./resend-facebook-events.legacy.server.js"),
 "send-facebook-conversion": () => import("./send-facebook-conversion.legacy.server.js"),
 "send-push-notification": () => import("./send-push-notification.legacy.server.js"),
 "stripe-create-session": () => import("./stripe-create-session.legacy.server.js"),
 "stripe-international-intent": () => import("./stripe-international-intent.legacy.server.js"),
 "stripe-test-connection": () => import("./stripe-test-connection.legacy.server.js"),
 "stripe-update-tx-customer": () => import("./stripe-update-tx-customer.legacy.server.js"),
 "stripe-webhook": () => import("./stripe-webhook.legacy.server.js"),
 "sync-users": () => import("./sync-users.legacy.server.js"),
 "trigger-api-integration": () => import("./trigger-api-integration.legacy.server.js"),
 "utmify-send-order": () => import("./utmify-send-order.legacy.server.js"),
 "validate-receipt-ai": () => import("./validate-receipt-ai.legacy.server.js"),
 "validate-receipt": () => import("./validate-receipt.legacy.server.js"),
 "webhook-receiver": () => import("./webhook-receiver.legacy.server.js"),
} as const;
const publicCheckout = new Set(['login-guard', 'process-payment', 'empire-pay', 'stripe-international-intent', 'stripe-create-session', 'stripe-update-tx-customer']);
const adminOnly = new Set(['sync-users', 'delete-user', 'log-admin-access']);
const external = new Set(['stripe-webhook', 'webhook-receiver', 'empire-pay-callback']);
function isHandler(name: string): name is keyof typeof handlers { return Object.hasOwn(handlers, name); }
const objectBody = z.record(z.unknown());

export async function dispatchEmpire(name: string, request: Request, isExternal: boolean): Promise<Response> {
 if (!isHandler(name) || (isExternal && !external.has(name))) return Response.json({ error: 'Serviço não encontrado.' }, { status: 404 });
 if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
 if (isExternal) {
   // External callbacks must present a signature even in provider test mode.
   if (name === 'stripe-webhook' && !request.headers.get('stripe-signature')) return Response.json({ error: 'Assinatura em falta.' }, { status: 401 });
   if (name !== 'stripe-webhook' && !request.headers.get('x-webhook-signature') && !request.headers.get('x-signature')) return Response.json({ error: 'Assinatura em falta.' }, { status: 401 });
   if (name !== 'stripe-webhook') {
     const { verifyWebhook } = await import('./webhook-security.server');
     if (!await verifyWebhook(request)) return Response.json({ error: 'Assinatura inválida.' }, { status: 401 });
   }
 } else if (!publicCheckout.has(name)) {
   const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
   if (!token) return Response.json({ error: 'Sessão em falta.' }, { status: 401 });
   const url = process.env['SUPABASE_URL'];
   const key = process.env['SUPABASE_PUBLISHABLE_KEY'] ?? process.env['SUPABASE_ANON_KEY'];
   if (!url || !key) return Response.json({ error: 'Serviço indisponível.' }, { status: 503 });
   const client = createClient<Database>(url, key, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
   const { data: { user } } = await client.auth.getUser(token);
   if (!user) return Response.json({ error: 'Sessão inválida.' }, { status: 401 });
   const { data: isAdmin } = await client.rpc('has_role', { _user_id: user.id, _role: 'admin' });
   if (adminOnly.has(name) && !isAdmin) return Response.json({ error: 'Acesso negado.' }, { status: 403 });
   const body = objectBody.safeParse(await request.clone().json().catch(() => null));
   if (!body.success) return Response.json({ error: 'Pedido inválido.' }, { status: 400 });
   const ownerId = body.data['user_id'] ?? body.data['userId'];
   if (ownerId && ownerId !== user.id && !isAdmin) return Response.json({ error: 'Acesso negado.' }, { status: 403 });
   const checkoutId = body.data['checkoutId'] ?? body.data['checkout_id'];
   if (typeof checkoutId === 'string' && !isAdmin) {
     const { data: checkout } = await client.from('checkouts').select('user_id').eq('id', checkoutId).maybeSingle();
     if (checkout?.user_id !== user.id) return Response.json({ error: 'Acesso negado.' }, { status: 403 });
   }
 }
 try {
   const module = await handlers[name]();
   return await module.handler(request);
 } catch (error) {
   console.error('Empire service failed:', name, error instanceof Error ? error.name : 'Unknown');
   return Response.json({ error: 'Não foi possível concluir o pedido.' }, { status: 500 });
 }
}
