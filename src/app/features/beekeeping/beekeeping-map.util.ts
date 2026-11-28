import { BeMapApiary, BeOverlap } from '@core';

/** Web Mercator maths of the apiary map: OpenStreetMap tiles, pins and foraging circles drawn in SVG, no map library. */

export const TILE_SIZE = 256;
export const MIN_ZOOM = 3;
export const MAX_ZOOM = 17;

export interface MapPoint {
  x: number;
  y: number;
}

/** World pixel of a coordinate at a zoom level (Web Mercator, tile size 256). */
export function project(latitude: number, longitude: number, zoom: number): MapPoint {
  const scale = TILE_SIZE * 2 ** zoom;
  const sin = Math.sin((Math.max(-85.0511, Math.min(85.0511, latitude)) * Math.PI) / 180);
  return {
    x: ((longitude + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

/** Metres a pixel covers at a latitude and zoom level. */
export function metersPerPixel(latitude: number, zoom: number): number {
  return (156543.03392 * Math.cos((latitude * Math.PI) / 180)) / 2 ** zoom;
}

/** Radius in pixels of a circle of `radiusM` metres at a latitude and zoom level. */
export function radiusInPixels(radiusM: number, latitude: number, zoom: number): number {
  return radiusM / metersPerPixel(latitude, zoom);
}

export interface LocatedApiary extends BeMapApiary {
  latitude: number;
  longitude: number;
}

export function isLocated(apiary: BeMapApiary): apiary is LocatedApiary {
  return apiary.latitude !== null && apiary.longitude !== null;
}

export interface MapView {
  zoom: number;
  /** World pixel shown at the centre of the viewport. */
  center: MapPoint;
}

/**
 * The view that fits every apiary with its foraging circle in a viewport: the highest zoom whose bounding box (circles
 * included) fits, centred on the box. Without apiaries the view stays on Italy and Switzerland.
 */
export function fitView(
  apiaries: readonly BeMapApiary[],
  width: number,
  height: number,
  padding = 40,
): MapView {
  const located = apiaries.filter(isLocated);
  if (located.length === 0) {
    return { zoom: 6, center: project(45.5, 9.0, 6) };
  }

  for (let zoom = MAX_ZOOM; zoom >= MIN_ZOOM; zoom--) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const apiary of located) {
      const point = project(apiary.latitude, apiary.longitude, zoom);
      const radius = radiusInPixels(apiary.foraging_radius_m, apiary.latitude, zoom);
      minX = Math.min(minX, point.x - radius);
      maxX = Math.max(maxX, point.x + radius);
      minY = Math.min(minY, point.y - radius);
      maxY = Math.max(maxY, point.y + radius);
    }
    if (maxX - minX <= width - padding * 2 && maxY - minY <= height - padding * 2) {
      return { zoom, center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 } };
    }
  }

  const first = located[0];
  return { zoom: MIN_ZOOM, center: project(first.latitude, first.longitude, MIN_ZOOM) };
}

export interface MapTile {
  key: string;
  url: string;
  x: number;
  y: number;
}

/** OpenStreetMap tiles covering the viewport, positioned in viewport pixels. */
export function visibleTiles(view: MapView, width: number, height: number): MapTile[] {
  const worldTiles = 2 ** view.zoom;
  const left = view.center.x - width / 2;
  const top = view.center.y - height / 2;
  const tiles: MapTile[] = [];

  for (
    let tileY = Math.floor(top / TILE_SIZE);
    tileY <= Math.floor((top + height) / TILE_SIZE);
    tileY++
  ) {
    if (tileY < 0 || tileY >= worldTiles) {
      continue;
    }
    for (
      let tileX = Math.floor(left / TILE_SIZE);
      tileX <= Math.floor((left + width) / TILE_SIZE);
      tileX++
    ) {
      const wrapped = ((tileX % worldTiles) + worldTiles) % worldTiles;
      tiles.push({
        key: `${view.zoom}/${tileX}/${tileY}`,
        url: `https://tile.openstreetmap.org/${view.zoom}/${wrapped}/${tileY}.png`,
        x: tileX * TILE_SIZE - left,
        y: tileY * TILE_SIZE - top,
      });
    }
  }
  return tiles;
}

export interface MapMarker {
  apiary: LocatedApiary;
  x: number;
  y: number;
  radius: number;
  overlapping: boolean;
}

/** Pins and foraging circles in viewport pixels. */
export function markersOf(
  apiaries: readonly BeMapApiary[],
  view: MapView,
  width: number,
  height: number,
): MapMarker[] {
  const left = view.center.x - width / 2;
  const top = view.center.y - height / 2;
  return apiaries.filter(isLocated).map((apiary) => {
    const point = project(apiary.latitude, apiary.longitude, view.zoom);
    return {
      apiary,
      x: point.x - left,
      y: point.y - top,
      radius: radiusInPixels(apiary.foraging_radius_m, apiary.latitude, view.zoom),
      overlapping: apiary.overlap_count > 0,
    };
  });
}

/** Zoom changed by a step, kept in range and re-centred on the same geographic point. */
export function zoomBy(view: MapView, delta: number): MapView {
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, view.zoom + delta));
  const factor = 2 ** (zoom - view.zoom);
  return { zoom, center: { x: view.center.x * factor, y: view.center.y * factor } };
}

/** Pans the view by viewport pixels. */
export function panBy(view: MapView, dx: number, dy: number): MapView {
  return { zoom: view.zoom, center: { x: view.center.x - dx, y: view.center.y - dy } };
}

/** The overlaps that involve an apiary, with the id of the other apiary. */
export function overlapsOf(apiaryId: string, overlaps: readonly BeOverlap[]): BeOverlap[] {
  return overlaps.filter(
    (overlap) => overlap.apiary_id === apiaryId || overlap.other_apiary_id === apiaryId,
  );
}
