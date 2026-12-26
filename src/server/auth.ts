import { randomBytes } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import bcrypt from "bcrypt";
import { db } from "./db.js";

const COOKIE_NAME = "session_id";

// Sessions en mémoire : simple à comprendre.
// Si on redémarre le serveur, il faudra se reconnecter.
const sessions = new Map<string, number>();

export type AuthedRequest = Request & { userId: number };

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) {
    return undefined;
  }

  const parts = header.split(";").map((part) => part.trim());
  for (const part of parts) {
    const [key, ...rest] = part.split("=");
    if (key === name) {
      return decodeURIComponent(rest.join("="));
    }
  }

  return undefined;
}

function setSessionCookie(res: Response, sessionId: string): void {
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${encodeURIComponent(sessionId)}; HttpOnly; Path=/; SameSite=Lax`,
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`,
  );
}

function createSession(userId: number): string {
  const sessionId = randomBytes(24).toString("hex");
  sessions.set(sessionId, userId);
  return sessionId;
}

export function getUserIdFromRequest(req: Request): number | null {
  const sessionId = readCookie(req, COOKIE_NAME);
  if (!sessionId) {
    return null;
  }
  return sessions.get(sessionId) ?? null;
}

// Middleware : bloque l'accès si personne n'est connecté.
export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const userId = getUserIdFromRequest(req);
  if (!userId) {
    res.status(401).json({ error: "Tu dois être connecté." });
    return;
  }

  (req as AuthedRequest).userId = userId;
  next();
}

export function register(req: Request, res: Response): void {
  const email = String(req.body?.email ?? "")
    .trim()
    .toLowerCase();
  const password = String(req.body?.password ?? "");

  if (!email || !password) {
    res.status(400).json({ error: "Email et mot de passe sont obligatoires." });
    return;
  }

  if (password.length < 6) {
    res
      .status(400)
      .json({ error: "Le mot de passe doit contenir au moins 6 caractères." });
    return;
  }

  const existing = db
    .prepare("SELECT id FROM users WHERE email = ?")
    .get(email) as { id: number } | undefined;

  if (existing) {
    res.status(409).json({ error: "Cet email est déjà utilisé." });
    return;
  }

  // On ne stocke jamais le mot de passe en clair, seulement son hash.
  const passwordHash = bcrypt.hashSync(password, 10);
  const createdAt = new Date().toISOString();

  const result = db
    .prepare(
      "INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)",
    )
    .run(email, passwordHash, createdAt);

  const userId = Number(result.lastInsertRowid);
  const sessionId = createSession(userId);
  setSessionCookie(res, sessionId);

  res.status(201).json({ id: userId, email });
}

export function login(req: Request, res: Response): void {
  const email = String(req.body?.email ?? "")
    .trim()
    .toLowerCase();
  const password = String(req.body?.password ?? "");

  const user = db
    .prepare("SELECT id, email, password_hash FROM users WHERE email = ?")
    .get(email) as
    | { id: number; email: string; password_hash: string }
    | undefined;

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ error: "Email ou mot de passe incorrect." });
    return;
  }

  const sessionId = createSession(user.id);
  setSessionCookie(res, sessionId);
  res.json({ id: user.id, email: user.email });
}

export function logout(req: Request, res: Response): void {
  const sessionId = readCookie(req, COOKIE_NAME);
  if (sessionId) {
    sessions.delete(sessionId);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
}

export function me(req: Request, res: Response): void {
  const userId = getUserIdFromRequest(req);
  if (!userId) {
    res.status(401).json({ error: "Tu dois être connecté." });
    return;
  }

  const user = db
    .prepare("SELECT id, email FROM users WHERE id = ?")
    .get(userId) as { id: number; email: string } | undefined;

  if (!user) {
    res.status(401).json({ error: "Tu dois être connecté." });
    return;
  }

  res.json(user);
}
