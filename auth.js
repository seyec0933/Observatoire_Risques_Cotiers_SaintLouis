/* Authentification de l'Observatoire avec Supabase.
   Les visiteurs gardent l'accès public. Seuls les comptes avec un rôle valide entrent.
*/
(function () {
  "use strict";
  const cfg = window.OBSERVATOIRE_SUPABASE || {};
  const modal = document.getElementById("auth-modal");
  const open = document.getElementById("auth-open");
  const close = document.getElementById("auth-close");
  const form = document.getElementById("auth-form");
  const email = document.getElementById("auth-email");
  const password = document.getElementById("auth-password");
  const submit = document.getElementById("auth-submit");
  const reset = document.getElementById("auth-reset");
  const message = document.getElementById("auth-message");
  const badge = document.getElementById("auth-user-status");
  const sessionBox = document.getElementById("auth-session");
  const sessionText = document.getElementById("auth-session-text");
  const logout = document.getElementById("auth-logout");
  let client;

  function say(text, type) {
    if (!message) return;
    message.textContent = text || "";
    message.className = "auth-message " + (type || "");
  }
  function show() { modal.hidden = false; document.body.style.overflow = "hidden"; }
  function hide() { modal.hidden = true; document.body.style.overflow = ""; }
  open?.addEventListener("click", show);
  close?.addEventListener("click", hide);
  modal?.addEventListener("click", e => { if (e.target === modal) hide(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && modal && !modal.hidden) hide(); });

  if (!window.supabase || !cfg.url || !cfg.anonKey ||
      cfg.url.includes("VOTRE-PROJET") || cfg.anonKey.includes("VOTRE-CLE")) {
    open?.addEventListener("click", () => {
      show();
      say("Authentification non configurée. La carte publique reste disponible. Suivez AUTHENTIFICATION.md pour activer les comptes.", "error");
    });
    console.warn("Supabase non configuré : accès public uniquement.");
    return;
  }

  client = window.supabase.createClient(cfg.url, cfg.anonKey);

  async function refresh(session) {
    const user = session?.user;
    if (!user) {
      badge.textContent = "Mode public";
      open.textContent = "Espace observateur";
      form.hidden = false;
      reset.hidden = false;
      sessionBox.hidden = true;
      delete document.documentElement.dataset.userRole;
      return;
    }
    const { data: profile, error } = await client.from("profiles")
      .select("full_name, role").eq("id", user.id).maybeSingle();
    if (error || !profile || !["observateur", "administrateur"].includes(profile.role)) {
      await client.auth.signOut();
      badge.textContent = "Mode public";
      say("Ce compte ne possède pas de rôle autorisé. Contactez l’administrateur.", "error");
      return;
    }
    const roleLabel = profile.role === "administrateur" ? "Administrateur" : "Observateur";
    const name = profile.full_name || user.email;
    badge.textContent = roleLabel + " : " + name;
    open.textContent = "Mon espace";
    form.hidden = true;
    reset.hidden = true;
    sessionBox.hidden = false;
    sessionText.textContent = "Connecté en tant que " + name + " (" + roleLabel + ").";
    document.documentElement.dataset.userRole = profile.role;
    say("Connexion réussie.", "success");
    show();
  }

  form?.addEventListener("submit", async event => {
    event.preventDefault();
    say("", "");
    submit.disabled = true;
    submit.textContent = "Connexion…";
    const { data, error } = await client.auth.signInWithPassword({
      email: email.value.trim(), password: password.value
    });
    submit.disabled = false;
    submit.textContent = "Se connecter";
    if (error) {
      say("Connexion impossible. Vérifiez votre adresse e-mail et votre mot de passe.", "error");
      return;
    }
    await refresh(data.session);
  });

  reset?.addEventListener("click", async () => {
    if (!email.value.trim()) {
      say("Saisissez votre adresse e-mail avant de demander la réinitialisation.", "error");
      email.focus();
      return;
    }
    const { error } = await client.auth.resetPasswordForEmail(email.value.trim(), {
      redirectTo: window.location.origin + window.location.pathname
    });
    say(error ? "Impossible d’envoyer le lien." : "Si cette adresse correspond à un compte, un lien de réinitialisation sera envoyé.", error ? "error" : "success");
  });

  logout?.addEventListener("click", async () => {
    const { error } = await client.auth.signOut();
    if (error) say("La déconnexion a échoué. Réessayez.", "error");
    else {
      await refresh(null);
      password.value = "";
      say("Déconnexion effectuée. La carte reste accessible au public.", "success");
    }
  });

  client.auth.onAuthStateChange((_event, session) => {
    setTimeout(() => refresh(session), 0);
  });
  client.auth.getSession().then(({ data }) => refresh(data.session));
  window.observatoireAuth = {
    getClient: () => client,
    getRole: () => document.documentElement.dataset.userRole || null
  };
})();
