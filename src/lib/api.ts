const API_BASE = "/api";

export async function testDbConnection(config: any) {
  const res = await fetch(`${API_BASE}/connections/test`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(config),
  });
  return res.json();
}

export async function introspectDbSchema(config: any) {
  const res = await fetch(`${API_BASE}/schema/introspect`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(config),
  });
  return res.json();
}
