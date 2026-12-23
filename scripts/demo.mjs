// Mode démonstration hors base : `npm run demo`.
// Affiche les leads fictifs intégrés, sans dépendre de Supabase.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const port = process.env.DEMO_PORT ?? "3000";
const origin = `http://localhost:${port}`;
const pages = [
  "/dashboard",
  "/dashboard/leads",
  "/dashboard/clients",
  "/dashboard/follow-ups",
  "/dashboard/drives",
  "/dashboard/tasks",
  "/naia",
  "/meetings",
];

const server = spawn(
  process.execPath,
  [
    fileURLToPath(
      new URL("../node_modules/next/dist/bin/next", import.meta.url),
    ),
    "dev",
    "--port",
    port,
  ],
  {
    env: {
      ...process.env,
      CRM_DUMMY_DATA: "enabled",
      // Le nom du cookie de session dépend de cette adresse : avec une adresse
      // locale, une ancienne session expirée du vrai projet est ignorée au lieu
      // d'être renouvelée pendant 30 s à chaque page.
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      SUPABASE_SERVICE_ROLE_KEY: "",
    },
    stdio: "inherit",
  },
);

let stopped = false;
server.on("exit", (code) => {
  stopped = true;
  process.exit(code ?? 0);
});

async function waitUntilReady() {
  while (!stopped) {
    try {
      await fetch(`${origin}/login`);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
}

await waitUntilReady();
// Compile chaque page à l'avance pour que la première visite soit rapide.
for (const page of pages) {
  try {
    await (await fetch(origin + page)).text();
  } catch {
    console.warn(`Préchargement impossible : ${page}`);
  }
}
console.log(`\nDémo prête : ${origin}/dashboard\n`);
