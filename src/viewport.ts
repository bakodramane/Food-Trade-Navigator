// Map zoom and pan state, in SVG viewBox units, plus pointer and wheel navigation.
// The pure functions are unit-tested; `attachNavigation` wires them to the DOM.

export type View = {zoom: number; pan: [number, number]};
/** Point the zoom transform is anchored on (the projection centre used by the map). */
export const centre: [number, number] = [450, 230];
export const minZoom = 1;
export const maxZoom = 5;
export const initialView = (): View => ({zoom: 1, pan: [0, 0]});

/** Keep zoom within limits and stop the map from being dragged entirely out of view. */
export function clampView({zoom, pan}: View): View {
  const z = Math.min(maxZoom, Math.max(minZoom, Number.isFinite(zoom) ? zoom : minZoom));
  const limit = (value: number, extent: number) => (Number.isFinite(value) ? Math.max(-extent * z, Math.min(extent * z, value)) : 0);
  return {zoom: z, pan: [limit(pan[0], centre[0]), limit(pan[1], centre[1])]};
}

export function panBy(view: View, dx: number, dy: number): View {
  return clampView({zoom: view.zoom, pan: [view.pan[0] + dx, view.pan[1] + dy]});
}

/** Zoom by `factor` while keeping the map point under `point` (viewBox coordinates) fixed on screen. */
export function zoomAt(view: View, factor: number, point: [number, number] = centre): View {
  const zoom = Math.min(maxZoom, Math.max(minZoom, view.zoom * factor));
  const mapPoint = [0, 1].map(axis => centre[axis] + (point[axis] - centre[axis] - view.pan[axis]) / view.zoom);
  return clampView({
    zoom,
    pan: [0, 1].map(axis => point[axis] - centre[axis] - zoom * (mapPoint[axis] - centre[axis])) as [number, number],
  });
}

export function transform({zoom, pan}: View) {
  return `translate(${centre[0] + pan[0]} ${centre[1] + pan[1]}) scale(${zoom}) translate(${-centre[0]} ${-centre[1]})`;
}

/** Normalise a wheel event to a zoom factor; pixel, line and page delta modes differ by browser and device. */
export function wheelFactor(deltaY: number, deltaMode: number) {
  const pixels = deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? 400 : 1);
  return Math.exp(-Math.max(-100, Math.min(100, pixels)) * 0.004);
}

type Navigation = {get: () => View; set: (view: View) => void};
const dragThreshold = 4;

/**
 * Drag to pan, two-finger pinch and Ctrl/⌘ + wheel (also trackpad pinch) to zoom.
 * A plain wheel keeps scrolling the page so the map never traps scrolling.
 * At the initial zoom one-finger touch also scrolls the page; once zoomed in it pans the map.
 */
export function attachNavigation(svg: SVGSVGElement, {get, set}: Navigation) {
  const pointers = new Map<number, [number, number]>();
  let start: {view: View; distance: number; mid: [number, number]} | undefined;
  let dragged = false;

  const toViewBox = (x: number, y: number): [number, number] => {
    const matrix = svg.getScreenCTM();
    if (!matrix) return [x, y];
    const point = new DOMPoint(x, y).matrixTransform(matrix.inverse());
    return [point.x, point.y];
  };
  const gesture = () => {
    const points = [...pointers.values()].map(([x, y]) => toViewBox(x, y));
    const mid: [number, number] = [
      points.reduce((sum, p) => sum + p[0], 0) / points.length,
      points.reduce((sum, p) => sum + p[1], 0) / points.length,
    ];
    const distance = points.length > 1 ? Math.hypot(points[0][0] - points[1][0], points[0][1] - points[1][1]) : 0;
    return {mid, distance};
  };
  const restart = () => {
    if (!pointers.size) {
      start = undefined;
      return;
    }
    const {mid, distance} = gesture();
    start = {view: get(), distance, mid};
  };

  svg.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointers.set(event.pointerId, [event.clientX, event.clientY]);
    dragged = false;
    restart();
  });
  svg.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId) || !start) return;
    const [x0, y0] = pointers.get(event.pointerId)!;
    if (!dragged && pointers.size === 1 && Math.hypot(event.clientX - x0, event.clientY - y0) < dragThreshold) return;
    if (!dragged) {
      dragged = true;
      svg.classList.add('dragging');
      for (const id of pointers.keys()) {
        try {
          svg.setPointerCapture(id);
        } catch {
          // The pointer may already have been released; capture is only a convenience.
        }
      }
      pointers.set(event.pointerId, [event.clientX, event.clientY]);
      restart();
      return;
    }
    pointers.set(event.pointerId, [event.clientX, event.clientY]);
    const {mid, distance} = gesture();
    let view = panBy(start.view, mid[0] - start.mid[0], mid[1] - start.mid[1]);
    if (pointers.size > 1 && start.distance > 0) view = zoomAt(view, distance / start.distance, mid);
    set(view);
  });
  const end = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) return;
    if (!pointers.size) svg.classList.remove('dragging');
    restart();
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('lostpointercapture', end);
  // A drag must not also select the country or link under the pointer when it is released.
  svg.addEventListener(
    'click',
    event => {
      if (!dragged) return;
      dragged = false;
      event.stopPropagation();
      event.preventDefault();
    },
    true,
  );
  svg.addEventListener(
    'wheel',
    event => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      set(zoomAt(get(), wheelFactor(event.deltaY, event.deltaMode), toViewBox(event.clientX, event.clientY)));
    },
    {passive: false},
  );
}
