/**
 * An editor's zoom control, without a framework: the Word and the spreadsheet editors' bottom bar steps the zoom by
 * the same ratio, offers the same named zooms within its own range, and fits a page's width to its pane by the same
 * rule. The host holds the zoom and draws it; this says what a step, a choice or a fit makes of it.
 */

/** The smallest and largest zoom an editor offers, as scales (1 is 100%). */
export interface ZoomRange {
    readonly min: number;
    readonly max: number;
}

/** A step up or down: a tenth, as a RATIO, because the eye reads zoom as one (a fixed step is coarse at 25%). */
export const ZOOM_FACTOR = 1.1;

/** The named zooms, in percent. 100% is the point of the list: actual size is the one an author asks for. */
export const ZOOM_PERCENT_STEPS: readonly number[] = [50, 75, 100, 125, 150, 200, 400];

/** Within this of a limit is at the limit: a zoom stepped there by ratios lands a hair off it. */
const EPSILON = 1e-4;

/** A zoom within the range; a value that is not a zoom (not a number, not above 0) is 100%. */
export function clampZoom(zoom: number, range: ZoomRange): number {
    if (!Number.isFinite(zoom) || zoom <= 0) return 1;
    return Math.min(range.max, Math.max(range.min, zoom));
}

/** The zoom one step up or down, within the range. */
export function stepZoom(zoom: number, direction: 'in' | 'out', range: ZoomRange): number {
    return clampZoom(direction === 'in' ? zoom * ZOOM_FACTOR : zoom / ZOOM_FACTOR, range);
}

/** Whether a step that way changes anything: a button that would not is disabled. */
export function canStepZoom(zoom: number, direction: 'in' | 'out', range: ZoomRange): boolean {
    return direction === 'in' ? zoom < range.max - EPSILON : zoom > range.min + EPSILON;
}

/** The named zooms within the range, in percent, for the control's list. */
export function zoomChoices(range: ZoomRange, steps: readonly number[] = ZOOM_PERCENT_STEPS): number[] {
    return steps.filter((percent) => percent / 100 >= range.min - EPSILON && percent / 100 <= range.max + EPSILON);
}

/** A zoom in whole percent, as the control shows it. */
export function zoomPercent(zoom: number): number {
    return Math.round(zoom * 100);
}

/** Whether a named zoom within the range says this zoom; the control shows a custom value otherwise. */
export function isNamedZoom(zoom: number, range: ZoomRange, steps: readonly number[] = ZOOM_PERCENT_STEPS): boolean {
    return zoomChoices(range, steps).includes(zoomPercent(zoom));
}

/**
 * The zoom at which the content's width fills the room: NO floor, so a narrow pane still shows the whole page (a
 * floor would push the page off its own edge), but never past the range's top. 100% until both are laid out.
 */
export function fitZoom(roomPx: number, contentPx: number, range: ZoomRange): number {
    if (!(roomPx > 0) || !(contentPx > 0)) return 1;
    return Math.min(range.max, roomPx / contentPx);
}
