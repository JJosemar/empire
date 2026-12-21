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
    const { email, password } = await req.json();
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "0.0.0.0";
    if (!email || !password) {
      return new Response(JSON.stringify({
        error: "missing_fields",
        message: "Email e password são obrigatórios."
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const supabaseAdmin = createClient(process.env["SUPABASE_URL"], process.env["SUPABASE_SERVICE_ROLE_KEY"]);
    const { data: rateCheck, error: rateError } = await supabaseAdmin.rpc("check_rate_limit", {
      _email: email,
      _ip: ip
    });
    if (rateError) {
      console.error("Rate limit check error:", rateError);
    }
    if (rateCheck && !rateCheck.allowed) {
      await supabaseAdmin.from("admin_audit_log").insert({
        actor_id: "00000000-0000-0000-0000-000000000000",
        action: "login_rate_limited",
        target_user_id: null,
        ip_address: ip,
        user_agent: req.headers.get("user-agent"),
        details: { email, reason: rateCheck.reason }
      });
      return new Response(JSON.stringify({
        error: "rate_limit_exceeded",
        message: "Demasiadas tentativas. Aguarde antes de tentar novamente.",
        lockout_until: rateCheck.lockout_until
      }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const startTime = Date.now();
    const { data, error } = await supabaseAdmin.auth.signInWithPassword({ email, password });
    await supabaseAdmin.rpc("record_login_attempt", {
      _email: email,
      _ip: ip,
      _success: !error
    });
    const elapsed = Date.now() - startTime;
    if (elapsed < 500) {
      await new Promise((resolve) => setTimeout(resolve, 500 - elapsed));
    }
    if (error) {
      await supabaseAdmin.from("admin_audit_log").insert({
        actor_id: "00000000-0000-0000-0000-000000000000",
        action: "login_failed",
        target_user_id: null,
        ip_address: ip,
        user_agent: req.headers.get("user-agent"),
        details: { email }
      });
      return new Response(JSON.stringify({
        error: "invalid_credentials",
        message: "Credenciais inválidas. Verifique o seu email e password."
      }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    await supabaseAdmin.from("admin_audit_log").insert({
      actor_id: data.user?.id || "00000000-0000-0000-0000-000000000000",
      action: "login_success",
      target_user_id: null,
      ip_address: ip,
      user_agent: req.headers.get("user-agent"),
      details: { email }
    });
    return new Response(JSON.stringify({
      session: data.session
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (err) {
    console.error("Login guard error:", err);
    return new Response(JSON.stringify({
      error: "server_error",
      message: "Erro interno. Tente novamente."
    }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
};
