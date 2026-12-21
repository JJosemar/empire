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
    const { user_id, trigger_event, transaction_data } = await req.json();
    if (!user_id || !trigger_event || !transaction_data) {
      return new Response(JSON.stringify({ error: "Missing required fields" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const supabaseUrl = process.env["SUPABASE_URL"];
    const supabaseServiceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const { data: integrations, error: fetchError } = await supabase.from("api_integrations").select("*").eq("user_id", user_id).eq("trigger_event", trigger_event).eq("active", true);
    if (fetchError) {
      console.error("Error fetching integrations:", fetchError);
      return new Response(JSON.stringify({ error: "Failed to fetch integrations" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    if (!integrations || integrations.length === 0) {
      return new Response(JSON.stringify({ message: "No active API integrations for this event", triggered: 0 }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const results = [];
    for (const integration of integrations) {
      try {
        let bodyStr = JSON.stringify(integration.api_body_template || {});
        const variables = {
          customer_name: transaction_data.customer_name || "",
          customer_email: transaction_data.customer_email || "",
          customer_phone: transaction_data.customer_phone || "",
          amount: String(transaction_data.amount || 0),
          checkout_name: transaction_data.checkout_name || "",
          checkout_id: transaction_data.checkout_id || "",
          transaction_id: transaction_data.transaction_id || "",
          status: transaction_data.status || ""
        };
        for (const [key, value] of Object.entries(variables)) {
          bodyStr = bodyStr.replace(new RegExp(`\\{\\{${key}\\}\\}`, "g"), value);
        }
        const headers = {
          "Content-Type": "application/json",
          ...integration.api_headers || {}
        };
        const fetchOptions = {
          method: integration.api_method || "POST",
          headers
        };
        if (["POST", "PUT", "PATCH"].includes(integration.api_method)) {
          fetchOptions.body = bodyStr;
        }
        const response = await empireFetch(integration.api_url, fetchOptions);
        const responseText = await response.text().catch(() => "");
        const success = response.ok;
        await supabase.from("api_integrations").update({
          last_triggered_at: new Date().toISOString(),
          last_status: success ? "success" : `error_${response.status}`,
          updated_at: new Date().toISOString()
        }).eq("id", integration.id);
        results.push({
          integration_id: integration.id,
          name: integration.name,
          success,
          status: response.status,
          response: responseText.substring(0, 200)
        });
      } catch (err) {
        console.error(`Error triggering integration ${integration.id}:`, err);
        await supabase.from("api_integrations").update({
          last_triggered_at: new Date().toISOString(),
          last_status: `error: ${err.message}`,
          updated_at: new Date().toISOString()
        }).eq("id", integration.id);
        results.push({
          integration_id: integration.id,
          name: integration.name,
          success: false,
          error: err.message
        });
      }
    }
    return new Response(JSON.stringify({ triggered: results.length, results }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (err) {
    console.error("trigger-api-integration error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
};
