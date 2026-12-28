const T=['admin','reception','caisse','medecin','laboratoire'],MED=['admin','medecin'],ACC=['admin','reception','medecin'],FIN=['admin','caisse'];
const N=['nom','Nom','text',1],D=['designation','Désignation','text',1],PAT=['patient_id','Patient','patients',1],MD=['medecin_id','Médecin','medecins'],DATE=['date','Date','date',1],M=['montant','Montant','number'];
// clé : [titre, rôles en lecture et saisie, champs, menu]
const M_={
 rendezvous:['Rendez-vous',ACC,[PAT,MD,['date_heure','Date et heure','datetime-local',1],['motif','Motif','motifs']]],
 consultations:['Consultations',MED,[PAT,DATE,MD,['service_id','Service','services'],['motif','Motif','motifs'],['tension','Tension'],['poids','Poids (kg)','number'],['taille','Taille (cm)','number'],['temperature','Température (°C)','number'],['observations','Observations','area'],M]],
 ordonnances:['Ordonnances',MED,[PAT,DATE,MD,['medicament','Médicament','medicaments',1],['posologie','Posologie','posologies'],['quantite','Quantité','number']]],
 echographies:['Échographies',['admin','medecin','laboratoire'],[PAT,DATE,MD,['type','Type d’échographie','text',1],['compte_rendu','Compte rendu','area'],M]],
 caisse:['Caisse',FIN,[DATE,PAT,['libelle','Libellé','text',1],['prestation','Prestation',['Analyse','Examen','Échographie','Consultation']],['total','Prix total','number',1],['paye','Montant encaissé','number'],['mode','Mode de paiement',['Espèces','Chèque','Virement','Mobile money']]]],
 prelevements:['Prélèvements',['admin','reception','laboratoire','biologiste'],[PAT,['numero','N° d’échantillon','text',1],['type','Type de prélèvement','text',1],['preleveur','Préleveur'],['date_heure','Date et heure','datetime-local',1],['statut','Statut',['En attente','Prélevé','Réceptionné','En cours d’analyse','Analyse terminée','Rejeté','Archivé']],['non_conformite','Non-conformité','area']]],
 fournisseurs:['Fournisseurs',FIN,[N,['telephone','Téléphone'],['adresse','Adresse']],1],
 stocks:['Stocks et consommables',['admin','laboratoire','biologiste'],[D,['lot','Numéro de lot'],['peremption','Péremption','date'],['quantite','Quantité','number',1],['seuil','Seuil d’alerte','number',1],['fournisseur_id','Fournisseur','fournisseurs']],1],
 personnel:['Personnel',['admin'],[N,['poste','Poste'],['telephone','Téléphone'],['horaires','Horaires'],['conges','Congés','area']],1],
 depenses:['Dépenses',FIN,[DATE,D,M],1],
 societes:['Sociétés et conventions',FIN,[N,['adresse','Adresse'],['telephone','Téléphone'],['part_analyse','Part payée par le patient – analyses (%)','number',1],['part_examen','Part patient – examens et consultations (%)','number',1],['part_echo','Part patient – échographies (%)','number',1]],1],
 medecins:['Médecins',['admin'],[N,['specialite','Spécialité'],['telephone','Téléphone']],1],
 services:['Services',['admin'],[D],1],motifs:['Motifs de consultation',['admin'],[D],1],
 medicaments:['Médicaments',['admin','medecin'],[D,['forme','Forme']],1],posologies:['Posologies',['admin','medecin'],[D],1],
 planification:['Planification',['admin','reception'],[MD,['jour','Jour',['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'],1],['heures','Heures','text',1]],1]};
const LISTES=['motifs','medicaments','posologies'];// enregistrés en texte
const isRef=t=>typeof t==='string'&&!!(M_[t]||t==='patients');
const lbl=t=>t==='patients'||t==='medecins'||t==='fournisseurs'||t==='societes'?'nom':'designation';
const sqlType=t=>Array.isArray(t)||LISTES.includes(t)?'text':isRef(t)?`int references ${t}(id)`:({number:'numeric',date:'date','datetime-local':'timestamp'}[t]||'text');
const order=['fournisseurs','stocks','personnel','depenses','prelevements','medecins','services','motifs','medicaments','posologies','societes','planification','rendezvous','consultations','ordonnances','echographies','caisse'];
const schema=order.map(k=>`create table if not exists ${k}(id serial primary key,${M_[k][2].map(([n,,t])=>n+' '+sqlType(t||'text'))}${k==='caisse'?',societe text,taux numeric,part_patient numeric,part_societe numeric':''})`).join(';')+';alter table caisse add column if not exists paye numeric';
const fr=v=>v instanceof Date?v.toLocaleString('fr-FR',v.getHours()||v.getMinutes()?{dateStyle:'short',timeStyle:'short'}:{dateStyle:'short'}):v;
module.exports=(app,{q,h,page,esc,log,only})=>{
 const field=async([n,l,t='text',req],v)=>{const r=req?' required':'';let c;
  if(Array.isArray(t))c=`<select name="${n}">${t.map(o=>`<option${o===v?' selected':''}>${o}</option>`).join('')}</select>`;
  else if(isRef(t)){const txt=LISTES.includes(t),o=await q(`select id,${lbl(t)} l${t==='patients'?',matricule m':''} from ${t} order by 2`);
   c=`<select name="${n}"${r}><option value="">—</option>${o.map(x=>{const val=txt?x.l:x.id;return`<option value="${esc(val)}"${String(val)===String(v)?' selected':''}>${esc(x.l)}${x.m?' ('+esc(x.m)+')':''}</option>`}).join('')}</select>`}
  else if(t==='area')c=`<textarea name="${n}" rows="3">${esc(v)}</textarea>`;
  else{if(v instanceof Date)v=new Date(v-v.getTimezoneOffset()*6e4).toISOString().slice(0,t==='date'?10:16);
   c=`<input name="${n}" type="${t}" step="${t==='number'?'any':''}" value="${esc(v)}"${r}>`}
  return`<label>${l}${c}</label>`};
 const get=(req,res,next)=>{const m=M_[req.params.k];if(!Object.hasOwn(M_,req.params.k))return res.sendStatus(404);req.m=m;only(...m[1])(req,res,next)};
 app.get('/g/:k',get,h(async(req,res)=>{const k=req.params.k,[titre,,F]=req.m,id=parseInt(req.query.id)||0;
  const cur=id?(await q(`select * from ${k} where id=$1`,[id]))[0]||{}:req.query;
  const cols=F.map(([n,,t])=>isRef(t)&&!LISTES.includes(t)?`(select ${lbl(t)} from ${t} where id=x.${n}) ${n}`:'x.'+n);
  if(k==='caisse')cols.push('societe','taux','part_patient','part_societe','greatest(part_patient-coalesce(paye,0),0) reste');
  const rows=await q(`select x.id,${cols} from ${k} x order by x.id desc limit 200`);
  const heads=F.map(f=>[f[0],f[1]]).concat(k==='caisse'?[['societe','Société'],['taux','% patient'],['part_patient','Patient paie'],['part_societe','Société paie'],['reste','Reste dû']]:[]);
  const inputs=await Promise.all(F.map(f=>field(f,cur[f[0]]??(f[2]==='date'?new Date():undefined))));
  res.send(page(req,titre,`<form method="post" action="/g/${k}" class="grid card"><input type="hidden" name="id" value="${id||''}">${inputs.join('')}<div><button>${id?'Modifier':'Ajouter'}</button></div></form><div class="scroll"><table><tr>${heads.map(x=>`<th>${x[1]}`).join('')}<th></tr>${rows.map(r=>`<tr>${heads.map(x=>`<td>${esc(fr(r[x[0]]))}`).join('')}<td><a href="/g/${k}?id=${r.id}">Modifier</a>${req.user.role==='admin'?`<form method="post" action="/g/${k}/${r.id}/supprimer" onsubmit="return confirm('Supprimer cette ligne ?')"><button>Supprimer</button></form>`:''}`).join('')}</table></div>`))}));
 const erreur=(req,res,msg)=>res.status(400).send(page(req,'Enregistrement impossible',`<p class="err">${esc(msg)}</p><p>Revenez à la page précédente pour corriger.</p>`));
 app.post('/g/:k',get,h(async(req,res)=>{const k=req.params.k,id=parseInt(req.body.id)||0;
  const n=req.m[2].map(f=>f[0]),v=n.map(x=>String(req.body[x]||'').trim()||null);
  try{if(k==='caisse'){
     const [p]=await q('select societe from patients where id=$1',[req.body.patient_id]),total=Number(req.body.total);let taux=100;
     if(p?.societe){const [s]=await q('select * from societes where lower(trim(nom))=lower(trim($1))',[p.societe]);
      if(!s)return erreur(req,res,`Aucune convention pour la société « ${p.societe} ». Créez-la dans Sociétés et conventions.`);
      taux=Number(s[{Analyse:'part_analyse','Échographie':'part_echo'}[req.body.prestation]||'part_examen'])}
     const part=Math.round(total*taux)/100;n.push('societe','taux','part_patient','part_societe');v.push(p?.societe||null,taux,part,total-part)}
   if(id)await q(`update ${k} set ${n.map((c,i)=>c+'=$'+(i+1))} where id=$${n.length+1}`,[...v,id]);
   else await q(`insert into ${k}(${n}) values(${n.map((_,i)=>'$'+(i+1))})`,v);
   await log(req,(id?'Modification ':'Ajout ')+k);res.redirect('/g/'+k)}
  catch(e){if(!/^2[23]/.test(e.code))throw e;erreur(req,res,'Valeur manquante ou incorrecte.')}}));
 app.post('/g/:k/:id(\\d+)/supprimer',get,only('admin'),h(async(req,res)=>{try{await q(`delete from ${req.params.k} where id=$1`,[req.params.id])}catch(e){if(e.code!=='23503')throw e;return erreur(req,res,'Cette ligne est utilisée ailleurs.')}
  await log(req,'Suppression '+req.params.k+' '+req.params.id);res.redirect('/g/'+req.params.k)}));
 app.get('/app',h(async(req,res)=>{const [s]=await q(`select (select count(*) from patients) p,(select count(*) from rendezvous where date_heure::date=current_date) r,(select count(*) from demandes where valide_le is null) d,(select count(*) from stocks where quantite<=seuil or peremption<current_date+30) a`);
  const tuiles=[['/patients','Patients'],['/demandes','Examens'],...order.filter(k=>M_[k][1].includes(req.user.role)).map(k=>['/g/'+k,M_[k][0]]),...(req.user.role==='admin'?[['/utilisateurs','Utilisateurs'],['/journal','Journal']]:[]),...(FIN.includes(req.user.role)?[['/statistiques','Statistiques']]:[]),['/mot-de-passe','Mon mot de passe']];
  res.send(page(req,'Tableau de bord',`<div class="grid">${[[s.p,'patients enregistrés'],[s.r,'rendez-vous aujourd’hui'],[s.d,'demandes à valider'],[s.a,'alertes de stock']].map(x=>`<div class="card"><b style="font-size:36px;color:var(--p)">${x[0]}</b><br>${x[1]}</div>`).join('')}</div><h2>Modules</h2><div class="grid">${tuiles.map(t=>`<a class="card tile" href="${t[0]}">${t[1]}</a>`).join('')}</div>`))}));
 app.get('/statistiques',only(...FIN),h(async(req,res)=>{const d=req.query.du||new Date().toISOString().slice(0,8)+'01',a=req.query.au||new Date().toISOString().slice(0,10);
  if(![d,a].every(x=>/^\d{4}-\d\d-\d\d$/.test(x)))return res.sendStatus(400);
  const l=await q(`select 'Consultations' l,count(*) v from consultations where date between $1 and $2 union all select 'Demandes d’examens',count(*) from demandes where date::date between $1 and $2 union all select 'Échographies',count(*) from echographies where date between $1 and $2 union all select 'Total facturé',coalesce(sum(total),0) from caisse where date between $1 and $2 union all select 'Part patients',coalesce(sum(part_patient),0) from caisse where date between $1 and $2 union all select 'Part sociétés',coalesce(sum(part_societe),0) from caisse where date between $1 and $2`,[d,a]);
  const c=await q(`select r.categorie l,count(*)::int v from resultats r join demandes x on x.id=r.demande_id where x.date::date between $1 and $2 group by 1 order by 2 desc`,[d,a]),max=c[0]?.v||1;
  res.send(page(req,'Statistiques',`<form class="grid card"><label>Du<input type="date" name="du" value="${d}"></label><label>Au<input type="date" name="au" value="${a}"></label><div><button>Afficher</button></div></form><table>${l.map(x=>`<tr><th>${x.l}<td>${x.v}`).join('')}</table><h2>Examens par catégorie</h2>${c.map(x=>`<div>${esc(x.l)} : ${x.v}<div style="height:14px;background:var(--p);width:${Math.round(100*x.v/max)}%"></div></div>`).join('')||'<p>Aucun examen sur la période.</p>'}`))}));
 app.get('/journal',only('admin'),h(async(req,res)=>{const l=await q('select * from journal order by id desc limit 200');res.send(page(req,'Journal',`<table>${l.map(x=>`<tr><td>${esc(fr(x.quand))}<td>${esc(x.utilisateur)}<td>${esc(x.action)}`).join('')}</table>`))}));
};
Object.assign(module.exports,{schema,menu:role=>Object.entries(M_).filter(([,m])=>m[1].includes(role)).map(([k,m])=>({k,t:m[0],param:!!m[3]}))});
