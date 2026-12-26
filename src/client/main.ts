// Cette page parle au serveur avec fetch().
// Le cookie de session part tout seul grâce à credentials: "include".

type User = { id: number; email: string };
type Category = { id: number; name: string };
type Tag = { id: number; name: string };
type Todo = {
  id: number;
  title: string;
  description: string;
  createdAt: string;
  dueAt: string | null;
  completed: boolean;
  category: Category | null;
  tags: Tag[];
};

const authPanel = document.querySelector("#auth-panel") as HTMLElement;
const appPanel = document.querySelector("#app-panel") as HTMLElement;
const authForm = document.querySelector("#auth-form") as HTMLFormElement;
const authTitle = document.querySelector("#auth-title") as HTMLElement;
const authSubmit = document.querySelector("#auth-submit") as HTMLButtonElement;
const authToggle = document.querySelector("#auth-toggle") as HTMLButtonElement;
const authEmail = document.querySelector("#auth-email") as HTMLInputElement;
const authPassword = document.querySelector("#auth-password") as HTMLInputElement;
const authError = document.querySelector("#auth-error") as HTMLElement;
const userEmail = document.querySelector("#user-email") as HTMLElement;
const logoutButton = document.querySelector("#logout-button") as HTMLButtonElement;

const todoForm = document.querySelector("#todo-form") as HTMLFormElement;
const formTitle = document.querySelector("#form-title") as HTMLElement;
const todoIdInput = document.querySelector("#todo-id") as HTMLInputElement;
const todoTitle = document.querySelector("#todo-title") as HTMLInputElement;
const todoDescription = document.querySelector("#todo-description") as HTMLTextAreaElement;
const todoDue = document.querySelector("#todo-due") as HTMLInputElement;
const todoCategory = document.querySelector("#todo-category") as HTMLSelectElement;
const todoNewCategory = document.querySelector("#todo-new-category") as HTMLInputElement;
const todoTags = document.querySelector("#todo-tags") as HTMLInputElement;
const todoSubmit = document.querySelector("#todo-submit") as HTMLButtonElement;
const todoCancel = document.querySelector("#todo-cancel") as HTMLButtonElement;
const todoError = document.querySelector("#todo-error") as HTMLElement;

const searchInput = document.querySelector("#search-input") as HTMLInputElement;
const filterTag = document.querySelector("#filter-tag") as HTMLSelectElement;
const filterCategory = document.querySelector("#filter-category") as HTMLSelectElement;
const todoGroups = document.querySelector("#todo-groups") as HTMLElement;
const remindersBox = document.querySelector("#reminders") as HTMLElement;
const notifyButton = document.querySelector("#notify-button") as HTMLButtonElement;

let isRegisterMode = false;
let currentTodos: Todo[] = [];
const notifiedTodoIds = new Set<number>();

async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
    ...options,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error ?? "Une erreur est arrivée.");
  }
  return data as T;
}

function showError(element: HTMLElement, message: string | null): void {
  if (!message) {
    element.hidden = true;
    element.textContent = "";
    return;
  }
  element.hidden = false;
  element.textContent = message;
}

function toDatetimeLocal(iso: string | null): string {
  if (!iso) {
    return "";
  }
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDate(iso: string | null): string {
  if (!iso) {
    return "Pas d'échéance";
  }
  return new Date(iso).toLocaleString("fr-FR");
}

function parseTagInput(value: string): string[] {
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function reminderState(todo: Todo): "late" | "soon" | null {
  if (!todo.dueAt || todo.completed) {
    return null;
  }
  const due = new Date(todo.dueAt).getTime();
  const now = Date.now();
  if (due < now) {
    return "late";
  }
  if (due - now <= 24 * 60 * 60 * 1000) {
    return "soon";
  }
  return null;
}

function fillSelect(
  select: HTMLSelectElement,
  items: { value: string; label: string }[],
  keepFirst: number,
): void {
  const current = select.value;
  while (select.options.length > keepFirst) {
    select.remove(keepFirst);
  }
  for (const item of items) {
    const option = document.createElement("option");
    option.value = item.value;
    option.textContent = item.label;
    select.append(option);
  }
  select.value = current;
}

function resetTodoForm(): void {
  todoForm.reset();
  todoIdInput.value = "";
  formTitle.textContent = "Nouvelle tâche";
  todoSubmit.textContent = "Ajouter";
  todoCancel.hidden = true;
  showError(todoError, null);
}

function startEdit(todo: Todo): void {
  todoIdInput.value = String(todo.id);
  todoTitle.value = todo.title;
  todoDescription.value = todo.description;
  todoDue.value = toDatetimeLocal(todo.dueAt);
  todoCategory.value = todo.category?.name ?? "";
  todoNewCategory.value = "";
  todoTags.value = todo.tags.map((tag) => tag.name).join(", ");
  formTitle.textContent = "Modifier la tâche";
  todoSubmit.textContent = "Enregistrer";
  todoCancel.hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function groupTodos(todos: Todo[]): Map<string, Todo[]> {
  const groups = new Map<string, Todo[]>();

  for (const todo of todos) {
    const key = todo.category?.name ?? "Sans catégorie";
    const list = groups.get(key) ?? [];
    list.push(todo);
    groups.set(key, list);
  }

  // "Sans catégorie" reste en bas, les autres tiroirs sont alphabétiques.
  return new Map(
    [...groups.entries()].sort(([a], [b]) => {
      if (a === "Sans catégorie") return 1;
      if (b === "Sans catégorie") return -1;
      return a.localeCompare(b, "fr");
    }),
  );
}

function renderReminders(todos: Todo[]): void {
  const items = todos
    .map((todo) => ({ todo, state: reminderState(todo) }))
    .filter((item) => item.state);

  if (items.length === 0) {
    remindersBox.innerHTML = `<p class="hint">Aucun rappel pour le moment.</p>`;
    return;
  }

  remindersBox.innerHTML = items
    .map(({ todo, state }) => {
      const label = state === "late" ? "En retard" : "Bientôt";
      return `<div class="reminder-item">
        <span class="badge ${state}">${label}</span>
        <strong>${escapeHtml(todo.title)}</strong>
        <span class="meta"> — ${formatDate(todo.dueAt)}</span>
      </div>`;
    })
    .join("");
}

function maybeNotify(todos: Todo[]): void {
  if (!("Notification" in window) || Notification.permission !== "granted") {
    return;
  }

  for (const todo of todos) {
    const state = reminderState(todo);
    if (!state || notifiedTodoIds.has(todo.id)) {
      continue;
    }

    const title = state === "late" ? "Tâche en retard" : "Échéance bientôt";
    new Notification(title, { body: todo.title });
    notifiedTodoIds.add(todo.id);
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderTodos(todos: Todo[]): void {
  const groups = groupTodos(todos);

  if (todos.length === 0) {
    todoGroups.innerHTML = `<section class="card"><p class="hint">Aucune tâche pour ces filtres.</p></section>`;
    return;
  }

  todoGroups.innerHTML = [...groups.entries()]
    .map(([categoryName, items]) => {
      const cards = items
        .map((todo) => {
          const state = reminderState(todo);
          const badge = state
            ? `<span class="badge ${state}">${state === "late" ? "En retard" : "Bientôt"}</span>`
            : "";
          const tags = todo.tags
            .map((tag) => `<span class="tag">${escapeHtml(tag.name)}</span>`)
            .join("");

          return `<article class="todo ${todo.completed ? "completed" : ""}" data-id="${todo.id}">
            <input type="checkbox" class="toggle" ${todo.completed ? "checked" : ""} />
            <div>
              <h3>${escapeHtml(todo.title)} ${badge}</h3>
              <p>${escapeHtml(todo.description) || "<span class='meta'>Pas de description</span>"}</p>
              <p class="meta">Créée le ${formatDate(todo.createdAt)}</p>
              <p class="meta">Échéance : ${formatDate(todo.dueAt)}</p>
              <div class="tags">${tags}</div>
              <div class="todo-actions">
                <button type="button" class="edit">Modifier</button>
                <button type="button" class="danger delete">Supprimer</button>
              </div>
            </div>
          </article>`;
        })
        .join("");

      return `<section class="card">
        <h2 class="group-title">${escapeHtml(categoryName)}</h2>
        ${cards}
      </section>`;
    })
    .join("");
}

async function refreshLists(): Promise<void> {
  const params = new URLSearchParams();
  if (searchInput.value.trim()) params.set("q", searchInput.value.trim());
  if (filterTag.value) params.set("tag", filterTag.value);
  if (filterCategory.value) params.set("category", filterCategory.value);

  const [todos, categories, tags] = await Promise.all([
    api<Todo[]>(`/api/todos?${params.toString()}`),
    api<Category[]>("/api/categories"),
    api<Tag[]>("/api/tags"),
  ]);

  currentTodos = todos;

  fillSelect(
    todoCategory,
    categories.map((category) => ({ value: category.name, label: category.name })),
    1,
  );
  fillSelect(
    filterCategory,
    categories.map((category) => ({ value: category.name, label: category.name })),
    2,
  );
  fillSelect(
    filterTag,
    tags.map((tag) => ({ value: tag.name, label: tag.name })),
    1,
  );

  renderTodos(todos);
  renderReminders(todos);
  maybeNotify(todos);
}

async function showApp(user: User): Promise<void> {
  authPanel.hidden = true;
  appPanel.hidden = false;
  userEmail.textContent = user.email;
  await refreshLists();
}

function showAuth(): void {
  appPanel.hidden = true;
  authPanel.hidden = false;
}

authToggle.addEventListener("click", () => {
  isRegisterMode = !isRegisterMode;
  authTitle.textContent = isRegisterMode ? "Inscription" : "Connexion";
  authSubmit.textContent = isRegisterMode ? "Créer mon compte" : "Se connecter";
  authToggle.textContent = isRegisterMode ? "J'ai déjà un compte" : "Créer un compte";
  showError(authError, null);
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showError(authError, null);

  try {
    const path = isRegisterMode ? "/api/auth/register" : "/api/auth/login";
    const user = await api<User>(path, {
      method: "POST",
      body: JSON.stringify({
        email: authEmail.value,
        password: authPassword.value,
      }),
    });
    await showApp(user);
  } catch (error) {
    showError(authError, error instanceof Error ? error.message : "Erreur");
  }
});

logoutButton.addEventListener("click", async () => {
  await api("/api/auth/logout", { method: "POST" });
  showAuth();
});

todoForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showError(todoError, null);

  const category = todoNewCategory.value.trim() || todoCategory.value;
  const payload = {
    title: todoTitle.value,
    description: todoDescription.value,
    dueAt: todoDue.value ? new Date(todoDue.value).toISOString() : null,
    category: category || null,
    tags: parseTagInput(todoTags.value),
  };

  try {
    if (todoIdInput.value) {
      const existing = currentTodos.find((todo) => todo.id === Number(todoIdInput.value));
      await api(`/api/todos/${todoIdInput.value}`, {
        method: "PUT",
        body: JSON.stringify({
          ...payload,
          completed: existing?.completed ?? false,
        }),
      });
    } else {
      await api("/api/todos", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    }

    resetTodoForm();
    await refreshLists();
  } catch (error) {
    showError(todoError, error instanceof Error ? error.message : "Erreur");
  }
});

todoCancel.addEventListener("click", () => {
  resetTodoForm();
});

todoGroups.addEventListener("click", async (event) => {
  const target = event.target as HTMLElement;
  const article = target.closest(".todo") as HTMLElement | null;
  if (!article) {
    return;
  }

  const todo = currentTodos.find((item) => item.id === Number(article.dataset.id));
  if (!todo) {
    return;
  }

  if (target.classList.contains("edit")) {
    startEdit(todo);
  }

  if (target.classList.contains("delete")) {
    const confirmed = window.confirm("Supprimer cette tâche ?");
    if (!confirmed) {
      return;
    }
    await api(`/api/todos/${todo.id}`, { method: "DELETE" });
    await refreshLists();
  }
});

todoGroups.addEventListener("change", async (event) => {
  const target = event.target as HTMLInputElement;
  if (!target.classList.contains("toggle")) {
    return;
  }

  const article = target.closest(".todo") as HTMLElement | null;
  const todo = currentTodos.find((item) => item.id === Number(article?.dataset.id));
  if (!todo) {
    return;
  }

  await api(`/api/todos/${todo.id}`, {
    method: "PUT",
    body: JSON.stringify({
      title: todo.title,
      description: todo.description,
      dueAt: todo.dueAt,
      category: todo.category?.name ?? null,
      tags: todo.tags.map((tag) => tag.name),
      completed: target.checked,
    }),
  });
  await refreshLists();
});

searchInput.addEventListener("input", () => {
  void refreshLists();
});
filterTag.addEventListener("change", () => {
  void refreshLists();
});
filterCategory.addEventListener("change", () => {
  void refreshLists();
});

notifyButton.addEventListener("click", async () => {
  if (!("Notification" in window)) {
    notifyButton.textContent = "Notifications non supportées";
    return;
  }
  await Notification.requestPermission();
  maybeNotify(currentTodos);
});

// Toutes les minutes, on revérifie les échéances tant que la page est ouverte.
setInterval(() => {
  if (!appPanel.hidden) {
    renderReminders(currentTodos);
    maybeNotify(currentTodos);
  }
}, 60_000);

async function boot(): Promise<void> {
  try {
    const user = await api<User>("/api/auth/me");
    await showApp(user);
  } catch {
    showAuth();
  }
}

void boot();
