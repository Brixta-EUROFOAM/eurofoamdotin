import { defaultStoreData } from "@/lib/catalog";
import {
  db,
  edgePool,
  edgeDatabaseEnv,
  isEdgeRuntime
} from "@/lib/db";

async function readCatalogue(
  backup: boolean = false,
  authoritative = false
): Promise<unknown> {
  const pool = backup
    ? edgePool("HYPERDRIVE_BACKUP")
    : await db();

  try {
    const result = await pool.query(
      "SELECT data FROM gadda.store WHERE id = 1"
    );

    if (!result.rows.length) {
      if (authoritative) throw new Error("No authoritative database catalogue");
      console.info(
        "[EDGE DB] Database query succeeded; catalogue empty:",
        backup ? "BACKUP" : "PRIMARY"
      );
      return structuredClone(defaultStoreData);
    }

    const data = result.rows[0].data;

    if (
      !data?.site ||
      !Array.isArray(data.products) ||
      !Array.isArray(data.reviews)
    ) {
      throw new Error("Invalid database catalogue");
    }

    console.info(
      "[EDGE DB] Catalogue loaded:",
      backup ? "BACKUP" : "PRIMARY"
    );

    return data;

  } finally {
    await pool.end().catch(() => {});
  }
}

export async function readEdgeCatalogue(
  authoritative = false
): Promise<unknown> {

  if (!isEdgeRuntime()) return undefined;

  const env = edgeDatabaseEnv();

  // Financial operations require the primary database.
  // Never silently substitute fallback prices for an order.
  if (authoritative) {
    return readCatalogue(false, true);
  }

  if (env?.GADDA_EDGE_FORCE_OFFLINE === "true") {
    return structuredClone(defaultStoreData);
  }

  if (env?.GADDA_EDGE_SKIP_PRIMARY !== "true") {
    try {
      return await readCatalogue(false);
    } catch {
      console.warn("[EDGE DB] Primary unavailable");
    }
  }

  if (env?.HYPERDRIVE_BACKUP) {
    try {
      return await readCatalogue(true);
    } catch {
      console.warn("[EDGE DB] Backup unavailable");
    }
  }

  console.warn("[EDGE DB] Using bundled catalogue");
  return structuredClone(defaultStoreData);
}
