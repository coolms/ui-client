/**
 * Zoom for a viewer's content (a document page, an image): its scale and where it sits in its box, moved by pinch,
 * pan, double tap and a resize of the box. Without a framework and without rotation: each host feeds it the gesture's
 * numbers and draws `transform`. The content never leaves its box where it is larger than the box, sits centred where
 * it is smaller, and never shrinks below fit-to-width.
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

/** The zoom as it stands: the box, the content's own size, the scale, and the content's top-left in the box. */
export interface ZoomState {
    readonly box: Size;
    readonly content: Size;
    readonly scale: number;
    readonly x: number;
    readonly y: number;
    /** The largest scale, as a multiple of fit-to-width. */
    readonly maxZoom: number;
}

/** The scale a double tap zooms to from fit-to-width, as a multiple of it. */
export const DOUBLE_TAP_ZOOM = 2;
/** The largest scale by default, as a multiple of fit-to-width. */
export const MAX_ZOOM = 4;

const EPSILON = 1e-6;

/**
 * Whether the box and the content have their sizes yet: a viewer meets a box of width 0 before it is laid out. Until
 * then the zoom keeps scale 1 at the corner and a gesture changes nothing.
 */
export function laidOut(state: Pick<ZoomState, 'box' | 'content'>): boolean {
    return state.box.width > 0 && state.box.height >= 0 && state.content.width > 0 && state.content.height >= 0;
}

/** The scale at which the content's width fills the box's; 1 until both are laid out. */
export function fitScale(state: Pick<ZoomState, 'box' | 'content'>): number {
    return laidOut(state) ? state.box.width / state.content.width : 1;
}

/** Whether the content is zoomed in past fit-to-width. */
export function isZoomed(state: ZoomState): boolean {
    return state.scale > fitScale(state) + EPSILON;
}

/** One axis placed: centred when the content is no larger than the box, else kept from leaving it. */
function placed(offset: number, contentLength: number, boxLength: number): number {
    if (contentLength <= boxLength) return (boxLength - contentLength) / 2;
    return Math.min(0, Math.max(boxLength - contentLength, offset));
}

/** The state with its scale between fit-to-width and the largest, and the content placed inside its box. */
function clamped(state: ZoomState): ZoomState {
    if (!laidOut(state)) return { ...state, scale: 1, x: 0, y: 0 };
    const fit = fitScale(state);
    const scale = Math.min(fit * state.maxZoom, Math.max(fit, state.scale));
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
    const fit = fitScale(state);
    const next = Math.min(fit * state.maxZoom, Math.max(fit, scale));
    const ratio = next / state.scale;
    return clamped({ ...state, scale: next, x: at.x - (at.x - state.x) * ratio, y: at.y - (at.y - state.y) * ratio });
}

/**
 * The zoom opened on a content in a box: fit-to-width, its top in view (a page is read from its top), centred where it
 * is smaller than the box.
 */
export function openZoom(box: Size, content: Size, maxZoom: number = MAX_ZOOM): ZoomState {
    // The largest scale is never below fit-to-width itself.
    const state: ZoomState = { box, content, scale: 1, x: 0, y: 0, maxZoom: Number.isFinite(maxZoom) ? Math.max(1, maxZoom) : MAX_ZOOM };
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
 * A double tap at `at`: zoomed in, back to fit-to-width; at fit, zoomed to twice fit about the tapped point, kept
 * under the finger as far as the bounds allow.
 */
export function doubleTap(state: ZoomState, at: Point): ZoomState {
    const fit = fitScale(state);
    return scaledAbout(state, isZoomed(state) ? fit : fit * DOUBLE_TAP_ZOOM, at);
}

/**
 * The box resized (a turned phone, a resized window): the content point at the box's centre stays at its centre, and
 * the scale keeps its multiple of fit-to-width.
 */
export function resize(state: ZoomState, box: Size): ZoomState {
    // From a box not yet laid out there is no view to keep: the content opens at fit-to-width of the real box.
    if (!laidOut(state)) return openZoom(box, state.content, state.maxZoom);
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
