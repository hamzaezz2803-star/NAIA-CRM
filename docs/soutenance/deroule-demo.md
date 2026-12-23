# Déroulé de la démo — soutenance NAIA-os

Vérifications faites le 23/12/2026.

## 1. Ce soir (obligatoire)

1. Ouvrir https://supabase.com/dashboard avec le compte propriétaire du projet
   `etgxhfsantjhughrcewr`, puis cliquer sur **Restore project** s'il est en pause.
2. Attendre qu'il soit actif, puis lancer l'application : `npm run dev`.
3. Ouvrir http://localhost:3000/login et se connecter avec Google.
4. Contrôler le nom en haut à droite : si « **Dev Bypass** » s'affiche, la connexion
   n'est pas active et l'extraction IA, « Fait », Drive et la voix ne marcheront pas.
5. Demain matin, relancer `npm run demo:data` : les 15 leads fictifs sont remis à neuf, avec
   des dates calculées à partir du jour même. `npm run demo:data:remove` les retire.
   Les autres leads ne sont pas modifiés.
6. Répéter la démo complète une fois (partie 3).
7. Compléter les diapositives 1, 9, 10 et 25, qui contiennent encore « [À compléter] »
   ou « [Nom du présentateur] ».

## 2. Demain, 30 minutes avant

1. Brancher le chargeur, vérifier Internet, préparer un partage de connexion.
2. Fermer les applications inutiles et couper les notifications Windows.
3. Lancer `npm run dev`, se reconnecter avec Google. **Utiliser Microsoft Edge** :
   NAIA y parle avec la voix française naturelle « Denise ». Dans Chrome, la voix est plus robotique.
4. Passer en **thème clair** (icône soleil/lune) : en thème sombre, les libellés du
   formulaire « Nouveau lead » sont illisibles.
5. Ouvrir une fois chaque page de la démo, pour qu'elles soient déjà compilées.
6. Garder ouverts : la présentation, l'application, le dossier `docs/captures-rapport`.

## 3. Démo devant le jury (plan A, environ 7 minutes)

| Étape         | Ce que je fais                                                                                      | Ce que je dis                                                                         |
| ------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 1. Connexion  | `/login` → connexion Google                                                                         | « L'accès est réservé aux comptes autorisés ; il n'y a pas d'inscription publique. »  |
| 2. Dashboard  | Montrer les 4 indicateurs et les leads récents                                                      | « En un coup d'œil, l'état de l'activité commerciale. »                               |
| 3. Pipeline   | **CRM → Pipeline**, montrer Retards, Cette semaine, puis Kanban / Liste                             | « Il remplace le tableau Trello, avec un suivi des échéances. »                       |
| 4. Lead IA    | **Nouveau lead** → coller la phrase ci-dessous → **Extraire avec l'IA**                             | « L'IA remplit le formulaire, mais c'est moi qui vérifie et qui valide. »             |
| 5. Création   | Compléter les champs manquants (poste, date) → **Créer le lead**                                    | « La validation humaine permet de corriger ce que l'IA n'a pas extrait. »             |
| 6. Suivi      | Glisser le lead vers une autre étape, puis cliquer **Fait** sur une action                          | « L'action est terminée sans changer l'étape : c'est le diagramme de séquence n° 2. » |
| 7. Relance IA | Ouvrir la **fiche** du lead → Actions avancées → **Relance IA**                                     | « Email et WhatsApp sont préparés, rien n'est envoyé automatiquement. »               |
| 8. Drive      | **Dossiers Drive** → ouvrir un dossier déjà créé                                                    | « Chaque client a la même arborescence de dossiers. »                                 |
| 9. NAIA       | Ouvrir `/naia` : le robot salue → cliquer « Quelles sont mes priorités commerciales aujourd'hui ? » | « L'assistant répond à partir des données du CRM. »                                   |

Phrase à coller à l'étape 4 :

> J'ai parlé à Karim Saidi, directeur commercial de Atlas Telecom, pour un projet IA CRM, à relancer vendredi.

À la voix, avec NAIA : cliquer **Parler**, attendre « Parle maintenant », vérifier que la barre **Micro** bouge,
puis demander « Quelle est l'opportunité qui a été perdue ? ». Se taire 2 secondes, ou cliquer **Terminer**.
Garder 3 questions par minute au maximum, et 30 questions orales par jour.

Autres demandes qui marchent (connecté avec Google) : « liste des meetings », « quels leads sont en retard ? »,
« liste des clients », « redirige-moi vers le pipeline », « ouvre les relances ».

Pendant la recherche, une miniature du CRM montre la page et les leads utilisés pour la réponse. Si le jury demande :
« c'est une visualisation de la source ; NAIA lit les données côté serveur, elle ne clique pas dans l'interface ».

### Projets et documents (connecté avec Google)

1. Ouvrir **Projects** : chaque lead « Gagné » est un projet.
2. Cliquer sur **Créer le plan type (5 étapes)**, puis passer « Réunion de lancement » à **Terminé** : la barre avance.
3. Cliquer sur **Créer le document** : le plan reprend les étapes. Compléter un passage, puis **Télécharger en Word**.

À dire : « rien n'est envoyé au client et aucun prix n'est inventé, l'humain complète et valide ».

### À éviter

- Interroger NAIA sans être connecté avec Google : elle ne voit pas les leads et répond « 0 lead à relancer ».
- Le bouton « Relance IA » de la **carte** : les brouillons ne s'affichent que dans la fiche.
- Pitch PowerPoint (en bas de Docs Generator), transcription des meetings, brief quotidien, Slack, WhatsApp : non configurés.
- Questions à NAIA sur les projets : ses réponses utilisent encore des données simulées.
- HR, Finance, Automations : pages vitrines, à présenter comme des perspectives.

## 4. Plan B : pas de base ou pas d'Internet

Arrêter le serveur (Ctrl+C), puis dans PowerShell :

```powershell
npm run demo
```

Attendre le message « **Démo prête** » (environ 15 secondes, les pages sont préchargées),
puis ouvrir http://localhost:3000/dashboard. Les leads de démonstration s'affichent sans
connexion, et une ancienne session Google expirée ne ralentit plus l'application.

| Fonctionne                                           | Ne fonctionne pas                                                               |
| ---------------------------------------------------- | ------------------------------------------------------------------------------- |
| Dashboard, pipeline, relances, fiches clients        | Extraction IA (« Not authenticated »)                                           |
| Création **manuelle** d'un lead                      | Bouton « Fait »                                                                 |
| Chat NAIA (Internet nécessaire pour la réponse Groq) | Voix ElevenLabs (la voix du navigateur prend le relais), enregistrement en base |

Un lead créé dans ce mode disparaît au redémarrage du serveur. Le dire franchement au
jury : « Je suis en mode démonstration, avec des données fictives. »

Si plus rien ne marche : commenter les 8 captures de `docs/captures-rapport`.

## 5. Questions probables du jury

- **Pourquoi un monolithe modulaire ?** Une petite équipe, un seul déploiement, mais des
  modules séparés (`src/features`) sur un socle commun (`src/platform`).
- **Comment les données sont-elles protégées ?** Chaque donnée métier est rattachée à une
  organisation et filtrée par les politiques RLS de Supabase, dans la base elle-même.
- **Et si l'IA se trompe ?** Elle propose, l'utilisateur valide. Aucun envoi externe
  n'est automatique.
- **Tous les tests passent-ils ?** 1001 sur 1006 sous Windows. Deux échecs viennent des
  fins de ligne Windows (ils passent avec des fins de ligne Linux). Les trois autres
  concernent le script d'import Trello, pas l'application web.
- **Que reste-t-il à faire ?** Configurer Slack, WhatsApp, le brief quotidien, la
  transcription et le générateur de documents.
