/* Authentification obligatoire pour tout accès à l'observatoire */
(function () {
"use strict";
const cfg=window.OBSERVATOIRE_SUPABASE||{};
const $=id=>document.getElementById(id);
const modal=$("auth-modal"), site=$("site-content"), open=$("auth-open"), close=$("auth-close");
const form=$("auth-form"), email=$("auth-email"), password=$("auth-password");
const signupForm=$("auth-signup-form"), submit=$("auth-submit"), signupSubmit=$("auth-signup-submit");
const reset=$("auth-reset"), message=$("auth-message"), badge=$("auth-user-status");
const sessionBox=$("auth-session"), sessionText=$("auth-session-text"), logout=$("auth-logout");
let db=null, activeUser=null, activeProfile=null, gateReady=false, appLoaded=false;
function say(t,kind){if(message){message.textContent=t||"";message.className="auth-message "+(kind||"");}}
function adminSay(t,kind){const e=$("admin-action-message");if(e){e.textContent=t||"";e.className="auth-message "+(kind||"");}}
function show(){modal.hidden=false;document.body.style.overflow="hidden";}
function hide(){if(!activeUser)return;modal.hidden=true;document.body.style.overflow="";}
function lockPage(){if(site)site.hidden=true;show();if(close)close.hidden=true;}
function unlockPage(){if(site)site.hidden=false;if(close)close.hidden=false;hide();loadObservatoryApp();}
function loadObservatoryApp(){
 if(appLoaded)return;
 appLoaded=true;
 window.observatoirePrivateFile=async function(path){
  if(!activeUser)throw new Error('Connexion requise pour télécharger les données.');
  const clean=String(path).startsWith("data/") ? String(path).slice(5) : String(path);
  const result=await db.storage.from('observatoire-prive').download(clean);
  if(result.error)throw new Error('Fichier privé '+clean+' : '+result.error.message);
  return new Response(result.data);
 };
 const app=document.createElement('script');app.src='script.js?v=20261214-fix1';app.defer=true;
 app.onerror=()=>say('Impossible de charger l’application cartographique.','error');
 document.body.appendChild(app);
}
open?.addEventListener("click",show);
close?.addEventListener("click",hide);
modal?.addEventListener("click",e=>{if(e.target===modal&&activeUser)hide();});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&modal&&!modal.hidden&&activeUser)hide();});
if(!window.supabase||!cfg.url||!cfg.anonKey){
 lockPage();say("Service de connexion non configuré. Contactez l’administrateur.","error");return;
}
db=window.supabase.createClient(cfg.url,cfg.anonKey);
async function journal(action,details={}){
 if(!activeUser)return;
 const {error}=await db.rpc("log_observatoire_action",{p_action:action,p_details:details});
 if(error)console.warn("Journal d'audit :",error.message);
}
function roleUI(role){
 $("observer-workspace").hidden=role!=="observateur"&&role!=="administrateur";
 $("admin-workspace").hidden=role!=="administrateur";
 $("observer-role-message").textContent=role==="administrateur"?"Vous disposez également des droits d’administration.":"Vous pouvez accéder à votre espace observateur.";
}
function installPrivateUploadPanel(){
 const host=$('admin-workspace');if(!host||$('private-upload-panel'))return;
 const panel=document.createElement('section');panel.id='private-upload-panel';panel.className='observer-workspace';
 panel.innerHTML='<h4>Transfert des données cartographiques privées</h4><p>Sélectionnez les fichiers du dossier <strong>data</strong> de votre projet. Le nom de chaque fichier sera conservé.</p><input id="private-data-files" type="file" multiple><button type="button" id="private-upload-button" class="auth-submit">Transférer les fichiers sélectionnés</button><p id="private-upload-status" class="auth-message" role="status"></p><small>Fichiers attendus : EPR, LRR, vulnérabilité, transects, NDVI 2025 et traits de côte 2015 à 2025.</small>';
 host.appendChild(panel);
 $('private-upload-button').addEventListener('click',async()=>{
  if(activeProfile?.role!=='administrateur')return;
  const files=Array.from($('private-data-files').files||[]),status=$('private-upload-status'),button=$('private-upload-button');
  if(!files.length){status.textContent='Sélectionnez les fichiers à transférer.';status.className='auth-message error';return;}
  button.disabled=true;let done=0;const errors=[];
  for(const file of files){
   try{
    status.textContent='Transfert de '+file.name+' (0 %)…';
    await window.uploadObservatoireFile(db,file,pct=>{status.textContent='Transfert de '+file.name+' ('+pct+' %)…';});
    done++;
   }catch(err){console.error('Échec transfert '+file.name,err);errors.push(file.name+' : '+(err.message||String(err)));}
  }
  status.textContent=done+' fichier(s) transféré(s) avec succès.'+(errors.length?' Échecs : '+errors.join(' | '):'');
  status.className='auth-message '+(errors.length?'error':'success');
  button.disabled=false;
 });
}
async function loadAdminData(){
 if(!activeProfile||activeProfile.role!=="administrateur")return;
 installPrivateUploadPanel();
 const usersBody=$("admin-users"), auditBody=$("admin-audit");
 usersBody.replaceChildren();auditBody.replaceChildren();
 const {data:profiles,error:pErr}=await db.from("profiles").select("id,full_name,role,created_at").order("created_at",{ascending:false});
 if(pErr){adminSay("Impossible de charger les comptes : "+pErr.message,"error");return;}
 for(const p of (profiles||[])){
  const tr=document.createElement("tr");
  for(const value of [p.full_name,p.role,p.id.slice(0,8)+"…"]){const td=document.createElement("td");td.textContent=value;tr.appendChild(td);}
  const td=document.createElement("td"),select=document.createElement("select");
  for(const [v,label] of [["observateur","Observateur"],["administrateur","Administrateur"]]){const opt=document.createElement("option");opt.value=v;opt.textContent=label;select.appendChild(opt);}
  select.value=p.role;select.disabled=p.id===activeUser.id;
  select.addEventListener("change",async()=>{const {error}=await db.from("profiles").update({role:select.value}).eq("id",p.id);if(error){adminSay("Modification du rôle impossible : "+error.message,"error");select.value=p.role;return;}await journal("role_updated",{target_user_id:p.id,new_role:select.value});adminSay("Rôle mis à jour.","success");loadAdminData();});
  td.appendChild(select);tr.appendChild(td);usersBody.appendChild(tr);
 }
 const {data:logs,error:lErr}=await db.from("audit_logs").select("created_at,user_id,action,details").order("created_at",{ascending:false}).limit(100);
 if(lErr){adminSay("Lecture de l’historique impossible : "+lErr.message,"error");return;}
 for(const log of (logs||[])){const tr=document.createElement("tr");const vals=[new Date(log.created_at).toLocaleString("fr-FR"),(profiles||[]).find(p=>p.id===log.user_id)?.full_name||log.user_id?.slice(0,8)||"Compte supprimé",log.action,JSON.stringify(log.details||{})];vals.forEach(v=>{const td=document.createElement("td");td.textContent=String(v);tr.appendChild(td);});auditBody.appendChild(tr);}
}
async function refresh(session){
 activeUser=session?.user||null;activeProfile=null;
 if(!activeUser){badge.textContent="Accès non connecté";open.textContent="Connexion";form.hidden=false;signupForm.hidden=false;reset.hidden=false;sessionBox.hidden=true;delete document.documentElement.dataset.userRole;lockPage();return;}
 const {data:profile,error}=await db.from("profiles").select("full_name,role").eq("id",activeUser.id).maybeSingle();
 if(error||!profile||!["observateur","administrateur"].includes(profile.role)){
  await db.auth.signOut();say("Compte non autorisé ou profil en cours de création. Réessayez dans quelques instants.","error");return;
 }
 activeProfile=profile;const label=profile.role==="administrateur"?"Administrateur":"Observateur";
 badge.textContent=label+" : "+(profile.full_name||activeUser.email);open.textContent="Mon espace";
 form.hidden=true;signupForm.hidden=true;reset.hidden=true;sessionBox.hidden=false;
 sessionText.textContent="Connecté en tant que "+(profile.full_name||activeUser.email)+" ("+label+").";
 document.documentElement.dataset.userRole=profile.role;roleUI(profile.role);unlockPage();say("Connexion réussie.","success");
 if(profile.role==="administrateur")await loadAdminData();
}
form?.addEventListener("submit",async e=>{
 e.preventDefault();say("");submit.disabled=true;submit.textContent="Connexion…";
 const {data,error}=await db.auth.signInWithPassword({email:email.value.trim(),password:password.value});
 submit.disabled=false;submit.textContent="Se connecter";
 if(error){say("Connexion impossible. Vérifiez vos identifiants ou créez un compte.","error");return;}
 await refresh(data.session);await journal("login",{method:"email_password"});
});
signupForm?.addEventListener("submit",async e=>{
 e.preventDefault();say("");signupSubmit.disabled=true;signupSubmit.textContent="Création…";
 const newEmail=$("signup-email").value.trim(), fullName=$("signup-name").value.trim();
 const confirmationUrl=new URL("mon-espace.html",window.location.href).href;
 const {data,error}=await db.auth.signUp({email:newEmail,password:$("signup-password").value,options:{data:{full_name:fullName},emailRedirectTo:confirmationUrl}});
 signupSubmit.disabled=false;signupSubmit.textContent="Créer mon compte";
 if(error){say("Création impossible : "+error.message,"error");return;}
 if(data.session){await refresh(data.session);say("Compte créé. Bienvenue sur l’observatoire.","success");}
 else{say("Demande de création enregistrée. Consultez votre boîte e-mail pour confirmer l’adresse, puis connectez-vous.","success");}
});
reset?.addEventListener("click",async()=>{
 if(!email.value.trim()){say("Saisissez votre adresse e-mail dans le champ de connexion.","error");email.focus();return;}
 const recoveryUrl=new URL("mon-espace.html",window.location.href).href;
 const {error}=await db.auth.resetPasswordForEmail(email.value.trim(),{redirectTo:recoveryUrl});
 say(error?"Impossible d’envoyer le lien.":"Si cette adresse correspond à un compte, un lien sera envoyé.",error?"error":"success");
});
logout?.addEventListener("click",async()=>{
 await journal("logout",{});const {error}=await db.auth.signOut();
 if(error){say("La déconnexion a échoué.","error");return;}
 password.value="";await refresh(null);window.location.reload();
});
$("admin-refresh")?.addEventListener("click",loadAdminData);
$("admin-create-form")?.addEventListener("submit",async e=>{
 e.preventDefault();if(activeProfile?.role!=="administrateur")return;
 const button=$("admin-create-submit");button.disabled=true;button.textContent="Envoi…";adminSay("");
 try{
  const {data:{session}}=await db.auth.getSession();
  const response=await fetch(cfg.url+"/functions/v1/admin-create-user",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token,"apikey":cfg.anonKey},body:JSON.stringify({email:$("new-user-email").value.trim(),full_name:$("new-user-name").value.trim(),role:$("new-user-role").value})});
  const result=await response.json();if(!response.ok)throw new Error(result.error||"Création du compte impossible.");
  await journal("account_invited",{email:$("new-user-email").value.trim(),role:$("new-user-role").value});
  adminSay("Invitation envoyée. L’utilisateur devra confirmer son adresse et définir son mot de passe depuis le courriel reçu.","success");e.target.reset();await loadAdminData();
 }catch(err){adminSay(err.message,"error");}
 finally{button.disabled=false;button.textContent="Inviter / créer le compte";}
});
db.auth.onAuthStateChange((event,session)=>setTimeout(async()=>{await refresh(session);if(event==="SIGNED_IN"&&activeProfile)await journal("login",{method:"email_password"});},0));
db.auth.getSession().then(({data})=>refresh(data.session));
window.observatoireAuth={getClient:()=>db,getRole:()=>activeProfile?.role||null};
})();