import { empireFetch } from "./transport.server";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type" };
export const handler = async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });
  try {
    const { client_id, client_secret, wallet_id } = await req.json();
    if (!client_id || !client_secret || !wallet_id) {
      return new Response(JSON.stringify({ ok: false, error: "Client ID, Client Secret e Wallet ID são obrigatórios" }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const tokenRes = await empireFetch("https://e2payments.explicador.co.mz/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        grant_type: "client_credentials",
        client_id,
        client_secret,
        scope: "*"
      })
    });
    const data = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !data?.access_token) {
      return new Response(JSON.stringify({ ok: false, error: data?.message || data?.error_description || `e2Payments respondeu ${tokenRes.status}` }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    return new Response(JSON.stringify({ ok: true, wallet_id, token_type: data.token_type, expires_in: data.expires_in }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: e.message }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
};
