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
    const supabaseAdmin = createClient(process.env["SUPABASE_URL"], process.env["SUPABASE_SERVICE_ROLE_KEY"]);
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.listUsers();
    if (authError) {
      console.error("Error fetching auth users:", authError);
      throw authError;
    }
    let synced = 0;
    let errors = 0;
    for (const user of authData.users) {
      const { error: upsertError } = await supabaseAdmin.from("profiles").upsert({
        id: user.id,
        email: user.email,
        full_name: user.user_metadata?.full_name || null,
        created_at: user.created_at
      }, { onConflict: "id" });
      if (upsertError) {
        console.error(`Error syncing user ${user.id}:`, upsertError);
        errors++;
      } else {
        synced++;
      }
    }
    return new Response(JSON.stringify({
      success: true,
      total: authData.users.length,
      synced,
      errors
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (error) {
    console.error("Error in sync-users function:", error);
    return new Response(JSON.stringify({
      success: false,
      error: error.message
    }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
};
