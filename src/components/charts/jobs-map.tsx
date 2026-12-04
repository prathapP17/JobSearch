import { binsFor, mapShapes } from "./world-map-data";
import { WorldMap } from "./world-map";
import { countryName } from "@/lib/countries";

/** Server wrapper: joins job counts to country shapes and assigns sequential bins. */
export function JobsMap({ counts, linkBase }: { counts: { key: string; n: number }[]; linkBase?: string }) {
  const { width, height, shapes, markers } = mapShapes();
  const byCc = new Map(counts.map((c) => [c.key, c.n]));
  const bins = binsFor(counts.map((c) => c.n));
  const bin = (n: number) => (n <= 0 ? 0 : Math.min(5, bins.findIndex((b) => n <= b) + 1 || bins.length));
  const countries = shapes.map((s) => { const n = s.cc ? byCc.get(s.cc) ?? 0 : 0; return { ...s, n, bin: bin(n) }; });
  const dots = markers.filter((m) => (byCc.get(m.cc) ?? 0) > 0).map((m) => { const n = byCc.get(m.cc)!; return { ...m, name: countryName(m.cc), n, bin: bin(n) }; });
  return <WorldMap width={width} height={height} countries={countries} markers={dots} bins={bins} linkBase={linkBase} />;
}
