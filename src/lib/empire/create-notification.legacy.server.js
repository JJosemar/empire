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
    const payload = await req.json();
    if (!payload.userId || !payload.type || !payload.title || !payload.message) {
      return new Response(JSON.stringify({ error: "Missing required fields: userId, type, title, message" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const supabaseUrl = process.env["SUPABASE_URL"];
    const supabaseServiceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    if (payload.type === "system" && payload.data?.source === "exit_popup") {
      const { data: profile } = await supabase.from("profiles").select("notif_exit_popup_aceito").eq("id", payload.userId).maybeSingle();
      if (profile && profile.notif_exit_popup_aceito === false) {
        return new Response(JSON.stringify({ success: true, skipped: true, reason: "user_preference" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }
    const { data, error } = await supabase.from("notifications").insert({
      user_id: payload.userId,
      type: payload.type,
      title: payload.title,
      message: payload.message,
      data: payload.data || {},
      priority: payload.priority || "info",
      expires_at: payload.expiresAt || null
    }).select().single();
    if (error) {
      console.error("❌ Error creating notification:", error);
      throw error;
    }
    return new Response(JSON.stringify({ success: true, notification: data }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("❌ Error in create-notification:", error);
    const message = error instanceof Error ? error.message : "Internal server error";
    return new Response(JSON.stringify({ error: message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
};
