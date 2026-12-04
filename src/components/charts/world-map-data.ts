import "server-only";
import { feature } from "topojson-client";
import { geoNaturalEarth1, geoPath } from "d3-geo";
import countries from "i18n-iso-countries";
import world from "world-atlas/countries-110m.json";
import type { Topology, GeometryCollection } from "topojson-specification";

export interface MapShape { cc: string | null; name: string; d: string }
export interface MapMarker { cc: string; x: number; y: number }

/**
 * Countries too small for the 1:110m outlines, placed at their capital's coordinates
 * (longitude, latitude) so jobs there are still visible on the map.
 */
const SMALL_COUNTRIES: Record<string, [number, number]> = {
  SG: [103.82, 1.35], HK: [114.17, 22.32], MO: [113.55, 22.2], BH: [50.58, 26.22], MT: [14.51, 35.9], LU: [6.13, 49.61],
  MU: [57.5, -20.16], MV: [73.51, 4.18], SC: [55.45, -4.62], AD: [1.52, 42.51], MC: [7.42, 43.74], LI: [9.52, 47.14],
  SM: [12.45, 43.94], BB: [-59.6, 13.1], BN: [114.94, 4.89], CY: [33.38, 35.17], KM: [43.24, -11.7],
};

const W = 960;
const H = 470;
let cache: MapShape[] | null = null;
let markerCache: MapMarker[] | null = null;

/** Country outlines (Natural Earth 1:110m via world-atlas), projected once and cached. */
export function mapShapes(): { width: number; height: number; shapes: MapShape[]; markers: MapMarker[] } {
  if (!cache) {
    const topo = world as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
    const fc = feature(topo, topo.objects.countries);
    const projection = geoNaturalEarth1().fitExtent([[4, 4], [W - 4, H - 4]], fc);
    const path = geoPath(projection);
    cache = fc.features
      .filter((f) => f.properties?.name !== "Antarctica")
      .map((f) => {
        const id = String(f.id ?? "");
        const cc = /^\d+$/.test(id) ? countries.numericToAlpha2(id) ?? null : f.properties?.name === "Kosovo" ? "XK" : null;
        return { cc, name: f.properties?.name ?? "", d: path(f) ?? "" };
      })
      .filter((s) => s.d);
    const present = new Set(cache.map((s) => s.cc));
    markerCache = Object.entries(SMALL_COUNTRIES).filter(([cc]) => !present.has(cc)).flatMap(([cc, ll]) => {
      const p = projection(ll);
      return p ? [{ cc, x: p[0], y: p[1] }] : [];
    });
  }
  return { width: W, height: H, shapes: cache, markers: markerCache ?? [] };
}

/** Five quantile-style bins over the non-zero counts (sequential, one hue). */
export function binsFor(values: number[]): number[] {
  const v = [...new Set(values.filter((x) => x > 0))].sort((a, b) => a - b);
  if (!v.length) return [];
  if (v.length <= 5) return v;
  return [1, 2, 3, 4].map((q) => v[Math.floor((q * v.length) / 5)]).concat(v[v.length - 1]).filter((x, i, a) => a.indexOf(x) === i);
}
