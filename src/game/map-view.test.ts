import { describe, expect, it } from 'vitest';
import { boundMapView, browseMapScale, centerMapOn, fitMapScale, followMapPlayer } from './map-view';

import { MAP_ART, WORLD as world } from './map-size';
import { PX_PER_METRE } from '@/components/MapWidthRuler';

describe('map size', () => {
  it('is 70 metres from left to right and fully covered by the background picture', () => {
    expect(world.width / PX_PER_METRE).toBe(70);
    // The background picture covers the whole world, so no strip is left bare.
    expect(world).toEqual(MAP_ART);
  });
});

describe('map zoom and following', () => {
  it.each([{ width: 507, height: 790 }, { width: 1280, height: 1800 }])('fits the whole expanded map inside $width × $height', view => {
    const scale = fitMapScale(view, world);
    const position = boundMapView({ x: 0, y: 0, scale }, view, world);
    expect(position.x).toBeGreaterThanOrEqual(0);
    expect(position.y).toBeGreaterThanOrEqual(0);
    expect(position.x + world.width * scale).toBeLessThanOrEqual(view.width + .001);
    expect(position.y + world.height * scale).toBeLessThanOrEqual(view.height + .001);
  });

  it('follows the player in scaled screen coordinates without changing zoom', () => {
    const next = followMapPlayer({ x: 0, y: 0, scale: 2 }, { width: 507, height: 790 }, world, { x: 260, y: 560 });
    expect(next).toEqual({ x: -133, y: -490, scale: 2 });
  });

  it('keeps the full-map view stationary when the player walks', () => {
    const view = { width: 507, height: 790 };
    const position = boundMapView({ x: 0, y: 0, scale: fitMapScale(view, world) }, view, world);
    expect(followMapPlayer(position, view, world, { x: 285, y: 541 })).toEqual(position);
  });
});

describe('browsing the map by hand', () => {
  it.each([{ width: 507, height: 847 }, { width: 1280, height: 800 }])('shows the map a little larger than the screen at $width × $height', view => {
    const scale = browseMapScale(view, world);
    expect(scale).toBeGreaterThan(fitMapScale(view, world));
    // Bigger than the screen in both directions, so dragging reaches every corner.
    expect(world.width * scale).toBeGreaterThan(view.width);
    expect(world.height * scale).toBeGreaterThan(view.height);
  });

  it('never grows past a little more than the screen', () => {
    const view = { width: 507, height: 847 };
    expect(browseMapScale(view, world)).toBeLessThanOrEqual(fitMapScale(view, world) * 2.2 + 1e-9);
  });

  it('opens on the spot the player stands on', () => {
    const view = { width: 507, height: 847 };
    const scale = browseMapScale(view, world);
    const position = centerMapOn(view, world, scale, { x: 616, y: 640 });
    expect(position.x + 616 * scale).toBeCloseTo(view.width / 2, 6);
    expect(position.y + 640 * scale).toBeCloseTo(view.height / 2, 6);
  });

  it('keeps the marked spot on screen when the map cannot centre on it', () => {
    const view = { width: 507, height: 847 };
    const scale = browseMapScale(view, world);
    const position = centerMapOn(view, world, scale, { x: 503, y: 1077 });
    expect(position.x + 503 * scale).toBeCloseTo(view.width / 2, 6);
    const screenY = position.y + 1077 * scale;
    expect(screenY).toBeGreaterThan(0);
    expect(screenY).toBeLessThan(view.height);
    expect(position.y).toBeGreaterThanOrEqual(view.height - world.height * scale - 1e-9);
  });

  it('keeps the camera inside the map when the player stands at an edge', () => {
    const view = { width: 507, height: 847 };
    const scale = browseMapScale(view, world);
    expect(centerMapOn(view, world, scale, { x: 0, y: 0 })).toEqual({ x: 0, y: 0, scale });
  });
});