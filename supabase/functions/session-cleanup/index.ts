import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    // Deactivate sessions with no activity in the last 24 hours
    const { data, error } = await supabaseAdmin
      .from("active_sessions")
      .update({ is_active: false })
      .eq("is_active", true)
      .lt("last_activity_at", cutoff)
      .select("id");

    const deactivatedCount = data?.length || 0;

    if (error) {
      console.error("Session cleanup error:", error);
      return new Response(
        JSON.stringify({ error: "Cleanup failed" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`Session cleanup: deactivated ${deactivatedCount} stale sessions`);

    return new Response(
      JSON.stringify({ success: true, deactivated: deactivatedCount }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
