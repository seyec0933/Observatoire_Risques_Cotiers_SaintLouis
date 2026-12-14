(function(){
"use strict";
const cfg=window.OBSERVATOIRE_SUPABASE||{};
const $=id=>document.getElementById(id);
const status=(id,msg,kind="")=>{const el=$(id);if(el){el.textContent=msg;el.className="space-status "+kind;}};
if(!window.supabase||!cfg.url||!cfg.anonKey){status("auth-status","Service de connexion non configuré. Contactez l’administrateur.","error");return;}
const db=window.supabase.createClient(cfg.url,cfg.anonKey);
let user=null,profile=null;
const authArea=$("auth-area"),connected=$("connected-area");
async function log(action,details={}){if(!user)return;const {error}=await db.rpc("log_observatoire_action",{p_action:action,p_details:details});if(error)console.warn("Journal:",error.message);}
function showConnected(){
 authArea.classList.add("hidden");connected.classList.remove("hidden");
 $("connected-identity").textContent=(profile.full_name||user.email)+" — "+(profile.role==="administrateur"?"Administrateur":"Observateur");
 $("observer-panel").classList.toggle("hidden",!["observateur","administrateur"].includes(profile.role));
 $("admin-panel").classList.toggle("hidden",profile.role!=="administrateur");
 $("observer-message").textContent=profile.role==="administrateur"?"Votre compte dispose également des droits d’administration.":"Vous êtes connecté en tant qu’observateur.";
 if(profile.role==="administrateur")loadAdminData();
}
async function refresh(session){
 user=session?.user||null;profile=null;
 if(!user){authArea.classList.remove("hidden");connected.classList.add("hidden");return;}
 const {data,error}=await db.from("profiles").select("full_name,role").eq("id",user.id).maybeSingle();
 if(error||!data||!["observateur","administrateur"].includes(data.role)){
  await db.auth.signOut();status("auth-status","Compte non autorisé ou profil non disponible. Réessayez.","error");return;
 }
 profile=data;showConnected();
}
$("login-form").addEventListener("submit",async e=>{
 e.preventDefault();status("auth-status","Connexion en cours…");
 const button=$("login-button");button.disabled=true;
 const {data,error}=await db.auth.signInWithPassword({email:$("login-email").value.trim(),password:$("login-password").value});
 button.disabled=false;
 if(error){status("auth-status","Connexion impossible. Vérifiez votre adresse e-mail et votre mot de passe.","error");return;}
 await refresh(data.session);await log("login",{method:"email_password"});
});
$("signup-form").addEventListener("submit",async e=>{
 e.preventDefault();status("auth-status","Création du compte…");
 const button=$("signup-button");button.disabled=true;
 const {data,error}=await db.auth.signUp({email:$("signup-email").value.trim(),password:$("signup-password").value,options:{data:{full_name:$("signup-name").value.trim()},emailRedirectTo:new URL("mon-espace.html",window.location.href).href}});
 button.disabled=false;
 if(error){let msg=error.message||"Erreur inconnue";if(/already registered|already exists|user already/i.test(msg))msg="Cette adresse e-mail possède déjà un compte. Connectez-vous ou utilisez « Mot de passe oublié ». ";else if(/password/i.test(msg))msg="Le mot de passe ne respecte pas les exigences de sécurité.";else if(/rate limit/i.test(msg))msg="Trop de demandes ont été effectuées. Réessayez plus tard.";status("auth-status","Création impossible : "+msg,"error");return;}
 if(data.session){await refresh(data.session);status("auth-status","Compte observateur créé et connecté.","success");}
 else status("auth-status","Compte enregistré. Ouvrez le message de confirmation reçu par e-mail. Le lien vous ramènera automatiquement sur cette page pour terminer l’inscription.","success");
});
$("forgot-button").addEventListener("click",async()=>{
 const email=$("login-email").value.trim();if(!email){status("auth-status","Saisissez d’abord votre adresse e-mail dans le formulaire de connexion.","error");return;}
 const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+window.location.pathname});
 status("auth-status",error?"Impossible d’envoyer le lien de réinitialisation.":"Si cette adresse correspond à un compte, un lien de réinitialisation sera envoyé.",error?"error":"success");
});
$("logout-button").addEventListener("click",async()=>{
 await log("logout",{});const {error}=await db.auth.signOut();if(error){status("admin-status","Déconnexion impossible : "+error.message,"error");return;}
 user=null;profile=null;await refresh(null);$("login-password").value="";
});
$("invite-form").addEventListener("submit",async e=>{
 e.preventDefault();if(profile?.role!=="administrateur")return;
 const button=$("invite-button");button.disabled=true;status("admin-status","Envoi de l’invitation…");
 try{
  const {data:{session}}=await db.auth.getSession();
  const response=await fetch(cfg.url+"/functions/v1/admin-create-user",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token,"apikey":cfg.anonKey},body:JSON.stringify({email:$("invite-email").value.trim(),full_name:$("invite-name").value.trim(),role:$("invite-role").value})});
  const result=await response.json();if(!response.ok)throw new Error(result.error||"Création impossible.");
  await log("account_invited",{email:$("invite-email").value.trim(),role:$("invite-role").value});
  status("admin-status","Invitation envoyée. Le destinataire devra suivre le lien reçu par e-mail.","success");e.target.reset();await loadAdminData();
 }catch(err){status("admin-status",err.message,"error");}
 finally{button.disabled=false;}
});
$("upload-button").addEventListener("click",async()=>{
 if(profile?.role!=="administrateur")return;
 const files=Array.from($("private-files").files||[]);if(!files.length){status("upload-status","Sélectionnez au moins un fichier.","error");return;}
 const button=$("upload-button");button.disabled=true;let done=0;const errors=[];
 for(const file of files){
  try{
   status("upload-status","Transfert de "+file.name+" (0 %)…");
   await window.uploadObservatoireFile(db,file,pct=>status("upload-status","Transfert de "+file.name+" ("+pct+" %)…"));
   done++;
  }catch(err){console.error("Échec transfert "+file.name,err);errors.push(file.name+" : "+(err.message||String(err)));}
 }
 status("upload-status",done+" fichier(s) transféré(s) avec succès."+(errors.length?" Échecs : "+errors.join(" | "):""),errors.length?"error":"success");
 button.disabled=false;
});
$("refresh-users").addEventListener("click",loadAdminData);
async function loadAdminData(){
 if(profile?.role!=="administrateur")return;
 const users=$("users-table"),audit=$("audit-table");users.replaceChildren();audit.replaceChildren();
 const {data:profiles,error}=await db.from("profiles").select("id,full_name,role,created_at").order("created_at",{ascending:false});
 if(error){status("admin-status","Chargement des comptes impossible : "+error.message,"error");return;}
 for(const p of profiles||[]){
  const tr=document.createElement("tr");
  [p.full_name||"—",p.role,p.id.slice(0,8)+"…"].forEach(v=>{const td=document.createElement("td");td.textContent=v;tr.appendChild(td);});
  const td=document.createElement("td"),select=document.createElement("select");
  [["observateur","Observateur"],["administrateur","Administrateur"]].forEach(([v,label])=>{const o=document.createElement("option");o.value=v;o.textContent=label;select.appendChild(o);});
  select.value=p.role;select.disabled=p.id===user.id;
  select.addEventListener("change",async()=>{
   const next=select.value;const {error}=await db.from("profiles").update({role:next}).eq("id",p.id);
   if(error){status("admin-status","Modification impossible : "+error.message,"error");select.value=p.role;return;}
   await log("role_updated",{target_user_id:p.id,new_role:next});status("admin-status","Rôle mis à jour.","success");loadAdminData();
  });
  td.appendChild(select);tr.appendChild(td);users.appendChild(tr);
 }
 const {data:logs,error:logError}=await db.from("audit_logs").select("created_at,user_id,action,details").order("created_at",{ascending:false}).limit(100);
 if(logError){status("admin-status","Lecture de l’historique impossible : "+logError.message,"error");return;}
 for(const item of logs||[]){
  const tr=document.createElement("tr");
  const vals=[new Date(item.created_at).toLocaleString("fr-FR"),(profiles||[]).find(p=>p.id===item.user_id)?.full_name||item.user_id?.slice(0,8)||"Compte supprimé",item.action,JSON.stringify(item.details||{})];
  vals.forEach(v=>{const td=document.createElement("td");td.textContent=String(v);tr.appendChild(td);});audit.appendChild(tr);
 }
}
db.auth.onAuthStateChange((event,session)=>setTimeout(()=>refresh(session),0));
db.auth.getSession().then(({data})=>refresh(data.session));
})();