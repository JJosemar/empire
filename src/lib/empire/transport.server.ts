export async function empireFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
 const url = new URL(input instanceof Request ? input.url : input.toString());
 const match = url.pathname.match(/^\/functions\/v1\/([a-z0-9-]+)$/);
 if (match?.[1]) {
   const { dispatchEmpire } = await import('./dispatch.server');
   return dispatchEmpire(match[1], new Request(url, init), false);
 }
 return fetch(input, init);
}
