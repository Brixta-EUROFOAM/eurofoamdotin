import { NextResponse } from "next/server";
import { getStoreData } from "@/lib/store";
import { hasDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (process.env.GADDA_CATALOG_ORIGIN ||
      process.env.GADDA_EDGE_LOCAL_TEST === "true" ||
      !hasDb()) {
    return NextResponse.json(
      { error: "Catalogue origin unavailable" },
      { status: 503 }
    );
  }

  const data = await getStoreData();

  return NextResponse.json({
    site: data.site,
    products: data.products,
    reviews: data.reviews,
  }, {
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
