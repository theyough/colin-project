import type { Response } from "express";
import { db } from "./db.js";
import type { AuthedRequest } from "./auth.js";

type TodoRow = {
  id: number;
  user_id: number;
  category_id: number | null;
  category_name: string | null;
  title: string;
  description: string;
  created_at: string;
  due_at: string | null;
  completed: number;
};

type TagRow = { id: number; name: string };

function parseTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const unique = new Set<string>();
  for (const item of raw) {
    const name = String(item).trim().toLowerCase();
    if (name) {
      unique.add(name);
    }
  }
  return [...unique];
}

function getOrCreateCategory(
  userId: number,
  categoryName: string | null,
): number | null {
  if (!categoryName) {
    return null;
  }

  const existing = db
    .prepare("SELECT id FROM categories WHERE user_id = ? AND name = ?")
    .get(userId, categoryName) as { id: number } | undefined;

  if (existing) {
    return existing.id;
  }

  const result = db
    .prepare("INSERT INTO categories (user_id, name) VALUES (?, ?)")
    .run(userId, categoryName);
  return Number(result.lastInsertRowid);
}

function getOrCreateTag(userId: number, name: string): number {
  const existing = db
    .prepare("SELECT id FROM tags WHERE user_id = ? AND name = ?")
    .get(userId, name) as { id: number } | undefined;

  if (existing) {
    return existing.id;
  }

  const result = db
    .prepare("INSERT INTO tags (user_id, name) VALUES (?, ?)")
    .run(userId, name);
  return Number(result.lastInsertRowid);
}

function replaceTodoTags(todoId: number, userId: number, tagNames: string[]): void {
  db.prepare("DELETE FROM todo_tags WHERE todo_id = ?").run(todoId);

  const insert = db.prepare(
    "INSERT INTO todo_tags (todo_id, tag_id) VALUES (?, ?)",
  );

  for (const name of tagNames) {
    const tagId = getOrCreateTag(userId, name);
    insert.run(todoId, tagId);
  }
}

function tagsForTodo(todoId: number): TagRow[] {
  return db
    .prepare(
      `SELECT tags.id, tags.name
       FROM tags
       JOIN todo_tags ON todo_tags.tag_id = tags.id
       WHERE todo_tags.todo_id = ?
       ORDER BY tags.name`,
    )
    .all(todoId) as TagRow[];
}

function serializeTodo(row: TodoRow) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    createdAt: row.created_at,
    dueAt: row.due_at,
    completed: row.completed === 1,
    category: row.category_id
      ? { id: row.category_id, name: row.category_name }
      : null,
    tags: tagsForTodo(row.id),
  };
}

function readTodoForUser(todoId: number, userId: number): TodoRow | undefined {
  return db
    .prepare(
      `SELECT todos.*, categories.name AS category_name
       FROM todos
       LEFT JOIN categories ON categories.id = todos.category_id
       WHERE todos.id = ? AND todos.user_id = ?`,
    )
    .get(todoId, userId) as TodoRow | undefined;
}

export function listCategories(req: AuthedRequest, res: Response): void {
  const categories = db
    .prepare(
      "SELECT id, name FROM categories WHERE user_id = ? ORDER BY name",
    )
    .all(req.userId);
  res.json(categories);
}

export function createCategory(req: AuthedRequest, res: Response): void {
  const name = String(req.body?.name ?? "").trim();
  if (!name) {
    res.status(400).json({ error: "Le nom de la catégorie est obligatoire." });
    return;
  }

  const id = getOrCreateCategory(req.userId, name);
  res.status(201).json({ id, name });
}

export function listTags(req: AuthedRequest, res: Response): void {
  const tags = db
    .prepare("SELECT id, name FROM tags WHERE user_id = ? ORDER BY name")
    .all(req.userId);
  res.json(tags);
}

export function listTodos(req: AuthedRequest, res: Response): void {
  const search = String(req.query.q ?? "").trim();
  const tag = String(req.query.tag ?? "").trim().toLowerCase();
  const category = String(req.query.category ?? "").trim();

  // On construit la requête petit à petit, selon les filtres demandés.
  const where: string[] = ["todos.user_id = ?"];
  const params: unknown[] = [req.userId];

  if (search) {
    where.push(`(
      todos.title LIKE ? OR
      todos.description LIKE ? OR
      IFNULL(categories.name, '') LIKE ? OR
      EXISTS (
        SELECT 1 FROM todo_tags
        JOIN tags ON tags.id = todo_tags.tag_id
        WHERE todo_tags.todo_id = todos.id AND tags.name LIKE ?
      )
    )`);
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  if (tag) {
    where.push(`EXISTS (
      SELECT 1 FROM todo_tags
      JOIN tags ON tags.id = todo_tags.tag_id
      WHERE todo_tags.todo_id = todos.id AND tags.name = ?
    )`);
    params.push(tag);
  }

  if (category === "none") {
    where.push("todos.category_id IS NULL");
  } else if (category) {
    where.push("categories.name = ?");
    params.push(category);
  }

  const rows = db
    .prepare(
      `SELECT todos.*, categories.name AS category_name
       FROM todos
       LEFT JOIN categories ON categories.id = todos.category_id
       WHERE ${where.join(" AND ")}
       ORDER BY
         CASE WHEN todos.due_at IS NULL THEN 1 ELSE 0 END,
         todos.due_at ASC,
         todos.created_at ASC`,
    )
    .all(...params) as TodoRow[];

  res.json(rows.map(serializeTodo));
}

export function createTodo(req: AuthedRequest, res: Response): void {
  const title = String(req.body?.title ?? "").trim();
  const description = String(req.body?.description ?? "").trim();
  const dueAt = req.body?.dueAt ? String(req.body.dueAt) : null;
  const categoryName = req.body?.category
    ? String(req.body.category).trim()
    : null;
  const tagNames = parseTags(req.body?.tags);

  if (!title) {
    res.status(400).json({ error: "Le titre est obligatoire." });
    return;
  }

  const create = db.transaction(() => {
    const categoryId = getOrCreateCategory(req.userId, categoryName);
    const createdAt = new Date().toISOString();

    const result = db
      .prepare(
        `INSERT INTO todos
          (user_id, category_id, title, description, created_at, due_at, completed)
         VALUES (?, ?, ?, ?, ?, ?, 0)`,
      )
      .run(
        req.userId,
        categoryId,
        title,
        description,
        createdAt,
        dueAt,
      );

    const todoId = Number(result.lastInsertRowid);
    replaceTodoTags(todoId, req.userId, tagNames);
    return todoId;
  });

  const todoId = create();
  const row = readTodoForUser(todoId, req.userId);
  res.status(201).json(serializeTodo(row!));
}

export function updateTodo(req: AuthedRequest, res: Response): void {
  const todoId = Number(req.params.id);
  const existing = readTodoForUser(todoId, req.userId);

  if (!existing) {
    res.status(404).json({ error: "Tâche introuvable." });
    return;
  }

  const title = String(req.body?.title ?? "").trim();
  const description = String(req.body?.description ?? "").trim();
  const dueAt = req.body?.dueAt ? String(req.body.dueAt) : null;
  const categoryName = req.body?.category
    ? String(req.body.category).trim()
    : null;
  const tagNames = parseTags(req.body?.tags);
  const completed =
    typeof req.body?.completed === "boolean"
      ? req.body.completed
      : existing.completed === 1;

  if (!title) {
    res.status(400).json({ error: "Le titre est obligatoire." });
    return;
  }

  const update = db.transaction(() => {
    const categoryId = getOrCreateCategory(req.userId, categoryName);

    // created_at ne bouge pas : c'est la date de naissance de la tâche.
    db.prepare(
      `UPDATE todos
       SET title = ?, description = ?, due_at = ?, category_id = ?, completed = ?
       WHERE id = ? AND user_id = ?`,
    ).run(
      title,
      description,
      dueAt,
      categoryId,
      completed ? 1 : 0,
      todoId,
      req.userId,
    );

    replaceTodoTags(todoId, req.userId, tagNames);
  });

  update();
  const row = readTodoForUser(todoId, req.userId);
  res.json(serializeTodo(row!));
}

export function deleteTodo(req: AuthedRequest, res: Response): void {
  const todoId = Number(req.params.id);
  const existing = readTodoForUser(todoId, req.userId);

  if (!existing) {
    res.status(404).json({ error: "Tâche introuvable." });
    return;
  }

  db.prepare("DELETE FROM todo_tags WHERE todo_id = ?").run(todoId);
  db.prepare("DELETE FROM todos WHERE id = ? AND user_id = ?").run(
    todoId,
    req.userId,
  );

  res.json({ ok: true });
}
