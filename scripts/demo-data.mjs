// Données fictives pour la soutenance.
//   npm run demo:data         ajoute (ou remet à neuf) les données fictives
//   npm run demo:data:remove  retire uniquement ces données fictives
// Les identifiants sont fixes : les autres leads ne sont jamais modifiés.
import { createClient } from "@supabase/supabase-js";

const PRODUCTION_PROJECT = "juqhonvapkrlylvseolu";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) throw new Error("Configuration Supabase absente.");
if (url.includes(PRODUCTION_PROJECT)) {
  throw new Error("Refusé : ce script ne s'exécute pas sur la production.");
}

const db = createClient(url, key, { auth: { persistSession: false } });

const id = (type, index) =>
  `de300000-0000-4000-8000-${String(type * 1000 + index).padStart(12, "0")}`;
const at = (days, hour = 10) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
};

const tags = [
  ["Prioritaire", "red"],
  ["Grand compte", "purple"],
  ["PME", "blue"],
  ["Recommandation", "teal"],
];

// `due` : jours par rapport à aujourd'hui (négatif = en retard).
// `tags` : positions dans la liste ci-dessus.
// prettier-ignore
const leads = [
  { company: "Zellige Digital", industry: "Services numériques", contact: "Salma Idrissi", job: "Directrice générale", topic: "Automatisation du suivi commercial", source: "LinkedIn", status: "lead-to-contact", action: "Appeler Salma pour qualifier le besoin", due: 1, tags: [2] },
  { company: "Oasis Agro Démo", industry: "Agroalimentaire", contact: "Mehdi Bennis", job: "Responsable export", topic: "Tableau de bord des exportations", source: "Salon professionnel", status: "lead-to-contact", action: "Envoyer un email de présentation", due: 3, tags: [2] },
  { company: "Kasbah Immobilier Démo", industry: "Immobilier", contact: "Nadia Chraibi", job: "Directrice commerciale", topic: "Gestion des demandes clients", source: "Site web", status: "lead-to-contact", action: "Identifier le décideur du projet", due: -1, tags: [] },
  { company: "Rif Logistique Démo", industry: "Transport et logistique", contact: "Omar Tahiri", job: "Directeur des opérations", topic: "Suivi des livraisons en temps réel", source: "Recommandation", status: "contacted", action: "Envoyer une étude de cas logistique", due: 2, contacted: -2, comment: "Premier échange positif, souhaite voir un exemple concret.", tags: [3] },
  { company: "Medina Textile Démo", industry: "Textile", contact: "Imane Lahlou", job: "Responsable des systèmes d'information", topic: "Connexion CRM et stock", source: "LinkedIn", status: "contacted", action: "Planifier une réunion de découverte", due: 5, contacted: -3, comment: "Utilise plusieurs fichiers Excel, cherche un outil unique.", tags: [2] },
  { company: "Atlas Énergie Démo", industry: "Énergie", contact: "Youssef Amrani", job: "Directeur général", topic: "Prévision de la consommation", source: "Événement", status: "to-follow-up", action: "Relancer Youssef sur le budget 2027", due: -3, contacted: -10, comment: "Budget en cours de validation par la direction.", tags: [0, 1] },
  { company: "Safran Hôtels Démo", industry: "Hôtellerie", contact: "Leila Benjelloun", job: "Directrice marketing", topic: "Assistant IA pour les réservations", source: "Recommandation", status: "to-follow-up", action: "Relancer après la démonstration", due: -2, contacted: -8, comment: "Très intéressée par l'assistant IA.", tags: [0, 3] },
  { company: "Argane Cosmétiques Démo", industry: "Cosmétique", contact: "Hajar Mansouri", job: "Fondatrice", topic: "Suivi des distributeurs", source: "Site web", status: "to-follow-up", action: "Appeler Hajar pour confirmer le périmètre", due: 1, contacted: -5, comment: "Souhaite commencer par un projet pilote.", tags: [2] },
  { company: "Clinique Al Amal Démo", industry: "Santé", contact: "Karim Ziani", job: "Directeur administratif", topic: "Digitalisation de la prise de rendez-vous", source: "Recommandation", status: "meeting-booked", action: "Préparer la démonstration du CRM", due: 2, contacted: -1, comment: "Réunion confirmée avec trois participants.", tags: [0] },
  { company: "Banque Horizon Démo", industry: "Finance", contact: "Sofia Kettani", job: "Responsable innovation", topic: "Analyse des demandes clients par IA", source: "LinkedIn", status: "meeting-booked", action: "Envoyer l'ordre du jour de la réunion", due: 4, contacted: -2, comment: "Demande des garanties sur la sécurité des données.", tags: [1] },
  { company: "Detroit Pièces Auto Démo", industry: "Automobile", contact: "Anas Berrada", job: "Directeur des achats", topic: "Portail fournisseurs", source: "Salon professionnel", status: "proposal-sent", action: "Obtenir un retour sur la proposition", due: -1, contacted: -6, comment: "Proposition envoyée, comparaison avec un concurrent.", tags: [0, 1] },
  { company: "École Avenir Démo", industry: "Éducation", contact: "Meryem Fassi", job: "Directrice", topic: "Plateforme de suivi des inscriptions", source: "Site web", status: "proposal-sent", action: "Répondre aux questions sur le planning", due: 3, contacted: -4, comment: "Proposition bien reçue, questions sur les délais.", tags: [2] },
  { company: "Sahara Voyages Démo", industry: "Tourisme", contact: "Rachid Ouazzani", job: "Gérant", topic: "CRM et relances automatiques", source: "Recommandation", status: "won", action: "Organiser la réunion de lancement", due: 6, contacted: -1, comment: "Contrat accepté, démarrage prévu prochainement.", tags: [3] },
  { company: "Nour Distribution Démo", industry: "Distribution", contact: "Ghita Alaoui", job: "Directrice générale", topic: "Tableau de bord des ventes", source: "LinkedIn", status: "won", action: "Signature du contrat", due: -7, done: true, contacted: -7, comment: "Contrat signé, cliente satisfaite de la démonstration.", tags: [1] },
  { company: "Cèdre Mobilier Démo", industry: "Ameublement", contact: "Hamid Sebti", job: "Gérant", topic: "Site de vente en ligne", source: "Salon professionnel", status: "dead-end", contacted: -15, comment: "Projet reporté, budget insuffisant cette année.", tags: [] },
];

const manualTasks = [
  ["Mettre à jour la présentation commerciale", "todo", 1],
  ["Préparer le bilan mensuel des ventes", "in-progress", 2],
  ["Vérifier les coordonnées des nouveaux contacts", "todo", 4],
  ["Archiver les anciennes propositions", "done", -2],
];

const ids = (type, list) => list.map((_, index) => id(type, index + 1));
const companyIds = ids(1, leads);
const contactIds = ids(2, leads);
const leadIds = ids(3, leads);
const followUpIds = ids(4, leads);
const taskIds = ids(5, manualTasks);
const tagIds = ids(6, tags);

async function run(label, query) {
  const { data, error } = await query;
  if (error) throw new Error(`${label} : ${error.message}`);
  return data;
}

async function remove() {
  // Les tâches liées aux leads sont créées par la base, d'où `lead_id`.
  await run(
    "tâches liées",
    db.from("crm_tasks").delete().in("lead_id", leadIds),
  );
  await run("tâches", db.from("crm_tasks").delete().in("id", taskIds));
  await run("leads", db.from("crm_leads").delete().in("id", leadIds));
  await run("contacts", db.from("crm_contacts").delete().in("id", contactIds));
  await run(
    "entreprises",
    db.from("crm_companies").delete().in("id", companyIds),
  );
  await run("tags", db.from("crm_tags").delete().in("id", tagIds));
}

async function getOwner() {
  const owners = await run(
    "propriétaire",
    db
      .from("organization_memberships")
      .select("organization_id, profile_id")
      .eq("role", "owner"),
  );
  if (owners.length !== 1) {
    throw new Error(
      `Un seul propriétaire attendu, ${owners.length} trouvé(s).`,
    );
  }
  return owners[0];
}

async function add() {
  const { organization_id, profile_id } = await getOwner();
  const base = { organization_id, created_by_profile_id: profile_id };

  await remove();
  await run(
    "tags",
    db.from("crm_tags").insert(
      tags.map(([name, color], i) => ({
        id: tagIds[i],
        organization_id,
        name,
        color,
      })),
    ),
  );
  await run(
    "entreprises",
    db.from("crm_companies").insert(
      leads.map((lead, i) => ({
        ...base,
        id: companyIds[i],
        name: lead.company,
        industry: lead.industry,
        notes: "Entreprise fictive (démonstration).",
      })),
    ),
  );
  // Adresses example.com et numéros factices : aucun vrai destinataire.
  await run(
    "contacts",
    db.from("crm_contacts").insert(
      leads.map((lead, i) => ({
        ...base,
        id: contactIds[i],
        company_id: companyIds[i],
        name: lead.contact,
        job_title: lead.job,
        email: `contact${i + 1}@example.com`,
        phone: `+212 600 0000 ${String(i + 1).padStart(2, "0")}`,
      })),
    ),
  );
  await run(
    "leads",
    db.from("crm_leads").insert(
      leads.map((lead, i) => ({
        ...base,
        id: leadIds[i],
        company_id: companyIds[i],
        contact_id: contactIds[i],
        topic: lead.topic,
        source: lead.source,
        status: lead.status,
        notes: lead.comment ?? null,
        next_action: lead.action ?? null,
        next_action_state: lead.done ? "done" : "pending",
        lead_date: lead.due === undefined ? null : at(lead.due, 9 + (i % 8)),
        contact_job_title: lead.job,
        assigned_to_profile_id: profile_id,
        last_updated_by_profile_id: profile_id,
        last_contacted_at:
          lead.contacted === undefined ? null : at(lead.contacted),
        created_at: at(-20 + i),
      })),
    ),
  );
  await run(
    "tags des leads",
    db
      .from("crm_lead_tags")
      .insert(
        leads.flatMap((lead, i) =>
          lead.tags.map((tag) => ({
            lead_id: leadIds[i],
            tag_id: tagIds[tag],
          })),
        ),
      ),
  );
  await run(
    "historique des relances",
    db.from("crm_lead_follow_ups").insert(
      leads.flatMap((lead, i) =>
        lead.contacted === undefined
          ? []
          : [
              {
                ...base,
                id: followUpIds[i],
                lead_id: leadIds[i],
                contacted_at: at(lead.contacted),
                comment: lead.comment,
              },
            ],
      ),
    ),
  );
  await run(
    "tâches",
    db.from("crm_tasks").insert(
      manualTasks.map(([title, status, due], i) => ({
        ...base,
        id: taskIds[i],
        title,
        status,
        due_date: at(due, 15),
        assigned_to_profile_id: profile_id,
      })),
    ),
  );
}

if (process.argv.includes("--remove")) {
  await remove();
  console.log("Données fictives retirées.");
} else {
  await add();
  console.log(`${leads.length} leads fictifs ajoutés.`);
}
