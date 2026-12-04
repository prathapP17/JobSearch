import { connection } from "next/server";
import { listJobs } from "@/modules/job-discovery/jobs-query";

const csv = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function GET() {
  await connection();
  const { items } = listJobs({ status: "all", pageSize: 100_000, page: 1, sort: "match" });
  const header = ["Title", "Employer", "Location", "Country", "Match score", "Match class", "Data confidence", "Eligibility", "Sponsorship", "Verification", "Salary (as disclosed)", "Posted", "Discovered", "Sources", "Application link"];
  const lines = items.map((j) => [j.title, j.companyName, j.location, j.country, j.matchScore, j.matchClass, j.dataConfidence, j.eligibilityStatus, j.sponsorshipStatus, j.verificationStatus,
    j.salaryText ?? (j.salaryMin || j.salaryMax ? `${j.salaryCurrency ?? ""} ${j.salaryMin ?? ""}-${j.salaryMax ?? ""} ${j.salaryPeriod ?? ""}`.trim() : "Not disclosed"),
    j.postedAt?.slice(0, 10), j.discoveredAt.slice(0, 10), j.sources, j.applicationUrl].map(csv).join(","));
  return new Response("﻿" + [header.join(","), ...lines].join("\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="jobs-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" },
  });
}
