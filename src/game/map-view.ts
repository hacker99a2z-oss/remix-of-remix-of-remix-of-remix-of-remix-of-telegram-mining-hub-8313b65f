export type MapView = { x: number; y: number; scale: number };
export type ViewSize = { width: number; height: number };

export function fitMapScale(view: ViewSize, world: ViewSize) {
  return Math.min(view.width / world.width, view.height / world.height);
}

/**
 * The one scale the home map is shown at: a little more than the map needs to fill the
 * screen, so the surroundings are visible and the whole map is reached by dragging.
 * There is no zoom path, so this stays clamped near the screen size.
 */
export function browseMapScale(view: ViewSize, world: ViewSize) {
  const fit = fitMapScale(view, world);
  const cover = Math.max(view.width / world.width, view.height / world.height);
  return Math.min(Math.max(cover * 1.15, fit), fit * 2.2);
}

/** Camera offset that puts a world point in the middle of the screen, kept inside the map. */
export function centerMapOn(view: ViewSize, world: ViewSize, scale: number, point: { x: number; y: number }): MapView {
  return boundMapView({ x: view.width / 2 - point.x * scale, y: view.height / 2 - point.y * scale, scale }, view, world);
}

export function boundMapView(position: MapView, view: ViewSize, world: ViewSize): MapView {
  const bound = (offset: number, viewport: number, extent: number) =>
    extent <= viewport ? (viewport - extent) / 2 : Math.max(viewport - extent, Math.min(0, offset));
  return {
    ...position,
    x: bound(position.x, view.width, world.width * position.scale),
    y: bound(position.y, view.height, world.height * position.scale),
  };
}

export function followMapPlayer(position: MapView, view: ViewSize, world: ViewSize, player: { x: number; y: number }) {
  const marginX = Math.min(120, view.width / 3);
  const marginY = Math.min(160, view.height / 3);
  const screenX = player.x * position.scale + position.x;
  const screenY = player.y * position.scale + position.y;
  const shift = (screen: number, size: number, margin: number) =>
    screen < margin ? margin - screen : screen > size - margin ? size - margin - screen : 0;
  return boundMapView({
    ...position,
    x: position.x + shift(screenX, view.width, marginX),
    y: position.y + shift(screenY, view.height, marginY),
  }, view, world);
}