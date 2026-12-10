  export async function apiRequest(url, options = {}, zugangOverride = zugang) {
    const headers = {
      ...options.headers,
      ...(zugangOverride ? { Authorization: zugangOverride } : {}),
    };

    let response;

    try {
      response = await fetch(url, { ...options, headers });
    } catch {
      throw new Error(
        "Der Server ist nicht erreichbar. Bitte versuche es später erneut."
      );
    }

    if (response.status === 204) return null;

    let data;

    try {
      data = await response.json();
    } catch {
      throw new Error("Der Server hat eine ungültige Antwort gesendet.");
    }

    if (!response.ok) {
      throw new Error(data.error || "Die Anfrage ist fehlgeschlagen.");
    }

    return data;
  }