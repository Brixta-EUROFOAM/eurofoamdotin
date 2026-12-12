import { defaultStoreData } from "@/lib/catalog";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { Client } from "pg";

type EdgeEnv = {
  GADDA_EDGE_RUNTIME?: string;
  HYPERDRIVE?: {
    connectionString: string;
  };
};

export async function readEdgeCatalogue(): Promise<unknown> {
  let env: EdgeEnv;

  try {
    env = getCloudflareContext().env as unknown as EdgeEnv;
  } catch {
    return undefined;
  }

  if (env.GADDA_EDGE_RUNTIME !== "true") {
    return undefined;
  }

  if (!env.HYPERDRIVE?.connectionString) {
    throw new Error("Missing Hyperdrive binding");
  }

  const client = new Client({
    connectionString: env.HYPERDRIVE.connectionString,
    connectionTimeoutMillis: 8000
  });

  const started = Date.now();

  try {
    await client.connect();

    const result = await client.query(
      "select data from gadda.store where id = 1"
    );

    if (!result.rows[0]) {
      console.info(
        "[EDGE HYPERDRIVE] SQL succeeded; using built-in catalogue"
      );
      return structuredClone(defaultStoreData);
    }

    console.info(
      "[EDGE HYPERDRIVE] Live catalogue loaded in",
      Date.now() - started,
      "ms"
    );

    return result.rows[0].data;
  } finally {
    await client.end();
  }
}
