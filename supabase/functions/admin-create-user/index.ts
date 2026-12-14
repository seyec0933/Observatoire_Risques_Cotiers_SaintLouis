import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const respond = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return respond({ error: "Méthode non autorisée" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return respond({ error: "Authentification requise" }, 401);

  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) return respond({ error: "Session invalide" }, 401);

  const adminClient = createClient(url, serviceKey);
  const { data: profile, error: profileError } = await adminClient
    .from("profiles").select("role").eq("id", authData.user.id).maybeSingle();
  if (profileError || profile?.role !== "administrateur")
    return respond({ error: "Droits administrateur requis" }, 403);

  let body: { email?: string; full_name?: string; role?: string };
  try { body = await req.json(); } catch { return respond({ error: "Corps JSON invalide" }, 400); }
  const email = String(body.email || "").trim().toLowerCase();
  const fullName = String(body.full_name || "").trim();
  const role = body.role;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !fullName || fullName.length > 120 ||
      !["observateur", "administrateur"].includes(role || ""))
    return respond({ error: "Informations invalides : nom, e-mail et rôle sont requis." }, 400);

  const { data: invited, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName }
  });
  if (inviteError || !invited.user)
    return respond({ error: inviteError?.message || "Invitation impossible" }, 400);

  const { error: insertError } = await adminClient.from("profiles").upsert({
    id: invited.user.id, full_name: fullName, role
  }, { onConflict: "id" });
  if (insertError) {
    await adminClient.auth.admin.deleteUser(invited.user.id);
    return respond({ error: "Compte créé mais profil impossible à enregistrer : " + insertError.message }, 500);
  }
  return respond({ success: true, user_id: invited.user.id });
});
