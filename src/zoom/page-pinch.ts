/**
 * Two fingers on an editor's page, which is laid out anew for each scale: while they move the page is only scaled as
 * drawn (a CSS transform, so the gesture never waits for a layout), and once they lift it is laid out at the scale
 * reached. Only the page is scaled: the bars around it are outside the box, and the browser's own zoom of the whole page
 * stays as it is everywhere else. A document, a PDF and a spreadsheet's grid share it; each says where its page is and how
 * it takes a scale.
 *
 * All points are the window's (`clientX`, `clientY`).
 */
import type { Point } from './zoom.js';

/** The page as the fingers meet it: its top-left corner in the window, its scale, and the scales it may take. */
export interface PinchedPage {
    readonly corner: Point;
    readonly scale: number;
    readonly min: number;
    readonly max: number;
}

/** What to draw while the fingers move, from the page's top-left corner: `translate(x, y) scale(factor)`, origin 0 0. */
export interface PinchDrawn {
    readonly factor: number;
    readonly x: number;
    readonly y: number;
}

/**
 * What the fingers came to: the new scale; the point of the page held between them, from its corner as it was before; and
 * where in the window that point belongs now.
 */
export interface PinchCame {
    readonly factor: number;
    readonly scale: number;
    readonly held: Point;
    readonly at: Point;
}

/** A pinch under way. */
export interface PagePinch {
    readonly page: PinchedPage;
    readonly spread: number;
    readonly held: Point;
    readonly came: PinchCame;
}

const between = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const spreadOf = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Two fingers put on the page; null where they say no distance, so nothing could be scaled by it. */
export function startPagePinch(page: PinchedPage, a: Point, b: Point): PagePinch | null {
    const spread = spreadOf(a, b);
    if (!(spread > 0) || !(page.scale > 0)) return null;
    const at = between(a, b);
    const held = { x: at.x - page.corner.x, y: at.y - page.corner.y };
    return { page, spread, held, came: { factor: 1, scale: page.scale, held, at } };
}

/** The fingers moved: the scale follows their distance between the page's bounds, and the held point their middle. */
export function movePagePinch(pinch: PagePinch, a: Point, b: Point): PagePinch {
    const { page, spread, held } = pinch;
    // A page already outside its bounds (fitted to a narrow screen) keeps its scale as the bound on that side.
    const min = Math.min(page.min, page.scale);
    const max = Math.max(page.max, page.scale);
    const scale = Math.min(max, Math.max(min, page.scale * (spreadOf(a, b) / spread)));
    return { ...pinch, came: { factor: scale / page.scale, scale, held, at: between(a, b) } };
}

/** The transform that shows the pinch as it stands. */
export function drawPagePinch(pinch: PagePinch): PinchDrawn {
    const { factor, held, at } = pinch.came;
    return { factor, x: at.x - pinch.page.corner.x - held.x * factor, y: at.y - pinch.page.corner.y - held.y * factor };
}

/**
 * How far to scroll the box once the page is laid out at its new scale, `corner` being where its corner is then: the held
 * point comes back between the fingers, as far as the box can scroll.
 */
export function scrollAfterPinch(came: PinchCame, corner: Point): Point {
    return { x: corner.x + came.held.x * came.factor - came.at.x, y: corner.y + came.held.y * came.factor - came.at.y };
}

/** A touch event, as far as a pinch reads it. */
export interface TouchesSeen {
    readonly touches: ArrayLike<{ readonly clientX: number; readonly clientY: number }>;
    readonly cancelable?: boolean;
    preventDefault(): void;
}

/** The box a pinch is followed in: an element. */
export interface PinchBox {
    addEventListener(type: string, heard: (event: never) => void, options: { readonly passive: boolean }): void;
    removeEventListener(type: string, heard: (event: never) => void): void;
}

/** An editor, to the gesture. */
export interface PinchHost {
    /** The page as it is now; null where none can be scaled (not laid out yet). */
    page(): PinchedPage | null;
    /** Draws the page scaled so; null takes the transform off. */
    draw(drawn: PinchDrawn | null): void;
    /** Lays the page out at the scale reached, then scrolls by {@link scrollAfterPinch}. The transform is off already. */
    came(came: PinchCame): void;
}

/**
 * Follows the pinches in a box until the function it returns is called. The box needs `touch-action: pan-x pan-y`: one
 * finger scrolls it as ever, and two are the editor's. While two are down the box's own scroll is held, so a browser
 * never takes the gesture over half way.
 */
export function followPagePinch(box: PinchBox, host: PinchHost): () => void {
    let pinch: PagePinch | null = null;
    const fingers = (e: TouchesSeen): [Point, Point] | null => (e.touches.length === 2
        ? [{ x: e.touches[0].clientX, y: e.touches[0].clientY }, { x: e.touches[1].clientX, y: e.touches[1].clientY }]
        : null);
    const finish = (): void => {
        if (pinch === null) return;
        const { came, held, page } = pinch;
        const moved = came.factor !== 1 || came.at.x !== page.corner.x + held.x || came.at.y !== page.corner.y + held.y;
        pinch = null;
        host.draw(null);
        // Fingers put down and lifted where they were changed nothing.
        if (moved) host.came(came);
    };
    const follow = (e: TouchesSeen): void => {
        const two = fingers(e);
        if (two === null) return;
        if (e.cancelable !== false) e.preventDefault();
        if (pinch === null) {
            const page = host.page();
            pinch = page === null ? null : startPagePinch(page, ...two);
            return;
        }
        pinch = movePagePinch(pinch, ...two);
        host.draw(drawPagePinch(pinch));
    };
    // A third finger, or one lifted, ends the pinch where it stands.
    const changed = (e: TouchesSeen): void => {
        if (fingers(e) === null) finish();
        else if (pinch === null) follow(e);
    };
    const heard: ReadonlyArray<readonly [string, (e: TouchesSeen) => void]> = [
        ['touchstart', changed], ['touchmove', follow], ['touchend', changed], ['touchcancel', changed],
    ];
    for (const [type, fn] of heard) box.addEventListener(type, fn as (event: never) => void, { passive: false });
    return () => {
        for (const [type, fn] of heard) box.removeEventListener(type, fn as (event: never) => void);
        if (pinch !== null) host.draw(null);
        pinch = null;
    };
}
