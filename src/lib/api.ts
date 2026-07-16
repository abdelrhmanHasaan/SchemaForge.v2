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

export async function deploySchema(config: any, sql: string) {
  const res = await fetch(`${API_BASE}/schema/deploy`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ config, sql }),
  });
  return res.json();
}

/**
 * Deploy SQL to the live database, then re-introspect to sync the ERD.
 * Returns { deployResult, introspectResult }.
 */
export async function deployAndSync(config: any, sql: string) {
  const deployResult = await deploySchema(config, sql);
  if (!deployResult.success) {
    return { deployResult, introspectResult: null };
  }
  const introspectResult = await introspectDbSchema(config);
  return { deployResult, introspectResult };
}
