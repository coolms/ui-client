import { describe, expect, it } from 'vitest';
import { doubleTap, fitScale, isZoomed, openZoom, pan, pinch, resize, transform, zoomTo, type ZoomState } from './zoom.js';

// A phone's box and an A4 page at 96 dpi: fit-to-width is 400 / 800 = 0.5.
const BOX = { width: 400, height: 700 };
const PAGE = { width: 800, height: 1131 };
// A small picture: at fit-to-width (scale 2) it is still shorter than its box.
const WIDE_BOX = { width: 1000, height: 800 };
const SMALL = { width: 500, height: 300 };

const under = (state: ZoomState, at: { x: number; y: number }) => ({ x: (at.x - state.x) / state.scale, y: (at.y - state.y) / state.scale });

describe('the zoom of a viewer\'s content', () => {
    it('opens at fit-to-width: a page shorter than the box centred in it, a taller one with its top in view', () => {
        const z = openZoom(BOX, PAGE);
        expect(fitScale(z)).toBe(0.5);
        // 565.5 tall in a 700 box: centred.
        expect(transform(z)).toEqual({ scale: 0.5, x: 0, y: (700 - 565.5) / 2 });
        expect(isZoomed(z)).toBe(false);
        const long = openZoom(BOX, { width: 800, height: 4000 });
        expect(transform(long)).toEqual({ scale: 0.5, x: 0, y: 0 });
    });

    it('a pinch scales about the point between the fingers, which stays under them', () => {
        const at = { x: 200, y: 300 };
        const before = under(openZoom(BOX, PAGE), at);
        const z = pinch(openZoom(BOX, PAGE), 2, at);
        expect(z.scale).toBe(1);
        expect(under(z, at)).toEqual(before);
        expect(isZoomed(z)).toBe(true);
    });

    it('never shrinks below fit-to-width, nor grows past the largest', () => {
        expect(pinch(openZoom(BOX, PAGE), 0.2, { x: 0, y: 0 }).scale).toBe(0.5);
        expect(pinch(openZoom(BOX, PAGE), 100, { x: 0, y: 0 }).scale).toBe(2);
    });

    it('a pan moves the content but never past its edges', () => {
        const z = pinch(openZoom(BOX, PAGE), 2, { x: 200, y: 350 });
        const far = pan(z, 10_000, 10_000);
        expect([far.x, far.y]).toEqual([0, 0]);
        const other = pan(z, -10_000, -10_000);
        expect([other.x, other.y]).toEqual([400 - 800, 700 - 1131]);
    });

    it('a double tap at fit zooms in at the tapped point, and again goes back to fit', () => {
        const at = { x: 100, y: 200 };
        const fit = openZoom(BOX, PAGE);
        const zoomed = doubleTap(fit, at);
        expect(zoomed.scale).toBe(1);
        expect(under(zoomed, at)).toEqual(under(fit, at));
        const back = doubleTap(zoomed, at);
        expect(back.scale).toBe(0.5);
        expect(isZoomed(back)).toBe(false);
    });

    it('a double tap at an edge keeps the tapped point under the finger as far as the bounds allow', () => {
        // At the box's top-left corner the point stays put; at the right edge the content cannot leave its box.
        const corner = doubleTap(openZoom(BOX, PAGE), { x: 0, y: 0 });
        expect([corner.x, corner.y]).toEqual([0, 0]);
        const edge = doubleTap(openZoom(BOX, PAGE), { x: 400, y: 0 });
        expect(edge.x).toBe(400 - 800);
        expect(under(edge, { x: 400, y: 0 }).x).toBe(800);
    });

    it('content smaller than the box sits centred, never pinned to a corner', () => {
        const z = openZoom(WIDE_BOX, SMALL);
        // Fit-to-width scales it to 2: 1000 by 600 in a 1000 by 800 box, centred top to bottom.
        expect(transform(z)).toEqual({ scale: 2, x: 0, y: 100 });
        const panned = pan(z, 50, 50);
        expect([panned.x, panned.y]).toEqual([0, 100]);
    });

    it('a resize while zoomed keeps the content point at the box\'s centre, and the zoom as a multiple of fit', () => {
        const z = pan(pinch(openZoom(BOX, PAGE), 2, { x: 200, y: 350 }), -50, -120);
        const centreBefore = under(z, { x: 200, y: 350 });
        const turned = resize(z, { width: 700, height: 400 });
        expect(turned.scale / fitScale(turned)).toBeCloseTo(z.scale / fitScale(z));
        expect(under(turned, { x: 350, y: 200 }).x).toBeCloseTo(centreBefore.x);
        expect(under(turned, { x: 350, y: 200 }).y).toBeCloseTo(centreBefore.y);
    });

    it('has no rotation: what it hands a host is a scale and a move', () => {
        expect(Object.keys(transform(openZoom(BOX, PAGE))).sort()).toEqual(['scale', 'x', 'y']);
    });

    it('a box not yet laid out (width 0) holds scale 1 at the corner, and gestures change nothing, never NaN', () => {
        const z = openZoom({ width: 0, height: 0 }, PAGE);
        expect(transform(z)).toEqual({ scale: 1, x: 0, y: 0 });
        expect(pinch(z, 2, { x: 10, y: 10 })).toEqual(z);
        expect(doubleTap(z, { x: 10, y: 10 })).toEqual(z);
        expect(transform(pan(z, 30, 30))).toEqual({ scale: 1, x: 0, y: 0 });
    });

    it('a resize from a box not yet laid out opens at fit-to-width of the real box', () => {
        const z = resize(openZoom({ width: 0, height: 0 }, PAGE), BOX);
        expect(transform(z)).toEqual(transform(openZoom(BOX, PAGE)));
        expect(Number.isNaN(z.scale) || Number.isNaN(z.x) || Number.isNaN(z.y)).toBe(false);
    });

    it('never takes a largest scale below fit-to-width', () => {
        expect(openZoom(BOX, PAGE, 0.5).maxZoom).toBe(1);
        expect(pinch(openZoom(BOX, PAGE, 0.5), 3, { x: 0, y: 0 }).scale).toBe(0.5);
    });

    describe('a picture, seen whole', () => {
        // A tall photo larger than the box both ways: whole is 700 / 3000, below fit-to-width (400 / 1000).
        const PHOTO = { width: 1000, height: 3000 };

        it('opens with all of it in the box, centred, and never below that', () => {
            const z = openZoom(BOX, PHOTO, 4, 'whole');
            expect(z.scale).toBeCloseTo(700 / 3000);
            expect(z.y).toBeCloseTo(0);
            expect(z.x).toBeCloseTo((400 - 1000 * (700 / 3000)) / 2);
            expect(isZoomed(z)).toBe(false);
            expect(pinch(z, 0.5, { x: 200, y: 350 }).scale).toBeCloseTo(700 / 3000);
        });

        it('is never enlarged past its own size to fit, and goes to four times that size at most', () => {
            const icon = openZoom(WIDE_BOX, SMALL, 4, 'whole');
            expect(icon.scale).toBe(1);
            expect(icon.x).toBe(250);
            expect(icon.y).toBe(250);
            // A large photo shown smaller still zooms to four times its own size.
            const photo = openZoom(BOX, PHOTO, 4, 'whole');
            expect(pinch(photo, 1000, { x: 0, y: 0 }).scale).toBe(4);
        });

        it('a double tap goes to its own size where that is past twice the fit, and back', () => {
            const z = openZoom(BOX, PHOTO, 4, 'whole');
            const tapped = doubleTap(z, { x: 200, y: 350 });
            expect(tapped.scale).toBe(1);
            expect(doubleTap(tapped, { x: 200, y: 350 }).scale).toBeCloseTo(700 / 3000);
        });

        it('keeps its fit across a resize', () => {
            const z = resize(openZoom({ width: 0, height: 0 }, PHOTO, 4, 'whole'), BOX);
            expect(z.fit).toBe('whole');
            expect(z.scale).toBeCloseTo(700 / 3000);
        });
    });

    it('a page keeps fit-to-width when no fit is given', () => {
        expect(openZoom(BOX, PAGE).fit).toBe('width');
        expect(fitScale({ box: BOX, content: PAGE })).toBe(0.5);
    });

    it('a host\'s zoom step sets the scale about the box\'s centre, within the fit and the largest', () => {
        const z = openZoom(BOX, PAGE);
        const centre = { x: 200, y: 350 };
        const before = under(z, centre);
        const stepped = zoomTo(z, 1);
        expect(stepped.scale).toBe(1);
        expect(under(stepped, centre).x).toBeCloseTo(before.x);
        expect(under(stepped, centre).y).toBeCloseTo(before.y);
        expect(zoomTo(z, 0.1).scale).toBe(0.5);
        expect(zoomTo(z, 100).scale).toBe(2);
        expect(zoomTo(z, 0)).toBe(z);
        const at = { x: 0, y: 0 };
        expect(under(zoomTo(z, 1, at), at).x).toBeCloseTo(under(z, at).x);
    });
});
