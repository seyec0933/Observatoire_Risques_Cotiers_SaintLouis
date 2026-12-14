(function(){
"use strict";
const cfg=window.OBSERVATOIRE_SUPABASE||{},$=id=>document.getElementById(id);
const say=(id,msg,kind="")=>{const e=$(id);if(e){e.textContent=msg;e.className="status "+kind;}};
if(!window.supabase||!cfg.url||!cfg.anonKey){say("login-status","Service de connexion non configuré.","error");return;}
const db=window.supabase.createClient(cfg.url,cfg.anonKey);let user=null,profile=null;

async function inspectVulnerabilityData(){
 if(profile?.role!=="administrateur")throw new Error("Action réservée à l’administrateur.");
 const names=["Classification_EPR_Langue_Barbarie.geojson","Classification_LRR_Langue_Barbarie.geojson","Points_EPR_LRR.geojson","Evolution_NDVI_2015_2025 (1).tif"];
 const report={verification:"diagnostic préalable — aucun indice calculé",files:{}};
 for(const name of names){
  const {data,error}=await db.storage.from("observatoire-prive").download(name);
  if(error)throw new Error(name+" : "+error.message);
  if(name.endsWith(".geojson")){
   const text=await data.text();let gj;
   try{gj=JSON.parse(text)}catch(e){throw new Error(name+" : GeoJSON non lisible ("+e.message+")");}
   const fs=gj.features||[], first=fs[0]||{};
   const geomTypes=[...new Set(fs.map(f=>f.geometry?.type||"sans géométrie"))];
   const props=first.properties||{};
   const keys=[...new Set(fs.flatMap(f=>Object.keys(f.properties||{})))].sort();
   const ids=fs.map(f=>f.properties?.transect_id).filter(v=>v!==undefined&&v!==null);
   const idUnique=new Set(ids.map(String));
   let bounds=[Infinity,Infinity,-Infinity,-Infinity];
   function walk(c){if(Array.isArray(c)&&typeof c[0]==="number"&&typeof c[1]==="number"){bounds[0]=Math.min(bounds[0],c[0]);bounds[1]=Math.min(bounds[1],c[1]);bounds[2]=Math.max(bounds[2],c[0]);bounds[3]=Math.max(bounds[3],c[1]);}else if(Array.isArray(c))c.forEach(walk);}
   fs.forEach(f=>walk(f.geometry?.coordinates));
   report.files[name]={type:gj.type,features:fs.length,geometry_types:geomTypes,crs:gj.crs||"CRS non déclaré (GeoJSON standard = WGS84 si coordonnées longitude/latitude)",property_fields:keys,first_feature_properties:props,transect_id_count:ids.length,unique_transect_id_count:idUnique.size,duplicate_transect_ids:ids.length-idUnique.size,coordinate_bounds:bounds.every(Number.isFinite)?bounds:null};
  }else{
   report.files[name]={bytes:data.size,type:data.type||"application/octet-stream",note:"Raster téléchargé. Métadonnées internes à lire dans QGIS (CRS, dimensions, emprise, NoData, résolution) avant échantillonnage."};
  }
 }
 const e=report.files[names[0]],l=report.files[names[1]],p=report.files[names[2]];
 function idset(x){return new Set((x||[]).map(String));}
 const getIds=name=>{const f=report.files[name];return f?f:null;};
 report.comparison={
  EPR_vs_LRR_feature_count:[e.features,l.features],
  EPR_vs_LRR_geometry_types:[e.geometry_types,l.geometry_types],
  EPR_vs_LRR_fields_overlap:e.property_fields.filter(k=>l.property_fields.includes(k)),
  expected_fields_present:{
   EPR_rate:e.property_fields.includes("EPR_m_an"),
   LRR_rate:l.property_fields.includes("LRR_m_an"),
   EPR_class:e.property_fields.includes("Classe_EPR"),
   LRR_class:l.property_fields.includes("Classe_LRR"),
   transect_id_in_EPR:e.property_fields.includes("transect_id"),
   transect_id_in_LRR:l.property_fields.includes("transect_id"),
   transect_id_in_points:p.property_fields.includes("transect_id")
  },
  warning:"Les correspondances exactes par identifiant et les distances géométriques détaillées doivent être confirmées avant le croisement. Le raster ΔNDVI doit être échantillonné après reprojection correcte des géométries vers son CRS."
 };
 return report;
}
async function log(action,details={}){if(user)await db.rpc("log_observatoire_action",{p_action:action,p_details:details});}
async function check(session){
 user=session?.user||null;profile=null;
 if(!user){$("admin-login").classList.remove("hidden");$("admin-dashboard").classList.add("hidden");return;}
 const {data,error}=await db.from("profiles").select("full_name,role").eq("id",user.id).maybeSingle();
 if(error||!data||data.role!=="administrateur"){await db.auth.signOut();user=null;$("admin-login").classList.remove("hidden");$("admin-dashboard").classList.add("hidden");say("login-status","Accès refusé : ce compte ne possède pas le rôle administrateur.","error");return;}
 profile=data;$("admin-login").classList.add("hidden");$("admin-dashboard").classList.remove("hidden");$("admin-identity").textContent=(profile.full_name||user.email)+" — Administrateur";await log("admin_dashboard_access");await load();
}
$("admin-login-form").addEventListener("submit",async e=>{e.preventDefault();$("admin-login-btn").disabled=true;say("login-status","Connexion en cours…");const {data,error}=await db.auth.signInWithPassword({email:$("admin-email").value.trim(),password:$("admin-password").value});$("admin-login-btn").disabled=false;if(error){say("login-status","Connexion impossible. Vérifiez vos identifiants.","error");return;}await check(data.session);});
$("admin-logout").addEventListener("click",async()=>{await log("logout");await db.auth.signOut();$("admin-password").value="";await check(null);});
$("invite-form").addEventListener("submit",async e=>{e.preventDefault();if(profile?.role!=="administrateur")return;$("invite-btn").disabled=true;say("admin-status","Envoi de l’invitation…");try{const {data:{session}}=await db.auth.getSession();const r=await fetch(cfg.url+"/functions/v1/admin-create-user",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token,"apikey":cfg.anonKey},body:JSON.stringify({email:$("invite-email").value.trim(),full_name:$("invite-name").value.trim(),role:$("invite-role").value})});const result=await r.json();if(!r.ok)throw new Error(result.error||"Création impossible.");await log("account_invited",{email:$("invite-email").value.trim(),role:$("invite-role").value});say("admin-status","Invitation envoyée.","success");e.target.reset();await load();}catch(err){say("admin-status",err.message,"error");}finally{$("invite-btn").disabled=false;}});
$("upload-btn").addEventListener("click",async()=>{if(profile?.role!=="administrateur")return;const files=Array.from($("private-files").files||[]);if(!files.length){say("upload-status","Sélectionnez au moins un fichier.","error");return;}const btn=$("upload-btn");btn.disabled=true;let done=0;const errors=[];for(const f of files){try{say("upload-status","Transfert de "+f.name+" (0 %)");await window.uploadObservatoireFile(db,f,p=>say("upload-status","Transfert de "+f.name+" ("+p+" %)"));done++;}catch(err){errors.push(f.name+" : "+(err.message||String(err)));}}say("upload-status",done+" fichier(s) transféré(s)."+(errors.length?" Échecs : "+errors.join(" | "):""),errors.length?"error":"success");btn.disabled=false;await log("private_files_uploaded",{success:done,errors:errors.length});});

$("inspect-vulnerability-data").addEventListener("click",async()=>{
 const btn=$("inspect-vulnerability-data"),status=$("vulnerability-inspect-status"),out=$("vulnerability-inspect-report");
 btn.disabled=true;status.textContent="Téléchargement et inspection des fichiers privés…";out.textContent="";
 try{const report=await inspectVulnerabilityData();out.textContent=JSON.stringify(report,null,2);status.textContent="Diagnostic terminé. Aucun calcul n’a été effectué : vérifiez les champs et les emprises ci-dessous.";status.className="status success";await log("vulnerability_source_data_inspected",{files:Object.keys(report.files)});}
 catch(err){status.textContent="Échec du diagnostic : "+(err.message||String(err));status.className="status error";}
 finally{btn.disabled=false;}
});
$("refresh-users").addEventListener("click",load);
async function load(){if(profile?.role!=="administrateur")return;const ut=$("users-table"),at=$("audit-table");ut.replaceChildren();at.replaceChildren();const {data:ps,error}=await db.from("profiles").select("id,full_name,role,created_at").order("created_at",{ascending:false});if(error){say("admin-status","Chargement des comptes impossible : "+error.message,"error");return;}for(const p of ps||[]){const tr=document.createElement("tr");[p.full_name||"—",p.role,p.id.slice(0,8)+"…"].forEach(v=>{const td=document.createElement("td");td.textContent=v;tr.appendChild(td);});const td=document.createElement("td"),sel=document.createElement("select");[["observateur","Observateur"],["administrateur","Administrateur"]].forEach(([v,l])=>{const o=document.createElement("option");o.value=v;o.textContent=l;sel.appendChild(o);});sel.value=p.role;sel.disabled=p.id===user.id;sel.addEventListener("change",async()=>{const next=sel.value;const {error}=await db.from("profiles").update({role:next}).eq("id",p.id);if(error){say("admin-status","Modification impossible : "+error.message,"error");return;}await log("role_updated",{target_user_id:p.id,new_role:next});say("admin-status","Rôle mis à jour.","success");await load();});td.appendChild(sel);tr.appendChild(td);ut.appendChild(tr);}
const {data:logs,error:le}=await db.from("audit_logs").select("created_at,user_id,action,details").order("created_at",{ascending:false}).limit(100);if(le){say("admin-status","Lecture de l’historique impossible : "+le.message,"error");return;}for(const item of logs||[]){const tr=document.createElement("tr"),vals=[new Date(item.created_at).toLocaleString("fr-FR"),(ps||[]).find(p=>p.id===item.user_id)?.full_name||item.user_id?.slice(0,8)||"Compte supprimé",item.action,JSON.stringify(item.details||{})];vals.forEach(v=>{const td=document.createElement("td");td.textContent=String(v);tr.appendChild(td);});at.appendChild(tr);}}
db.auth.onAuthStateChange((event,session)=>setTimeout(()=>check(session),0));db.auth.getSession().then(({data})=>check(data.session));
})();