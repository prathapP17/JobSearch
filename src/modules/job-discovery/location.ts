import { COUNTRY_NAME_INDEX } from "@/lib/countries";

/** Major cities → country. Used only to read locations stated by a source; never to invent one. */
const CITY_DATA = `
bengaluru,bangalore,mumbai,delhi,new delhi,gurugram,gurgaon,noida,hyderabad,chennai,pune,kolkata,ahmedabad,jaipur,kochi,coimbatore,chandigarh,indore,trivandrum,thiruvananthapuram:IN
london,manchester,edinburgh,glasgow,birmingham,leeds,bristol,cambridge,oxford,belfast,cardiff:GB
dublin,cork,galway:IE
new york,new york city,nyc,san francisco,los angeles,seattle,boston,chicago,austin,denver,atlanta,washington,washington dc,miami,dallas,houston,philadelphia,san jose,palo alto,mountain view,menlo park,sunnyvale,san diego,portland,pittsburgh,raleigh,nashville,phoenix,salt lake city,minneapolis,detroit:US
toronto,vancouver,montreal,ottawa,calgary,waterloo:CA
sydney,melbourne,brisbane,perth,adelaide,canberra,hobart:AU
auckland,wellington,christchurch:NZ
singapore:SG
dubai,abu dhabi,sharjah:AE
riyadh,jeddah,dammam:SA
doha:QA
kuwait city:KW
manama:BH
muscat:OM
tokyo,osaka,kyoto,yokohama,fukuoka:JP
seoul:KR
hong kong:HK
shanghai,beijing,shenzhen,guangzhou:CN
taipei:TW
kuala lumpur,penang:MY
bangkok:TH
jakarta:ID
manila:PH
ho chi minh city,hanoi:VN
berlin,munich,hamburg,frankfurt,cologne,stuttgart,dusseldorf:DE
paris,lyon:FR
amsterdam,rotterdam,the hague,utrecht,eindhoven:NL
brussels,antwerp:BE
luxembourg:LU
zurich,geneva,basel,lausanne:CH
vienna:AT
madrid,barcelona,valencia:ES
lisbon,porto:PT
milan,rome,turin:IT
stockholm,gothenburg:SE
copenhagen:DK
oslo:NO
helsinki:FI
warsaw,krakow,wroclaw:PL
prague:CZ
budapest:HU
bucharest:RO
athens:GR
tel aviv:IL
istanbul:TR
cairo:EG
nairobi:KE
lagos:NG
johannesburg,cape town:ZA
sao paulo,rio de janeiro:BR
mexico city:MX
buenos aires:AR
bogota:CO
santiago:CL
lima:PE`;

const CITY_INDEX = new Map<string, string>();
for (const line of CITY_DATA.trim().split("\n")) {
  const [cities, cc] = line.split(":");
  for (const c of cities.split(",")) CITY_INDEX.set(c.trim(), cc.trim());
}

const US_STATES = new Set("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split(" "));
const CA_PROVINCES = new Set(["ON", "BC", "QC", "AB", "MB", "NS", "NB", "SK", "PE", "NL"]);
const AU_STATES = new Set(["NSW", "VIC", "QLD", "TAS", "ACT"]);
const REGION_WORDS = /\b(emea|apac|latam|europe|asia|americas|north america|south america|middle east|africa|oceania|european union|eu|worldwide|anywhere|global)\b/i;

export interface ParsedLocation {
  country: string | null;
  countries: string[];
  city: string | null;
  isRemote: boolean;
  /** Region-level statements such as "Europe" or "EMEA" (no single country). */
  regions: string[];
}

export function parseLocation(text: string | null | undefined): ParsedLocation {
  const out: ParsedLocation = { country: null, countries: [], city: null, isRemote: false, regions: [] };
  if (!text) return out;
  out.isRemote = /\b(remote|anywhere|work from home|wfh|distributed|telecommute)\b/i.test(text);
  const add = (cc: string) => { if (!out.countries.includes(cc)) out.countries.push(cc); };

  const pieces = text.split(/[,;|/()\n•]|\s[-–—]\s|\s+or\s+/).map((p) => p.trim()).filter(Boolean);
  for (const raw of pieces) {
    const piece = raw.replace(/\b(only|remote|hybrid|on-?site|office|based|in|headquarters)\b/gi, "").replace(/\s+/g, " ").trim();
    if (!piece) continue;
    const lower = piece.toLowerCase();
    if (COUNTRY_NAME_INDEX.has(lower)) {
      add(COUNTRY_NAME_INDEX.get(lower)!);
      if (CITY_INDEX.has(lower)) out.city ??= piece; // city-states: Singapore, Hong Kong, Luxembourg
      continue;
    }
    if (CITY_INDEX.has(lower)) {
      add(CITY_INDEX.get(lower)!);
      out.city ??= piece.replace(/\b\w/g, (c) => c.toUpperCase());
      continue;
    }
    if (US_STATES.has(piece) && piece === piece.toUpperCase()) { add("US"); continue; }
    if (CA_PROVINCES.has(piece)) { add("CA"); continue; }
    if (AU_STATES.has(piece)) { add("AU"); continue; }
    const region = piece.match(REGION_WORDS);
    if (region) { out.regions.push(region[0]); continue; }
    // Unknown word: may be a city we don't know (kept as city only if no city yet and it looks like a place name).
    if (!out.city && /^[A-Z][a-zA-Z .'-]{2,30}$/.test(piece) && !/\b(team|department|any|multiple|locations?)\b/i.test(piece)) {
      out.city = piece;
    }
  }
  out.country = out.countries[0] ?? null;
  return out;
}
