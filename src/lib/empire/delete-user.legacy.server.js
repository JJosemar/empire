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
    const supabaseUrl = process.env["SUPABASE_URL"];
    const serviceRoleKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const token = authHeader.replace("Bearer ", "");
    const { data: { user: caller }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !caller) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const { data: isSuperAdmin } = await supabase.rpc("is_super_admin", { _user_id: caller.id });
    if (!isSuperAdmin) {
      return new Response(JSON.stringify({ error: "Apenas o super admin pode eliminar utilizadores" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const { target_user_id } = await req.json();
    if (!target_user_id) {
      return new Response(JSON.stringify({ error: "target_user_id é obrigatório" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    if (target_user_id === caller.id) {
      return new Response(JSON.stringify({ error: "Não pode eliminar a sua própria conta" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const { data: targetIsSuperAdmin } = await supabase.rpc("is_super_admin", { _user_id: target_user_id });
    if (targetIsSuperAdmin) {
      return new Response(JSON.stringify({ error: "Não pode eliminar o super admin" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const { data: checkouts } = await supabase.from("checkouts").select("id").eq("user_id", target_user_id);
    const checkoutIds = (checkouts || []).map((c) => c.id);
    if (checkoutIds.length > 0) {
      await Promise.all([
        supabase.from("receipts").delete().in("checkout_id", checkoutIds),
        supabase.from("transactions").delete().in("checkout_id", checkoutIds),
        supabase.from("checkout_accesses").delete().in("checkout_id", checkoutIds),
        supabase.from("orderbumps").delete().in("checkout_id", checkoutIds),
        supabase.from("offers").delete().in("checkout_id", checkoutIds),
        supabase.from("testimonials").delete().in("checkout_id", checkoutIds),
        supabase.from("purchase_notifications").delete().in("checkout_id", checkoutIds),
        supabase.from("backredirects").delete().in("checkout_id", checkoutIds),
        supabase.from("upsells").delete().in("checkout_id", checkoutIds),
        supabase.from("facebook_pixels").delete().in("checkout_id", checkoutIds)
      ]);
      const { data: abTests } = await supabase.from("ab_tests").select("id").in("checkout_id", checkoutIds);
      if (abTests && abTests.length > 0) {
        const testIds = abTests.map((t) => t.id);
        await Promise.all([
          supabase.from("ab_test_conversions").delete().in("test_id", testIds),
          supabase.from("ab_test_impressions").delete().in("test_id", testIds),
          supabase.from("ab_test_variations").delete().in("test_id", testIds)
        ]);
        await supabase.from("ab_tests").delete().in("id", testIds);
      }
      const { data: rotations } = await supabase.from("checkout_account_rotation").select("id").in("checkout_id", checkoutIds);
      if (rotations && rotations.length > 0) {
        const rotationIds = rotations.map((r) => r.id);
        await supabase.from("checkout_rotation_accounts").delete().in("rotation_id", rotationIds);
        await supabase.from("checkout_account_rotation").delete().in("checkout_id", checkoutIds);
      }
      await supabase.from("checkouts").delete().in("id", checkoutIds);
    }
    await Promise.all([
      supabase.from("user_roles").delete().eq("user_id", target_user_id),
      supabase.from("user_subscriptions").delete().eq("user_id", target_user_id),
      supabase.from("notifications").delete().eq("user_id", target_user_id),
      supabase.from("push_subscriptions").delete().eq("user_id", target_user_id),
      supabase.from("gateway_configs").delete().eq("user_id", target_user_id),
      supabase.from("api_integrations").delete().eq("user_id", target_user_id),
      supabase.from("platform_integrations").delete().eq("user_id", target_user_id),
      supabase.from("clickpay_config").delete().eq("user_id", target_user_id),
      supabase.from("utmify_integration").delete().eq("user_id", target_user_id),
      supabase.from("webhooks").delete().eq("user_id", target_user_id),
      supabase.from("webhook_logs").delete().eq("user_id", target_user_id),
      supabase.from("withdrawals").delete().eq("user_id", target_user_id),
      supabase.from("facebook_pixels").delete().eq("user_id", target_user_id)
    ]);
    await supabase.from("profiles").delete().eq("id", target_user_id);
    await supabase.from("admin_audit_log").insert({
      actor_id: caller.id,
      target_user_id,
      action: "permanent_user_deletion",
      details: { checkouts_deleted: checkoutIds.length }
    });
    const { error: deleteError } = await supabase.auth.admin.deleteUser(target_user_id);
    if (deleteError) {
      console.error("Error deleting auth user:", deleteError);
      return new Response(JSON.stringify({ error: "Erro ao eliminar utilizador da autenticação", details: deleteError.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    return new Response(JSON.stringify({ success: true, message: "Utilizador eliminado permanentemente" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("Delete user error:", error);
    return new Response(JSON.stringify({ error: "Erro interno", details: String(error) }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
};
