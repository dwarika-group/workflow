import { describe, expect, it } from 'vitest';
import { markerColorOf, markerItems } from 'features/storage/record/Main/StorageItemRecord.model';
import { STEP_COLOR_OPTIONS, stepColorLabel } from 'utils/stepColors';

describe('storage marker menu', () => {
    it('offers Default and every step colour with its swatch', () => {
        const items = markerItems(null);
        expect(items).toHaveLength(STEP_COLOR_OPTIONS.length + 1);
        expect(items[0]).toMatchObject({ label: 'Default', swatch: 'primary.main', selected: true });
        expect(items[20]).toMatchObject({ label: 'C-20', swatch: STEP_COLOR_OPTIONS[19]!.value, selected: false });
    });

    it('marks the current colour', () => {
        const color = STEP_COLOR_OPTIONS[4]!.value;
        expect(
            markerItems(color)
                .filter((item) => item.selected)
                .map((item) => item.label),
        ).toEqual(['C-5']);
    });

    it('reads the picked colour back, with Default as no marker', () => {
        const [first, second] = markerItems(null);
        expect(markerColorOf(first!.id)).toBeNull();
        expect(markerColorOf(second!.id)).toBe(STEP_COLOR_OPTIONS[0]!.value);
        expect(markerColorOf('rename')).toBeUndefined();
    });

    it('names the marker by its full code for the avatar tooltip', () => {
        expect(stepColorLabel(STEP_COLOR_OPTIONS[99]!.value)).toBe('C-100');
        expect(stepColorLabel(STEP_COLOR_OPTIONS[99]!.value.toLowerCase())).toBe('C-100');
        expect(stepColorLabel(null)).toBeUndefined();
    });
});
