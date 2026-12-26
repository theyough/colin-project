import fs from "node:fs";
import path from "node:path";
import { db } from "./db.js";

// Les migrations sont des fichiers SQL numérotés : 001_..., 002_..., etc.
// Au démarrage, on joue seulement celles qui n'ont pas encore été notées.
export function runMigrations(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL
    )
  `);

  const migrationsDir = path.join(process.cwd(), "migrations");
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  const alreadyApplied = db
    .prepare("SELECT name FROM schema_migrations")
    .all() as { name: string }[];
  const appliedNames = new Set(alreadyApplied.map((row) => row.name));

  const insertMigration = db.prepare(
    "INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)",
  );

  for (const file of files) {
    if (appliedNames.has(file)) {
      continue;
    }

    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");

    // Une transaction : soit tout le fichier passe, soit rien n'est écrit.
    const apply = db.transaction(() => {
      db.exec(sql);
      insertMigration.run(file, new Date().toISOString());
    });

    apply();
    console.log(`Migration appliquée : ${file}`);
  }
}
