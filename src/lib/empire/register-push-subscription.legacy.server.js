import { empireFetch } from "./transport.server";
import { createClient } from "@supabase/supabase-js";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version"
};
export const handler = async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  try {
    const supabaseUrl = process.env["SUPABASE_URL"];
    const anonKey = process.env["SUPABASE_ANON_KEY"];
    const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } }
    });
    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await userClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims?.sub) {
      return new Response(JSON.stringify({ error: "Invalid token" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const userId = claimsData.claims.sub;
    const { endpoint, p256dh, auth, user_agent } = await req.json();
    if (!endpoint || !p256dh || !auth) {
      return new Response(JSON.stringify({ error: "endpoint, p256dh, and auth are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const serviceClient = createClient(supabaseUrl, serviceKey);
    const { data: existing } = await serviceClient.from("push_subscriptions").select("id, user_id").eq("endpoint", endpoint).maybeSingle();
    let action;
    if (existing) {
      if (existing.user_id === userId) {
        await serviceClient.from("push_subscriptions").update({ p256dh, auth, user_agent: user_agent || null }).eq("id", existing.id);
        action = "updated";
      } else {
        await serviceClient.from("push_subscriptions").update({ user_id: userId, p256dh, auth, user_agent: user_agent || null }).eq("id", existing.id);
        action = "reclaimed";
      }
    } else {
      const { error: insertErr } = await serviceClient.from("push_subscriptions").insert({ user_id: userId, endpoint, p256dh, auth, user_agent: user_agent || null });
      if (insertErr) {
        console.error("Insert error:", insertErr);
        throw new Error(insertErr.message);
      }
      action = "created";
    }
    return new Response(JSON.stringify({ success: true, action }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("Error in register-push-subscription:", error);
    return new Response(JSON.stringify({ success: false, error: error.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
};
