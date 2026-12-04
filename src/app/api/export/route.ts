import { connection } from "next/server";
import { exportAllData } from "@/services/storage/data-management";

export async function GET() {
  await connection();
  const body = JSON.stringify(exportAllData(), null, 2);
  const date = new Date().toISOString().slice(0, 10);
  return new Response(body, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="career-data-export-${date}.json"`,
      "cache-control": "no-store",
    },
  });
}
