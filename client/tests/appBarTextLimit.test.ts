import { describe, it, expect, vi } from 'vitest';
import { shortenAppBarText } from 'providers/LayoutProvider/LayoutProvider.model';

vi.mock('@mui/icons-material/LogoutTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/StickyNote2TwoTone', () => ({ default: () => null }));

describe('app bar text limit', () => {
    it('keeps text of up to 12 characters as it is', () => {
        expect(shortenAppBarText('Real Estate')).toBe('Real Estate');
        expect(shortenAppBarText('Arghadip Das')).toBe('Arghadip Das');
    });

    it('cuts longer text to 12 characters and adds an ellipsis', () => {
        expect(shortenAppBarText('[Local] Dwarika Group')).toBe('[Local] Dwar…');
        expect(shortenAppBarText('Software Engineer')).toBe('Software Eng…');
    });

    it('does not leave a space before the ellipsis', () => {
        expect(shortenAppBarText('Information Technology')).toBe('Information…');
    });

    it('shows nothing for a missing value', () => {
        expect(shortenAppBarText(undefined)).toBe('');
        expect(shortenAppBarText('')).toBe('');
    });
});
