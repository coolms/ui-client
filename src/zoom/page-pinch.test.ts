import { describe, expect, it } from 'vitest';
import {
    drawPagePinch, followPagePinch, movePagePinch, scrollAfterPinch, startPagePinch, type PinchCame, type PinchDrawn, type PinchedPage, type TouchesSeen,
} from './page-pinch.js';

// A phone: the page's corner under the bars and a little in, fitted at 45%.
const PAGE: PinchedPage = { corner: { x: 16, y: 120 }, scale: 0.45, min: 0.25, max: 4 };

describe('a pinch on an editor\'s page', () => {
    it('scales by the fingers\' distance, and the point between them stays there', () => {
        const start = startPagePinch(PAGE, { x: 100, y: 300 }, { x: 200, y: 300 })!;
        const now = movePagePinch(start, { x: 50, y: 300 }, { x: 250, y: 300 });
        expect(now.came).toEqual({ factor: 2, scale: 0.9, held: { x: 134, y: 180 }, at: { x: 150, y: 300 } });
        const drawn = drawPagePinch(now);
        expect({ x: PAGE.corner.x + drawn.x + 134 * 2, y: PAGE.corner.y + drawn.y + 180 * 2 }).toEqual({ x: 150, y: 300 });
    });

    it('two fingers that move together carry the page and keep its scale', () => {
        const start = startPagePinch(PAGE, { x: 100, y: 300 }, { x: 200, y: 300 })!;
        expect(drawPagePinch(movePagePinch(start, { x: 110, y: 260 }, { x: 210, y: 260 }))).toEqual({ factor: 1, x: 10, y: -40 });
    });

    it('keeps the bounds; a page fitted below them never jumps up to them', () => {
        const start = startPagePinch(PAGE, { x: 100, y: 300 }, { x: 110, y: 300 })!;
        expect(movePagePinch(start, { x: 0, y: 300 }, { x: 400, y: 300 }).came.scale).toBe(4);
        expect(movePagePinch(start, { x: 100, y: 300 }, { x: 101, y: 300 }).came.scale).toBe(0.25);
        const small = startPagePinch({ ...PAGE, scale: 0.2 }, { x: 100, y: 300 }, { x: 200, y: 300 })!;
        expect(movePagePinch(small, { x: 140, y: 300 }, { x: 160, y: 300 }).came.scale).toBe(0.2);
    });

    it('two fingers on one point start nothing', () => {
        expect(startPagePinch(PAGE, { x: 5, y: 5 }, { x: 5, y: 5 })).toBeNull();
    });

    it('says how far to scroll once the page is laid out anew, wherever its corner is then', () => {
        const came: PinchCame = { factor: 2, scale: 0.9, held: { x: 134, y: 180 }, at: { x: 150, y: 300 } };
        const corner = { x: 32, y: 120 };
        const by = scrollAfterPinch(came, corner);
        expect({ x: corner.x - by.x + 134 * 2, y: corner.y - by.y + 180 * 2 }).toEqual({ x: 150, y: 300 });
    });
});

describe('the pinches followed in a box', () => {
    function box() {
        const heard = new Map<string, (e: never) => void>();
        const passive: boolean[] = [];
        const drawn: Array<PinchDrawn | null> = [];
        const came: PinchCame[] = [];
        let page: PinchedPage | null = PAGE;
        const stop = followPagePinch(
            {
                addEventListener: (type, fn, options) => { heard.set(type, fn); passive.push(options.passive); },
                removeEventListener: (type) => { heard.delete(type); },
            },
            { page: () => page, draw: (d) => drawn.push(d), came: (c) => came.push(c) },
        );
        const touch = (type: string, ...at: Array<[number, number]>): boolean => {
            let held = false;
            const event: TouchesSeen = { touches: at.map(([clientX, clientY]) => ({ clientX, clientY })), cancelable: true, preventDefault: () => { held = true; } };
            heard.get(type)?.(event as never);
            return held;
        };
        return { heard, passive, drawn, came, stop, touch, without: () => { page = null; } };
    }

    it('one finger is the box\'s own scroll: nothing is held, drawn or scaled', () => {
        const b = box();
        expect([b.touch('touchstart', [10, 10]), b.touch('touchmove', [10, 90]), b.touch('touchend')]).toEqual([false, false, false]);
        expect([b.drawn, b.came]).toEqual([[], []]);
    });

    it('two are the editor\'s from the first touch: drawn while they move, laid out once when one lifts', () => {
        const b = box();
        b.touch('touchstart', [100, 300]);
        expect(b.touch('touchstart', [100, 300], [200, 300])).toBe(true);
        expect(b.touch('touchmove', [75, 300], [225, 300])).toBe(true);
        expect(b.touch('touchmove', [50, 300], [250, 300])).toBe(true);
        expect(b.came).toEqual([]);
        b.touch('touchend', [50, 300]);
        expect(b.drawn.map((d) => d?.factor ?? null)).toEqual([1.5, 2, null]);
        expect(b.came.map((c) => c.scale)).toEqual([0.9]);
        // The finger left goes on as a scroll.
        expect(b.touch('touchmove', [50, 200])).toBe(false);
        b.touch('touchend');
        expect(b.came.length).toBe(1);
    });

    it('two fingers put down and lifted at once change nothing', () => {
        const b = box();
        b.touch('touchstart', [100, 300], [200, 300]);
        b.touch('touchend');
        expect([b.drawn, b.came]).toEqual([[null], []]);
    });

    it('a page not laid out yet is left alone, and the browser still does not zoom over it', () => {
        const b = box();
        b.without();
        expect(b.touch('touchstart', [100, 300], [200, 300])).toBe(true);
        b.touch('touchmove', [50, 300], [250, 300]);
        b.touch('touchend');
        expect([b.drawn, b.came]).toEqual([[], []]);
    });

    it('takes an element as it is typed: a listener of any event, or an object that hears one', () => {
        // The signatures of the DOM's EventTarget, which this package does not have the types of.
        interface Heard { readonly type: string }
        type Listener = ((event: Heard) => void) | { handleEvent(event: Heard): void };
        const types: string[] = [];
        const element = {
            addEventListener: (type: string, _heard: Listener | null, _options?: boolean | { passive?: boolean }): void => { types.push(type); },
            removeEventListener: (type: string, _heard: Listener | null, _options?: boolean | { capture?: boolean }): void => { types.push(`-${type}`); },
        };
        followPagePinch(element, { page: () => null, draw: () => undefined, came: () => undefined })();
        expect(types).toEqual(['touchstart', 'touchmove', 'touchend', 'touchcancel', '-touchstart', '-touchmove', '-touchend', '-touchcancel']);
    });

    it('hears nothing once stopped, and takes a drawn pinch off', () => {
        const b = box();
        expect(b.passive).toEqual([false, false, false, false]);
        b.touch('touchstart', [100, 300], [200, 300]);
        b.touch('touchmove', [50, 300], [250, 300]);
        b.stop();
        expect([b.heard.size, b.drawn.at(-1), b.came]).toEqual([0, null, []]);
    });
});
