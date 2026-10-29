import { describe, it, expect, vi } from 'vitest';
import { shortenAppBarText } from 'providers/LayoutProvider/LayoutProvider.model';

vi.mock('@mui/icons-material/LogoutTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/StickyNote2TwoTone', () => ({ default: () => null }));

describe('app bar text limit', () => {
    it('keeps text of up to 13 characters as it is', () => {
        expect(shortenAppBarText('Real Estate')).toBe('Real Estate');
        expect(shortenAppBarText('Arghadip Das')).toBe('Arghadip Das');
        expect(shortenAppBarText('Customer Care')).toBe('Customer Care');
    });

    it('cuts longer text to 13 characters and adds an ellipsis', () => {
        expect(shortenAppBarText('[Local] Dwarika Group')).toBe('[Local] Dwari…');
        expect(shortenAppBarText('Software Engineer')).toBe('Software Engi…');
    });

    it('does not leave a space before the ellipsis', () => {
        expect(shortenAppBarText('Construction Manager')).toBe('Construction…');
    });

    it('shows nothing for a missing value', () => {
        expect(shortenAppBarText(undefined)).toBe('');
        expect(shortenAppBarText('')).toBe('');
    });
});
