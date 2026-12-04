import type { SearchCriteria } from "@/types/domain";

/** A job as returned by a connector, before storage. Unknown values are null — never guessed. */
export interface NormalizedJob {
  externalId: string;
  sourceUrl: string; // page on the source where the job can be seen
  applicationUrl: string | null;
  title: string;
  companyName: string;
  companyWebsite?: string | null;
  description: string | null; // plain text
  location: string | null;
  country: string | null; // ISO alpha-2
  city: string | null;
  isRemote: boolean;
  /** For remote roles: countries/regions applicants must be in, as stated by the source. */
  remoteRestrictions: string[] | null;
  workArrangement: string | null;
  employmentType: string | null;
  seniority: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
  salaryText: string | null;
  /** Publication date from the source, or null. Never an indexing/updated date. */
  postedAt: string | null;
  /** Which source field the posted date came from, for transparency. */
  postedAtField: string | null;
  deadline: string | null;
  department: string | null;
  /** true when the source is the employer's own system (ATS) — supports "verified" status. */
  fromEmployerSystem: boolean;
  raw?: unknown;
}

export interface ConnectorContext {
  criteria: SearchCriteria;
  signal: AbortSignal;
  /** Search phrases derived from criteria (titles + keywords), for sources with server-side search. */
  queries: string[];
  log: (msg: string) => void;
  /** Reports progress within a source (e.g. boards done / total). */
  progress: (done: number, total: number) => void;
}

export interface ConnectorUnitResult {
  /** Board/feed identifier, e.g. "greenhouse:capco". Used to detect removed postings. */
  unitKey: string;
  label: string;
  jobs: NormalizedJob[];
  /** true when this unit returned its complete listing (so absent jobs can be marked removed). */
  complete: boolean;
  error?: string;
}

export interface Connector {
  key: string; // connector key stored on job_source.connector_key
  sourceKey: string; // job_source.key this connector serves
  name: string;
  /** Sent off-machine: documented for the privacy page. */
  dataSent: string;
  run(ctx: ConnectorContext): AsyncGenerator<ConnectorUnitResult>;
  /** Optional second request for jobs that passed the filter (e.g. to fetch a full description). */
  enrich?: (job: NormalizedJob, signal: AbortSignal) => Promise<NormalizedJob>;
}
