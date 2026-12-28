const express=require('express'),session=require('cookie-session'),{Pool}=require('pg'),crypto=require('crypto');
const {DATABASE_URL,SESSION_SECRET,ADMIN_PASSWORD,NODE_ENV}=process.env;
if(!DATABASE_URL||!SESSION_SECRET)throw new Error('DATABASE_URL et SESSION_SECRET sont obligatoires');
const labo=require('./labo'),gest=require('./gest'),vit=require('./vitrine');
const db=new Pool({connectionString:DATABASE_URL}),q=async(s,p)=>(await db.query(s,p)).rows;
const hash=(p,s=crypto.randomBytes(16).toString('hex'))=>s+':'+crypto.scryptSync(p,s,64).toString('hex');
const check=(p,h)=>crypto.timingSafeEqual(Buffer.from(hash(p,h.split(':')[0])),Buffer.from(h));
const ROLES={admin:'Administrateur',reception:'Réception',caisse:'Caisse',medecin:'Médecin',laboratoire:'Technicien',biologiste:'Biologiste',patient:'Patient'};
const FIELDS=[['matricule','Matricule','text',1],['nom','Nom et prénom','text',1],['sexe','Sexe',['','F','M']],['naissance','Date de naissance','date'],['telephone','Téléphone','tel'],['adresse','Adresse'],['ville','Ville'],['nin','Numéro d’identité (NIN)'],['groupe_sanguin','Groupe sanguin',['','A+','A-','B+','B-','AB+','AB-','O+','O-']],['profession','Profession'],['situation','Situation familiale'],['societe','Société / mutuelle'],['num_assurance','Numéro d’assurance'],['ant_medicaux','Antécédents médicaux','area'],['ant_chirurgicaux','Antécédents chirurgicaux','area'],['ant_familiaux','Antécédents familiaux','area'],['ant_gyneco','Antécédents gynéco-obstétricaux','area']];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const CSS=`:root{color-scheme:light}body{margin:0;font:16px/1.5 system-ui,sans-serif;background:#f3f7f9;color:#14212b}header{background:var(--p);padding:12px 20px;display:flex;gap:20px;flex-wrap:wrap;align-items:center}header a,header button{color:#fff;background:none;border:0;font:inherit;cursor:pointer}header form{margin-left:auto}main{max-width:1100px;margin:auto;padding:20px}input,select,textarea{font:inherit;padding:9px;border:1px solid #789;border-radius:4px;width:100%;box-sizing:border-box}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}main button,.btn{font:inherit;background:var(--p);color:#fff;border:0;border-radius:4px;padding:10px 18px;text-decoration:none;cursor:pointer}.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;background:#fff}td,th{text-align:left;padding:10px;border-bottom:1px solid #d5dde3}.err{color:#a11}summary{color:#fff;cursor:pointer}details{position:relative}details div{position:absolute;z-index:2;background:var(--p);padding:12px;display:grid;gap:8px;min-width:220px;border-radius:4px}.card{background:#fff;padding:18px;border-radius:8px;box-shadow:0 1px 4px #0002;margin-bottom:14px}.tile{font-weight:600;color:var(--p);text-decoration:none;border-top:4px solid var(--p)}td form{display:inline;margin-left:10px}`;
const nav=req=>{const m=gest.menu(req.user.role),a=(u,t)=>`<a href="${u}">${t}</a>`,adm=req.user.role==='admin';
if(req.user.role==='patient')return`<header>${a('/espace','Mes résultats')}${a('/mot-de-passe','Mot de passe')}<form method="post" action="/deconnexion"><button>Déconnexion</button></form></header>`;
return`<header><b style="color:#fff">${vit.brand()}</b>${a('/app','Tableau de bord')}${a('/patients','Patients')}${a('/demandes','Examens')}${m.filter(x=>!x.param).map(x=>a('/g/'+x.k,x.t)).join('')}<details><summary>Paramètres</summary><div>${m.filter(x=>x.param).map(x=>a('/g/'+x.k,x.t)).join('')}${['admin','laboratoire','biologiste'].includes(req.user.role)?a('/catalogue','Catalogue'):''}${['admin','caisse'].includes(req.user.role)?a('/statistiques','Statistiques'):''}${adm?a('/utilisateurs','Utilisateurs')+a('/journal','Journal')+a('/parametres','Paramètres généraux'):''}${['admin','reception'].includes(req.user.role)?a('/demandes-rdv','Rendez-vous en ligne'):''}${a('/mot-de-passe','Mot de passe')}</div></details><form method="post" action="/deconnexion"><button>Déconnexion (${esc(req.user.login)})</button></form></header>`};
const page=(req,title,body)=>`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} – ${esc(vit.S.nom)}</title><style>${CSS}${vit.theme()}</style>${req.user?nav(req):''}<main><h1>${esc(title)}</h1>${body}</main></html>`;
const input=([n,l,t='text',req],v)=>`<label>${l}${Array.isArray(t)?`<select name="${n}">${t.map(o=>`<option${o===v?' selected':''}>${o}</option>`).join('')}</select>`:t==='area'?`<textarea name="${n}" rows="3">${esc(v)}</textarea>`:`<input name="${n}" type="${t}" value="${esc(v)}"${req?' required':''}>`}</label>`;
const log=(req,action)=>q('insert into journal(utilisateur,action) values($1,$2)',[req.user.login,action]);
const app=express();app.set('trust proxy',1);
app.use(express.urlencoded({extended:false,limit:'600kb'}),session({secret:SESSION_SECRET,sameSite:'strict',secure:NODE_ENV==='production',httpOnly:true,maxAge:8*3600e3}));
const h=f=>(req,res,next)=>f(req,res).catch(next);
const tries=new Map();
const loginPage=(req,msg='')=>vit.login(msg);
vit.publics(app,{q,h});
app.get('/connexion',(req,res)=>res.send(loginPage(req)));
app.post('/connexion',h(async(req,res)=>{
 const t=tries.get(req.ip)||{n:0,at:Date.now()};if(Date.now()-t.at>9e5){t.n=0;t.at=Date.now()}
 if(t.n>=10)return res.status(429).send(loginPage(req,'Trop d’essais. Réessayez dans 15 minutes.'));
 const [u]=await q('select * from utilisateurs where login=$1 and actif',[String(req.body.login||'')]);
 if(!u||!check(String(req.body.password||''),u.mdp)){t.n++;tries.set(req.ip,t);return res.status(401).send(loginPage(req,'Identifiant ou mot de passe incorrect.'))}
 tries.delete(req.ip);req.session={id:u.id};res.redirect('/')}));
app.use((req,res,next)=>q('select * from utilisateurs where id=$1 and actif',[req.session.id||0]).then(([u])=>{if(!u)return res.redirect('/connexion');req.user=u;
 if(u.role==='patient'&&!/^\/(espace(\/\d+)?|mot-de-passe|deconnexion)$/.test(req.path))return res.redirect('/espace');next()}).catch(next));
app.post('/deconnexion',(req,res)=>{req.session=null;res.redirect('/connexion')});
const only=(...r)=>(req,res,next)=>r.includes(req.user.role)?next():res.status(403).send(page(req,'Accès refusé','<p>Votre profil ne permet pas cette action.</p>'));
const canEdit=only('admin','reception','medecin');
app.get('/patients',h(async(req,res)=>{const s=String(req.query.q||'');
 const rows=await q('select * from patients where nom ilike $1 or matricule ilike $1 or telephone ilike $1 order by nom limit 100',['%'+s+'%']);
 res.send(page(req,'Patients',`<form><input name="q" aria-label="Rechercher" placeholder="Nom, matricule ou téléphone" value="${esc(s)}"></form><p><a class="btn" href="/patients/nouveau">Nouveau patient</a></p>${rows.length?`<div class="scroll"><table><tr><th>Matricule<th>Nom<th>Téléphone<th>Examens</tr>${rows.map(p=>`<tr><td>${esc(p.matricule)}<td><a href="/patients/${p.id}">${esc(p.nom)}</a><td>${esc(p.telephone)}<td>${['admin','laboratoire','reception','medecin'].includes(req.user.role)?`<a class="btn" href="/patients/${p.id}/demande" aria-label="Ajouter des examens pour ${esc(p.nom)}">+</a>`:''}`).join('')}</table></div>`:'<p>Aucun patient trouvé.</p>'}`))}));
const form=(req,p,msg='')=>page(req,p.id?'Fiche patient':'Nouveau patient',`<p class="err">${msg}</p><form method="post" class="grid">${FIELDS.map(f=>input(f,p[f[0]])).join('')}<div><button>Enregistrer le patient</button></div></form>${p.id?`<p><a class="btn" href="/patients/${p.id}/demande">Nouvelle demande d’examens</a></p>${['admin','reception'].includes(req.user.role)?`<form method="post" action="/patients/${p.id}/acces" class="card"><label>Mot de passe de l’espace patient (8 caractères minimum)<input type="password" name="password" minlength="8" required></label><p><button>Créer ou réinitialiser l’accès patient</button></p></form>`:''}`:''}`);
app.get('/patients/nouveau',canEdit,(req,res)=>res.send(form(req,{})));
app.get('/patients/:id(\\d+)',h(async(req,res)=>{const [p]=await q("select *,to_char(naissance,'YYYY-MM-DD') naissance from patients where id=$1",[req.params.id]);p?res.send(form(req,p)):res.sendStatus(404)}));
app.post(['/patients/nouveau','/patients/:id(\\d+)'],canEdit,h(async(req,res)=>{
 const id=req.params.id,n=FIELDS.map(f=>f[0]),v=n.map(k=>String(req.body[k]||'').trim()||null);
 try{const [p]=id?await q(`update patients set ${n.map((k,i)=>`${k}=$${i+1}`)} where id=$${n.length+1} returning id`,[...v,id]):await q(`insert into patients(${n}) values(${n.map((_,i)=>'$'+(i+1))}) returning id`,v);
  await log(req,(id?'Modification':'Création')+' patient '+p.id);res.redirect('/patients')}
 catch(e){if(!['23505','23502'].includes(e.code))throw e;res.status(400).send(form(req,{...req.body,id},'Matricule déjà utilisé ou champ obligatoire vide.'))}}));
app.get('/utilisateurs',only('admin'),h(async(req,res)=>{const u=await q('select * from utilisateurs order by login');
 res.send(page(req,'Utilisateurs',`<div class="scroll"><table><tr><th>Identifiant<th>Profil<th>Imprimer / PDF<th>État</tr>${u.map(x=>`<tr><td>${esc(x.login)}<td>${ROLES[x.role]}<td>${x.imprimer?'Oui':'Non'}<td>${x.id===req.user.id?'Vous':`<a href="/utilisateurs/${x.id}/mdp">Nouveau mot de passe</a><form method="post" action="/utilisateurs/${x.id}"><button>${x.actif?'Désactiver':'Réactiver'}</button></form>`}`).join('')}</table></div><h2>Ajouter un utilisateur</h2><form method="post" class="grid">${input(['login','Identifiant','text',1],'')}<label>Mot de passe (8 caractères minimum)<input type="password" name="password" minlength="8" required></label><label>Profil<select name="role">${Object.entries(ROLES).map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select></label><label>Imprimer et exporter en PDF<select name="imprimer"><option value="">Non</option><option value="1">Oui</option></select></label><div><button>Ajouter l’utilisateur</button></div></form>`))}));
app.post('/utilisateurs',only('admin'),h(async(req,res)=>{const {login,password,role,imprimer}=req.body;
 if(!login||!ROLES[role]||String(password).length<8)return res.sendStatus(400);
 await q('insert into utilisateurs(login,mdp,role,imprimer) values($1,$2,$3,$4) on conflict do nothing',[login.trim(),hash(password),role,!!imprimer]);
 await log(req,'Ajout utilisateur '+login);res.redirect('/utilisateurs')}));
app.post('/utilisateurs/:id(\\d+)',only('admin'),h(async(req,res)=>{if(+req.params.id!==req.user.id){await q('update utilisateurs set actif=not actif where id=$1',[req.params.id]);await log(req,'Activation/désactivation utilisateur '+req.params.id)}res.redirect('/utilisateurs')}));
labo(app,{q,h,page,input,esc,log,only,hash});
gest(app,{q,h,page,esc,log,only});vit.prive(app,{q,h,page,log,only,hash});
const mdp=(msg='')=>`<p class="err">${msg}</p><form method="post" class="grid"><label>Mot de passe actuel<input type="password" name="ancien" required></label><label>Nouveau (8 caractères minimum)<input type="password" name="nouveau" minlength="8" required></label><div><button>Changer le mot de passe</button></div></form>`;
app.get('/mot-de-passe',(req,res)=>res.send(page(req,'Mon mot de passe',mdp())));
app.post('/mot-de-passe',h(async(req,res)=>{const {ancien,nouveau}=req.body;if(!check(String(ancien),req.user.mdp)||String(nouveau).length<8)return res.status(400).send(page(req,'Mon mot de passe',mdp('Mot de passe actuel incorrect ou nouveau trop court.')));
 await q('update utilisateurs set mdp=$1 where id=$2',[hash(nouveau),req.user.id]);await log(req,'Changement de mot de passe');res.redirect('/')}));
app.use((e,req,res,next)=>{console.error(e.message);res.status(500).send('Erreur du serveur. Réessayez.')});
(async()=>{
 await db.query(`create table if not exists utilisateurs(id serial primary key,login text unique not null,mdp text not null,role text not null,imprimer boolean not null default false,actif boolean not null default true);
 create table if not exists patients(id serial primary key,${FIELDS.map(([n,,t,r])=>`${n} ${t==='date'?'date':'text'}${r?' not null':''}${n==='matricule'?' unique':''}`)});
 create table if not exists journal(id serial primary key,quand timestamptz default now(),utilisateur text,action text)`);
 await db.query(labo.schema);await db.query('alter table utilisateurs add column if not exists patient_id int');await db.query(gest.schema);await db.query(vit.schema);await vit.load(q);
 if(ADMIN_PASSWORD)await q("insert into utilisateurs(login,mdp,role,imprimer) values('admin',$1,'admin',true) on conflict do nothing",[hash(ADMIN_PASSWORD)]);
 app.listen(process.env.PORT||3000,()=>console.log('prêt'));
})();
