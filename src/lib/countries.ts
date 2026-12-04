/** ISO 3166-1 alpha-2 codes grouped by region. Names come from the runtime's Intl data. */
export const REGIONS: Record<string, string[]> = {
  "South Asia": ["IN", "PK", "BD", "LK", "NP", "BT", "MV", "AF"],
  "East Asia": ["CN", "JP", "KR", "MN", "TW", "HK", "MO"],
  "Southeast Asia": ["SG", "MY", "TH", "VN", "PH", "ID", "KH", "LA", "MM", "BN", "TL"],
  "Middle East": ["AE", "SA", "QA", "KW", "BH", "OM", "IL", "JO", "LB", "IQ", "IR", "SY", "YE", "PS", "TR"],
  "Central Asia": ["KZ", "UZ", "TM", "KG", "TJ"],
  Europe: [
    "GB", "IE", "FR", "DE", "NL", "BE", "LU", "CH", "AT", "IT", "ES", "PT", "GR", "MT", "CY", "DK", "SE",
    "NO", "FI", "IS", "EE", "LV", "LT", "PL", "CZ", "SK", "HU", "SI", "HR", "RO", "BG", "RS", "BA", "ME",
    "MK", "AL", "XK", "MD", "UA", "BY", "RU", "LI", "MC", "SM", "AD", "GE", "AM", "AZ",
  ],
  "North America": ["US", "CA", "MX"],
  "Central America & Caribbean": [
    "GT", "BZ", "SV", "HN", "NI", "CR", "PA", "CU", "JM", "HT", "DO", "BS", "BB", "TT", "LC", "GD", "VC",
    "AG", "DM", "KN", "PR",
  ],
  "South America": ["BR", "AR", "CL", "CO", "PE", "VE", "EC", "BO", "PY", "UY", "GY", "SR"],
  Oceania: ["AU", "NZ", "FJ", "PG", "SB", "VU", "WS", "TO", "KI", "FM", "MH", "PW", "NR", "TV"],
  Africa: [
    "ZA", "NG", "KE", "EG", "MA", "TN", "DZ", "GH", "ET", "TZ", "UG", "RW", "SN", "CI", "CM", "AO", "MZ",
    "ZM", "ZW", "BW", "NA", "MU", "LY", "SD", "SS", "SO", "DJ", "ER", "GA", "CG", "CD", "CF", "TD", "NE",
    "ML", "BF", "GN", "GW", "SL", "LR", "TG", "BJ", "MR", "GM", "CV", "ST", "GQ", "BI", "MW", "LS", "SZ",
    "MG", "KM", "SC",
  ],
};

const displayNames = new Intl.DisplayNames(["en"], { type: "region" });

export interface Country {
  code: string;
  name: string;
  region: string;
}

export const COUNTRIES: Country[] = Object.entries(REGIONS)
  .flatMap(([region, codes]) =>
    codes.map((code) => ({ code, name: code === "XK" ? "Kosovo" : (displayNames.of(code) ?? code), region })),
  )
  .sort((a, b) => a.name.localeCompare(b.name));

const byCode = new Map(COUNTRIES.map((c) => [c.code, c]));
export const countryName = (code: string) => byCode.get(code)?.name ?? code;

/** Lower-cased country names and common aliases → code. */
export const COUNTRY_NAME_INDEX: Map<string, string> = (() => {
  const m = new Map<string, string>();
  for (const c of COUNTRIES) m.set(c.name.toLowerCase(), c.code);
  const aliases: Record<string, string> = {
    uk: "GB", "united kingdom": "GB", england: "GB", scotland: "GB", usa: "US", "united states": "US",
    "united states of america": "US", uae: "AE", "united arab emirates": "AE", "south korea": "KR",
    "the netherlands": "NL", holland: "NL", "czech republic": "CZ", "hong kong": "HK",
  };
  for (const [k, v] of Object.entries(aliases)) m.set(k, v);
  return m;
})();
