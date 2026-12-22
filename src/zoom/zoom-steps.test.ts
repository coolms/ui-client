import { describe, expect, it } from 'vitest';
import { canStepZoom, clampZoom, fitZoom, isNamedZoom, stepZoom, ZOOM_FACTOR, zoomChoices, zoomPercent } from './zoom-steps.js';

// The Word editor's range and the spreadsheet's, as each editor offers them.
const WORD = { min: 0.25, max: 4 };
const SHEET = { min: 0.5, max: 2 };

describe('an editor\'s zoom control: steps, limits and the fit', () => {
    it('steps by a tenth up and down, as a ratio, and stops at the limits', () => {
        expect(stepZoom(1, 'in', WORD)).toBeCloseTo(1.1, 10);
        expect(stepZoom(1, 'out', WORD)).toBeCloseTo(1 / 1.1, 10);
        expect(stepZoom(1.9, 'in', SHEET)).toBe(2);
        expect(stepZoom(0.52, 'out', SHEET)).toBe(0.5);
        expect(ZOOM_FACTOR).toBe(1.1);
    });

    it('says when a step can go no further, so the button is disabled', () => {
        expect(canStepZoom(2, 'in', SHEET)).toBe(false);
        expect(canStepZoom(2, 'out', SHEET)).toBe(true);
        expect(canStepZoom(0.5, 'out', SHEET)).toBe(false);
        expect(canStepZoom(0.5000001, 'out', SHEET)).toBe(false);
    });

    it('keeps a chosen zoom within the range, and a value that is not a zoom at 100%', () => {
        expect(clampZoom(9, WORD)).toBe(4);
        expect(clampZoom(0.01, SHEET)).toBe(0.5);
        expect(clampZoom(Number.NaN, WORD)).toBe(1);
        expect(clampZoom(-1, WORD)).toBe(1);
    });

    it('offers the named zooms that fall within the range', () => {
        expect(zoomChoices(WORD)).toEqual([50, 75, 100, 125, 150, 200, 400]);
        expect(zoomChoices(SHEET)).toEqual([50, 75, 100, 125, 150, 200]);
        expect(zoomChoices({ min: 0.8, max: 1.3 })).toEqual([100, 125]);
    });

    it('names a zoom in whole percent, and knows whether a named step says it', () => {
        expect(zoomPercent(1.319)).toBe(132);
        expect(zoomPercent(0.995)).toBe(100);
        expect(isNamedZoom(1.25, WORD)).toBe(true);
        expect(isNamedZoom(1.319, WORD)).toBe(false);
    });

    it('fits the content\'s width to the room with no floor, so a narrow pane still shows the whole page', () => {
        // A4 at 96 dpi in a 600 px pane: 600 / 793.7.
        expect(fitZoom(600, 793.7, WORD)).toBeCloseTo(0.756, 3);
        expect(fitZoom(100, 793.7, WORD)).toBeCloseTo(0.126, 3);
        expect(fitZoom(9000, 793.7, WORD)).toBe(4);
        // Not laid out yet: 100%.
        expect(fitZoom(0, 793.7, WORD)).toBe(1);
        expect(fitZoom(600, 0, WORD)).toBe(1);
    });
});
