import { connection } from "next/server";
import { applicationsCsv } from "@/modules/applications/service";

export async function GET() {
  await connection();
  return new Response("﻿" + applicationsCsv(), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="applications-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
