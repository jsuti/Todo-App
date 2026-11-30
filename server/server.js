import express from "express";
import cors from "cors";
import { MongoClient } from "mongodb";

const url = process.env.MONGODB_URL || "mongodb://localhost:27017";
const client = new MongoClient(url);
const db = client.db("toDo-App");
const users = db.collection("users");
const todos = db.collection("todos");
const groups = db.collection("groups");

const app = express();

app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});

app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());

function publicUser(user) {
  const { password, ...safeUser } = user;
  return safeUser;
}

async function anmeldungPruefen(req, res, next) {
  const header = req.get("Authorization") || "";
  const match = header.match(/^Basic\s+(.+)$/i);

  if (!match) {
    return res.status(401).json({ error: "Anmeldung erforderlich" });
  }

  let email;
  let password;

  try {
    const decoded = Buffer.from(match[1], "base64").toString("utf8");
    const separator = decoded.indexOf(":");

    if (separator < 0) {
      return res.status(401).json({ error: "Anmeldung erforderlich" });
    }

    email = decoded.slice(0, separator).trim().toLowerCase();
    password = decoded.slice(separator + 1);
  } catch {
    return res.status(401).json({ error: "Anmeldung erforderlich" });
  }

  const user = await users.findOne({ emailNormalized: email });

  if (!user || user.password !== password) {
    return res.status(401).json({ error: "E-Mail oder Passwort ist falsch." });
  }

  req.user = user;
  next();
}

// Öffentliche Benutzerdaten für z.B. die Rangliste
app.get("/users", async (req, res) => {
  const allUsers = await users.find().toArray();
  res.json(allUsers.map(publicUser));
});

// Registrierung
app.post("/users", async (req, res) => {
  const { email, password } = req.body ?? {};

  if (typeof email !== "string" || !email.trim() ||
      typeof password !== "string" || !password) {
    return res.status(400).json({ error: "E-Mail und Passwort sind erforderlich." });
  }

  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await users.findOne({
    emailNormalized: normalizedEmail,
  });

  if (existingUser) {
    return res.status(400).json({ error: "Diese E-Mail-Adresse existiert bereits." });
  }

  const user = {
    id: crypto.randomUUID(),
    email: email.trim(),
    emailNormalized: normalizedEmail,
    password,
    name: email.trim(),
    points: 0,
    bestCategoryId: null,
  };

  const result = await users.insertOne(user);

  res.status(201).json(publicUser({
    ...user,
    _id: result.insertedId,
  }));
});

// Login
app.post("/login", anmeldungPruefen, (req, res) => {
  res.json(publicUser(req.user));
});

// Anzeigenamen ändern
app.patch("/users/:id", anmeldungPruefen, async (req, res) => {
  const { name } = req.body ?? {};

  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ error: "Name darf nicht leer sein" });
  }

  const result = await users.findOneAndUpdate(
    { id: req.params.id },
    { $set: { name: name.trim() } },
    { returnDocument: "after" }
  );

  if (!result) {
    return res.status(404).json({ error: "Benutzer nicht gefunden" });
  }

  res.json(publicUser(result));
});

// Alle ToDos eines Benutzers abrufen
app.get("/users/:userId/todos", anmeldungPruefen, async (req, res) => {
  const user = await users.findOne({ id: req.params.userId });

  if (!user) {
    return res.status(404).json({ error: "Benutzer nicht gefunden" });
  }

  const userTodos = await todos.find({ userId: user.id }).toArray();
  res.json(userTodos);
});

// ToDo für einen Benutzer anlegen
app.post("/users/:userId/todos", anmeldungPruefen, async (req, res) => {
  const user = await users.findOne({ id: req.params.userId });

  if (!user) {
    return res.status(404).json({ error: "Benutzer nicht gefunden" });
  }

  const { title, categoryId } = req.body ?? {};

  if (typeof title !== "string" || !title.trim()) {
    return res.status(400).json({ error: "title darf nicht leer sein" });
  }

  const todo = {
    id: crypto.randomUUID(),
    userId: user.id,
    title: title.trim(),
    categoryId: categoryId ?? null,
    completed: false,
  };

  await todos.insertOne(todo);
  res.status(201).json(todo);
});

// ToDo als erledigt markieren bzw. zurücksetzen
app.patch("/users/:userId/todos/:todoId", anmeldungPruefen, async (req, res) => {
  const todo = await todos.findOne({
    id: req.params.todoId,
    userId: req.params.userId,
  });

  if (!todo) {
    return res.status(404).json({ error: "ToDo nicht gefunden" });
  }

  const result = await todos.findOneAndUpdate(
    { id: req.params.todoId, userId: req.params.userId },
    { $set: { completed: !todo.completed } },
    { returnDocument: "after" }
  );

  res.json(result);
});

// ToDo bearbeiten
app.put("/users/:userId/todos/:todoId", anmeldungPruefen, async (req, res) => {
  const { title, categoryId, completed } = req.body ?? {};

  if (typeof title !== "string" || !title.trim()) {
    return res.status(400).json({ error: "title darf nicht leer sein" });
  }

  const updates = {
    title: title.trim(),
    categoryId: categoryId ?? null,
  };

  if (typeof completed === "boolean") {
    updates.completed = completed;
  }

  const result = await todos.findOneAndUpdate(
    { id: req.params.todoId, userId: req.params.userId },
    { $set: updates },
    { returnDocument: "after" }
  );

  if (!result) {
    return res.status(404).json({ error: "To-do nicht gefunden" });
  }

  res.json(result);
});

// ToDo löschen
app.delete("/users/:userId/todos/:todoId", anmeldungPruefen, async (req, res) => {
  const result = await todos.deleteOne({
    id: req.params.todoId,
    userId: req.params.userId,
  });

  if (result.deletedCount === 0) {
    return res.status(404).json({ error: "To-do nicht gefunden" });
  }

  res.status(204).send();
});

// Gruppendaten bekommen
app.get("/groups", async (req, res) => {
  const allGroups = await groups.find().toArray();
  res.json(allGroups);
});

// neue Gruppe erstellen
app.post("/groups", anmeldungPruefen, async (req, res) => {
  const { name, userId } = req.body ?? {};

  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ error: "Gruppenname darf nicht leer sein" });
  }

  const user = await users.findOne({ id: userId });

  if (!user) {
    return res.status(404).json({ error: "Benutzer nicht gefunden" });
  }

  const group = {
    id: crypto.randomUUID(),
    name: name.trim(),
    memberIds: [user.id],
  };

  await groups.insertOne(group);
  res.status(201).json(group);
});

// Gruppe beitreten
app.post("/groups/:groupId/members", anmeldungPruefen, async (req, res) => {
  const { userId } = req.body ?? {};

  const user = await users.findOne({ id: userId });

  if (!user) {
    return res.status(404).json({ error: "Benutzer nicht gefunden" });
  }

  const result = await groups.findOneAndUpdate(
    { id: req.params.groupId },
    { $addToSet: { memberIds: user.id } },
    { returnDocument: "after" }
  );

  if (!result) {
    return res.status(404).json({ error: "Gruppe nicht gefunden" });
  }

  res.json(result);
});

app.delete("/groups/:groupId/members/:userId", anmeldungPruefen, async (req, res) => {
  const user = await users.findOne({ id: req.params.userId });

  if (!user) {
    return res.status(404).json({ error: "Benutzer nicht gefunden" });
  }

  const result = await groups.updateOne(
    { id: req.params.groupId },
    { $pull: { memberIds: user.id } }
  );

  if (result.matchedCount === 0) {
    return res.status(404).json({ error: "Gruppe nicht gefunden" });
  }

  res.status(204).send();
});

async function startServer() {
  await client.connect();
  console.log("Mit MongoDB verbunden");

  app.listen(3001, () => {
    console.log("Server läuft unter http://localhost:3001");
  });
}

startServer().catch((error) => {
  console.error("Serverstart fehlgeschlagen:", error);
  process.exit(1);
});