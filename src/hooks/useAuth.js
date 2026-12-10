import { useEffect, useState } from "react";
import { apiRequest } from "../api/apiRequest";

export function useAuth() {
  const [users, setUsers] = useState([]);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [zugang, setZugang] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    fetch("http://localhost:3001/users")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Benutzer konnten nicht geladen werden");
        }
        return response.json();
      })
      .then(setUsers)
      .catch(console.error);
  }, []);

  const currentUser = users.find((user) => user.id === currentUserId);
  const displayName = currentUser?.name ?? "";

  async function handleLogin({ email, password }) {
    const neuerZugang = `Basic ${btoa(`${email}:${password}`)}`;

    let response;

    try {
      response = await fetch("http://localhost:3001/login", {
        method: "POST",
        headers: { Authorization: neuerZugang },
      });
    } catch {
      throw new Error(
        "Der Server ist nicht erreichbar. Bitte versuche es später erneut."
      );
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "E-Mail oder Passwort ist falsch.");
    }

    setZugang(neuerZugang);
    setUsers((currentUsers) => [
      ...currentUsers.filter((user) => user.id !== data.id),
      data,
    ]);
    setCurrentUserId(data.id);
    setIsLoggedIn(true);
  }

  async function handleRegister({ email, password }) {
    let response;

    try {
      response = await fetch("http://localhost:3001/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
    } catch {
      throw new Error(
        "Der Server ist nicht erreichbar. Bitte versuche es später erneut."
      );
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Registrierung fehlgeschlagen.");
    }
  }

  async function updateDisplayName(name) {
    const trimmedName = name.trim();

    if (!trimmedName) {
      throw new Error("Der Anzeigename darf nicht leer sein.");
    }

    const updatedUser = await apiRequest(
      `http://localhost:3001/users/${currentUserId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmedName }),
      },
      zugang
    );

    setUsers((currentUsers) =>
      currentUsers.map((user) =>
        user.id === updatedUser.id ? updatedUser : user
      )
    );
  }

  async function refreshUsers() {
    const updatedUsers = await apiRequest(
        "http://localhost:3001/users",
        {},
        zugang
    );

    setUsers(updatedUsers);
  }

  return {
    users,
    currentUserId,
    zugang,
    isLoggedIn,
    displayName,
    handleLogin,
    handleRegister,
    updateDisplayName,
    refreshUsers
  };
}