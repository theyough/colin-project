import express from "express";
import { runMigrations } from "./migrate.js";
import {
  login,
  logout,
  me,
  register,
  requireAuth,
  type AuthedRequest,
} from "./auth.js";
import {
  createCategory,
  createTodo,
  deleteTodo,
  listCategories,
  listTags,
  listTodos,
  updateTodo,
} from "./todos.js";

// 1. On met le cahier SQLite à jour (migrations).
runMigrations();

const app = express();
app.use(express.json());

// 2. Routes d'authentification (pas besoin d'être déjà connecté).
app.post("/api/auth/register", register);
app.post("/api/auth/login", login);
app.post("/api/auth/logout", logout);
app.get("/api/auth/me", me);

// 3. Routes protégées : il faut une session valide.
app.get("/api/categories", requireAuth, (req, res) =>
  listCategories(req as AuthedRequest, res),
);
app.post("/api/categories", requireAuth, (req, res) =>
  createCategory(req as AuthedRequest, res),
);
app.get("/api/tags", requireAuth, (req, res) =>
  listTags(req as AuthedRequest, res),
);
app.get("/api/todos", requireAuth, (req, res) =>
  listTodos(req as AuthedRequest, res),
);
app.post("/api/todos", requireAuth, (req, res) =>
  createTodo(req as AuthedRequest, res),
);
app.put("/api/todos/:id", requireAuth, (req, res) =>
  updateTodo(req as AuthedRequest, res),
);
app.delete("/api/todos/:id", requireAuth, (req, res) =>
  deleteTodo(req as AuthedRequest, res),
);

const port = 3000;
app.listen(port, () => {
  console.log(`Serveur prêt : http://localhost:${port}`);
});
