import { describe, it, expect } from 'vitest';
import { COUNTRY_CHIP_MAX_CHARS, countryChip } from 'features/attendance/devices/series/Device/DeviceItem.model';

describe('device country chip', () => {
    it('shows names of up to 10 characters in full, without a tooltip', () => {
        expect(countryChip('India')).toEqual({ label: 'India' });
        expect(countryChip('Bangladesh')).toEqual({ label: 'Bangladesh' });
    });

    it('cuts longer names at 10 characters with an ellipsis and keeps the full name for hover', () => {
        expect(COUNTRY_CHIP_MAX_CHARS).toBe(10);
        expect(countryChip('Saint Vincent and the Grenadines')).toEqual({
            label: 'Saint Vinc…',
            tooltip: 'Saint Vincent and the Grenadines',
        });
        expect(countryChip('Papua New Guinea')).toEqual({ label: 'Papua New…', tooltip: 'Papua New Guinea' });
    });
});
