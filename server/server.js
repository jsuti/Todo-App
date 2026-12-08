import express from "express";
import cors from "cors";
import { MongoClient } from "mongodb";

const port = process.env.PORT || 3001;
const url = process.env.MONGODB_URL || "mongodb://localhost:27017";
const origin = process.env.CORS_ORIGIN || "http://localhost:5173";
const client = new MongoClient(url);
const db = client.db("toDo-App");
const users = db.collection("users");
const todos = db.collection("todos");
const groups = db.collection("groups");
const settings = db.collection("settings");

const app = express();

app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});

app.use(cors({ origin }));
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
    categoryCounts: {},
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

// zehn Punkte pro abgeschlossenen ToDo
async function punkteBeiStatuswechselAnpassen(userId, vorherErledigt, nachherErledigt) {
  if (vorherErledigt === nachherErledigt) return;

  const punkteAenderung = nachherErledigt ? 10 : -10;

  await users.updateOne(
    { id: userId },
    { $inc: { points: punkteAenderung } }
  );
}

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

async function kategorieZaehlerAktualisieren(userId, categoryId, delta) {
  if (categoryId == null) return;

  const key = String(categoryId);

  const user = await users.findOne({ id: userId });
  const categoryCounts = { ...(user?.categoryCounts ?? {}) };

  categoryCounts[key] = Math.max(0, (categoryCounts[key] ?? 0) + delta);

  const topKategorie = Object.entries(categoryCounts)
    .filter(([, anzahl]) => anzahl > 0)
    .sort(
      ([idA, anzahlA], [idB, anzahlB]) =>
        anzahlB - anzahlA || Number(idA) - Number(idB)
    )[0];

  await users.updateOne(
    { id: userId },
    {
      $set: {
        categoryCounts,
        bestCategoryId: topKategorie ? Number(topKategorie[0]) : null,
      },
    }
  );
}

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

  await punkteBeiStatuswechselAnpassen(
    todo.userId,
    todo.completed,
    result.completed
  );

  const delta = result.completed ? 1 : -1;

  await kategorieZaehlerAktualisieren(
    todo.userId,
    todo.categoryId,
    delta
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

function heutigesDatum() {
  const teile = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const datum = Object.fromEntries(
    teile.map(({ type, value }) => [type, value])
  );

  return `${datum.year}-${datum.month}-${datum.day}`;
}

let resetLaeuft = false;

async function taeglichenTodoResetNachholen() {
  if (resetLaeuft) return;

  resetLaeuft = true;

  try {
    const heute = heutigesDatum();
    const status = await settings.findOne({ _id: "dailyTodoReset" });

    if (status?.lastResetDate === heute) {
      return;
    }

    const ergebnis = await todos.updateMany(
      { completed: true },
      { $set: { completed: false } }
    );

    await settings.updateOne(
      { _id: "dailyTodoReset" },
      { $set: { lastResetDate: heute } },
      { upsert: true }
    );

    console.log(
      `Todo-Reset für ${heute}: ${ergebnis.modifiedCount} Todos zurückgesetzt`
    );
  } finally {
    resetLaeuft = false;
  }
}

async function startServer() {
  await client.connect();
  console.log("Mit MongoDB verbunden");

  const resetPruefen = () => {
    taeglichenTodoResetNachholen().catch((error) => {
      console.error("Todo-Reset fehlgeschlagen:", error);
    });
  };

  resetPruefen();
  setInterval(resetPruefen, 60_000);

  app.listen(port, () => {
    console.log('Server läuft auf ${port}');
  });
}

startServer().catch((error) => {
  console.error("Serverstart fehlgeschlagen:", error);
  process.exit(1);
});