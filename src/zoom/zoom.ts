/**
 * Zoom for a viewer's content (a document page, an image): its scale and where it sits in its box, moved by pinch,
 * pan, double tap, a host's zoom step and a resize of the box. Without a framework and without rotation: each host
 * feeds it the gesture's numbers and draws `transform`. The content never leaves its box where it is larger than the
 * box, sits centred where it is smaller, and never shrinks below its fit: a page's width fills the box ('width'), a
 * picture is seen whole and never enlarged past its own size ('whole').
 */

/** A width and a height, in the box's pixels (the content's at scale 1). */
export interface Size {
    readonly width: number;
    readonly height: number;
}

/** A point in the box, from its top-left corner. */
export interface Point {
    readonly x: number;
    readonly y: number;
}

/**
 * How a content fits its box at its smallest: 'width' fills the box's width (a document page, read from its top);
 * 'whole' shows all of it and never enlarges it past its own size (a picture).
 */
export type Fit = 'width' | 'whole';

/** The zoom as it stands: the box, the content's own size, the scale, and the content's top-left in the box. */
export interface ZoomState {
    readonly box: Size;
    readonly content: Size;
    readonly scale: number;
    readonly x: number;
    readonly y: number;
    /** The largest scale, as a multiple of the fit (of the content's own size for a picture shown smaller). */
    readonly maxZoom: number;
    /** How the content fits its box at its smallest. */
    readonly fit: Fit;
}

/** The scale a double tap zooms to from the fit, as a multiple of it (a picture at least to its own size). */
export const DOUBLE_TAP_ZOOM = 2;
/** The largest scale by default, as a multiple of the fit. */
export const MAX_ZOOM = 4;

const EPSILON = 1e-6;

/**
 * Whether the box and the content have their sizes yet: a viewer meets a box of width 0 before it is laid out. Until
 * then the zoom keeps scale 1 at the corner and a gesture changes nothing.
 */
export function laidOut(state: Pick<ZoomState, 'box' | 'content'>): boolean {
    return state.box.width > 0 && state.box.height >= 0 && state.content.width > 0 && state.content.height >= 0;
}

/**
 * The smallest scale: the content's width fills the box's ('width'), or all of it is in the box and no larger than
 * its own size ('whole'); 1 until both are laid out.
 */
export function fitScale(state: Pick<ZoomState, 'box' | 'content'> & { readonly fit?: Fit }): number {
    if (!laidOut(state)) return 1;
    const across = state.box.width / state.content.width;
    if (state.fit !== 'whole') return across;
    const down = state.content.height > 0 ? state.box.height / state.content.height : across;
    return Math.min(across, down, 1);
}

/** The largest scale: `maxZoom` times the fit, a picture shown smaller than its own size counted from that size. */
function largestScale(state: ZoomState): number {
    const fit = fitScale(state);
    return (state.fit === 'whole' ? Math.max(fit, 1) : fit) * state.maxZoom;
}

/** Whether the content is zoomed in past its fit. */
export function isZoomed(state: ZoomState): boolean {
    return state.scale > fitScale(state) + EPSILON;
}

/** One axis placed: centred when the content is no larger than the box, else kept from leaving it. */
function placed(offset: number, contentLength: number, boxLength: number): number {
    if (contentLength <= boxLength) return (boxLength - contentLength) / 2;
    return Math.min(0, Math.max(boxLength - contentLength, offset));
}

/** The state with its scale between the fit and the largest, and the content placed inside its box. */
function clamped(state: ZoomState): ZoomState {
    if (!laidOut(state)) return { ...state, scale: 1, x: 0, y: 0 };
    const scale = Math.min(largestScale(state), Math.max(fitScale(state), state.scale));
    return {
        ...state,
        scale,
        x: placed(state.x, state.content.width * scale, state.box.width),
        y: placed(state.y, state.content.height * scale, state.box.height),
    };
}

/** The scale changed to `scale`, the content point under `at` kept under it as far as the bounds allow. */
function scaledAbout(state: ZoomState, scale: number, at: Point): ZoomState {
    if (!laidOut(state)) return state;
    const next = Math.min(largestScale(state), Math.max(fitScale(state), scale));
    const ratio = next / state.scale;
    return clamped({ ...state, scale: next, x: at.x - (at.x - state.x) * ratio, y: at.y - (at.y - state.y) * ratio });
}

/**
 * The zoom opened on a content in a box at its fit: its top in view (a page is read from its top), centred where it is
 * smaller than the box.
 */
export function openZoom(box: Size, content: Size, maxZoom: number = MAX_ZOOM, fit: Fit = 'width'): ZoomState {
    // The largest scale is never below the fit itself.
    const state: ZoomState = { box, content, scale: 1, x: 0, y: 0, maxZoom: Number.isFinite(maxZoom) ? Math.max(1, maxZoom) : MAX_ZOOM, fit };
    return clamped({ ...state, scale: fitScale(state) });
}

/** A pinch: the scale multiplied by `factor` about `at`, the point between the fingers. */
export function pinch(state: ZoomState, factor: number, at: Point): ZoomState {
    if (!(factor > 0)) return state;
    return scaledAbout(state, state.scale * factor, at);
}

/** A pan by the fingers' move. */
export function pan(state: ZoomState, dx: number, dy: number): ZoomState {
    return clamped({ ...state, x: state.x + dx, y: state.y + dy });
}

/**
 * A double tap at `at`: zoomed in, back to the fit; at the fit, zoomed to twice the fit (a picture shown smaller than
 * its own size at least to that size) about the tapped point, kept under the finger as far as the bounds allow.
 */
export function doubleTap(state: ZoomState, at: Point): ZoomState {
    const fit = fitScale(state);
    if (isZoomed(state)) return scaledAbout(state, fit, at);
    return scaledAbout(state, Math.max(fit * DOUBLE_TAP_ZOOM, state.fit === 'whole' ? 1 : 0), at);
}

/**
 * A host's zoom step (a button, a key): the scale set to `scale`, kept between the fit and the largest, about `at`, by
 * default the box's centre.
 */
export function zoomTo(state: ZoomState, scale: number, at?: Point): ZoomState {
    if (!(scale > 0)) return state;
    return scaledAbout(state, scale, at ?? { x: state.box.width / 2, y: state.box.height / 2 });
}

/**
 * The box resized (a turned phone, a resized window): the content point at the box's centre stays at its centre, and
 * the scale keeps its multiple of the fit.
 */
export function resize(state: ZoomState, box: Size): ZoomState {
    // From a box not yet laid out there is no view to keep: the content opens at its fit in the real box.
    if (!laidOut(state)) return openZoom(box, state.content, state.maxZoom, state.fit);
    const oldFit = fitScale(state);
    const zoom = state.scale / oldFit;
    const centre = { x: (state.box.width / 2 - state.x) / state.scale, y: (state.box.height / 2 - state.y) / state.scale };
    const next: ZoomState = { ...state, box };
    const scale = fitScale(next) * zoom;
    return clamped({ ...next, scale, x: box.width / 2 - centre.x * scale, y: box.height / 2 - centre.y * scale });
}

/** What a host draws: the content scaled by `scale` from its top-left, moved to `x`, `y` in the box. */
export function transform(state: ZoomState): { readonly scale: number; readonly x: number; readonly y: number } {
    return { scale: state.scale, x: state.x, y: state.y };
}
