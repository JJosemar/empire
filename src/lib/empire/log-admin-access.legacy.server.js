import { empireFetch } from "./transport.server";
import { createClient } from "@supabase/supabase-js";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"
};
export const handler = async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "0.0.0.0";
    const userAgent = req.headers.get("user-agent") || null;
    const supabaseAdmin = createClient(process.env["SUPABASE_URL"], process.env["SUPABASE_SERVICE_ROLE_KEY"]);
    let actorId = "00000000-0000-0000-0000-000000000000";
    let email = null;
    const authHeader = req.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      try {
        const token = authHeader.replace("Bearer ", "");
        const { data } = await supabaseAdmin.auth.getUser(token);
        if (data?.user) {
          actorId = data.user.id;
          email = data.user.email || null;
        }
      } catch {}
    }
    await supabaseAdmin.from("admin_audit_log").insert({
      actor_id: actorId,
      action: "admin_login_page_viewed",
      ip_address: ip,
      user_agent: userAgent,
      details: { path: "/admin/login", email }
    });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (err) {
    console.error("Log admin access error:", err);
    return new Response(JSON.stringify({ ok: false }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
};
