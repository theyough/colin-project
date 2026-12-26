import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

// Le fichier SQLite vit dans data/todo.db, comme un cahier posé sur le bureau.
const dataDir = path.join(process.cwd(), "data");
const dbPath = path.join(dataDir, "todo.db");

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export const db = new Database(dbPath);

// Active les liens entre tables (clés étrangères).
db.pragma("foreign_keys = ON");
