declare module '*.legacy.server.js' {
 export const handler: (request: Request) => Promise<Response>;
}
