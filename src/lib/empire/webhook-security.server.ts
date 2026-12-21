import { createHmac, timingSafeEqual } from 'node:crypto';
export async function verifyWebhook(request: Request): Promise<boolean> {
 const secret = process.env['WEBHOOK_SECRET'];
 const signature = request.headers.get('x-webhook-signature') ?? request.headers.get('x-signature');
 if (!secret || !signature) return false;
 const expected = createHmac('sha256', secret).update(await request.clone().text()).digest('hex');
 const actualBytes = Buffer.from(signature.replace(/^sha256=/, ''));
 const expectedBytes = Buffer.from(expected);
 return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}
