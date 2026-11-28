import { describe, expect, it } from 'vitest';
import { BeMapApiary } from '@core';
import {
  fitView,
  markersOf,
  metersPerPixel,
  overlapsOf,
  panBy,
  project,
  radiusInPixels,
  TILE_SIZE,
  visibleTiles,
  zoomBy,
} from './beekeeping-map.util';

const apiary = (
  id: string,
  latitude: number | null,
  longitude: number | null,
  overrides: Partial<BeMapApiary> = {},
): BeMapApiary => ({
  id,
  code: id.toUpperCase(),
  name: id,
  country: 'IT',
  apiary_type: 'stationary',
  latitude,
  longitude,
  foraging_radius_m: 3000,
  hive_count: 5,
  locked_hives: 0,
  overlap_count: 0,
  ...overrides,
});

describe('web mercator projection', () => {
  it('puts the origin of the world at the top left and its centre at the middle', () => {
    expect(project(0, -180, 0)).toEqual({ x: 0, y: TILE_SIZE / 2 });
    const centre = project(0, 0, 0);
    expect(centre.x).toBeCloseTo(TILE_SIZE / 2);
    expect(centre.y).toBeCloseTo(TILE_SIZE / 2);
  });

  it('doubles the world pixels at every zoom level', () => {
    const near = project(45.7, 9.67, 10);
    const far = project(45.7, 9.67, 11);
    expect(far.x / near.x).toBeCloseTo(2);
    expect(far.y / near.y).toBeCloseTo(2);
  });

  it('measures about 78 km per pixel at zoom 1 on the equator and halves it per zoom level', () => {
    expect(metersPerPixel(0, 1)).toBeGreaterThan(78000);
    expect(metersPerPixel(0, 1)).toBeLessThan(79000);
    expect(metersPerPixel(0, 11) * 2).toBeCloseTo(metersPerPixel(0, 10));
    expect(metersPerPixel(60, 10)).toBeCloseTo(metersPerPixel(0, 10) / 2, 0);
  });

  it('turns a foraging radius in metres into pixels', () => {
    const pixels = radiusInPixels(3000, 45.7, 12);
    expect(pixels).toBeGreaterThan(100);
    expect(pixels).toBeLessThan(200);
  });
});

describe('fitting the view', () => {
  it('stays on northern Italy without apiaries', () => {
    expect(fitView([], 900, 520).zoom).toBe(6);
  });

  it('ignores apiaries without coordinates', () => {
    expect(fitView([apiary('a', null, null)], 900, 520).zoom).toBe(6);
  });

  it('fits one apiary with its whole foraging circle', () => {
    const view = fitView([apiary('a', 45.7, 9.67)], 900, 520);
    const marker = markersOf([apiary('a', 45.7, 9.67)], view, 900, 520)[0];

    expect(marker.x - marker.radius).toBeGreaterThanOrEqual(0);
    expect(marker.x + marker.radius).toBeLessThanOrEqual(900);
    expect(marker.y - marker.radius).toBeGreaterThanOrEqual(0);
    expect(marker.y + marker.radius).toBeLessThanOrEqual(520);
  });

  it('zooms out to fit apiaries that are far apart', () => {
    const close = fitView([apiary('a', 45.7, 9.67), apiary('b', 45.71, 9.68)], 900, 520);
    const far = fitView([apiary('a', 45.7, 9.67), apiary('c', 46.5, 9.9)], 900, 520);
    expect(far.zoom).toBeLessThan(close.zoom);
  });
});

describe('tiles and markers', () => {
  it('covers the viewport with OpenStreetMap tiles', () => {
    const view = fitView([apiary('a', 45.7, 9.67)], 900, 520);
    const tiles = visibleTiles(view, 900, 520);

    expect(tiles.length).toBeGreaterThanOrEqual(6);
    expect(tiles[0].url).toMatch(
      new RegExp(`^https://tile\\.openstreetmap\\.org/${view.zoom}/\\d+/\\d+\\.png$`),
    );
    expect(Math.min(...tiles.map((tile) => tile.x))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((tile) => tile.x + TILE_SIZE))).toBeGreaterThanOrEqual(900);
  });

  it('wraps the tiles around the antimeridian and never asks for tiles above or below the world', () => {
    const tiles = visibleTiles({ zoom: 2, center: { x: 0, y: 10 } }, 900, 520);
    expect(tiles.every((tile) => /\/2\/[0-3]\/[0-3]\.png$/.test(tile.url))).toBe(true);
  });

  it('marks an apiary with overlapping circles', () => {
    const view = fitView([apiary('a', 45.7, 9.67)], 900, 520);
    expect(
      markersOf([apiary('a', 45.7, 9.67, { overlap_count: 2 })], view, 900, 520)[0].overlapping,
    ).toBe(true);
    expect(markersOf([apiary('b', null, null)], view, 900, 520)).toEqual([]);
  });

  it('lists the overlaps of one apiary', () => {
    const overlaps = [
      { apiary_id: 'a', other_apiary_id: 'b', distance_m: 1400, overlap_percent: 76 },
      { apiary_id: 'c', other_apiary_id: 'd', distance_m: 900, overlap_percent: 85 },
    ];
    expect(overlapsOf('b', overlaps)).toHaveLength(1);
    expect(overlapsOf('z', overlaps)).toHaveLength(0);
  });
});

describe('zoom and pan', () => {
  it('keeps the same geographic point at the centre when zooming', () => {
    const view = { zoom: 10, center: project(45.7, 9.67, 10) };
    const zoomed = zoomBy(view, 1);
    expect(zoomed.zoom).toBe(11);
    expect(zoomed.center.x).toBeCloseTo(project(45.7, 9.67, 11).x);
    expect(zoomed.center.y).toBeCloseTo(project(45.7, 9.67, 11).y);
  });

  it('keeps the zoom inside its range', () => {
    expect(zoomBy({ zoom: 17, center: { x: 1, y: 1 } }, 1).zoom).toBe(17);
    expect(zoomBy({ zoom: 3, center: { x: 1, y: 1 } }, -1).zoom).toBe(3);
  });

  it('moves the view opposite to the drag', () => {
    expect(panBy({ zoom: 10, center: { x: 100, y: 100 } }, 20, -10).center).toEqual({
      x: 80,
      y: 110,
    });
  });
});
