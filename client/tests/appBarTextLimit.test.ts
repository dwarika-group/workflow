import { describe, it, expect, vi } from 'vitest';
import { shortenAppBarTitle, shortenAppBarSubtitle } from 'providers/LayoutProvider/LayoutProvider.model';

vi.mock('@mui/icons-material/LogoutTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/StickyNote2TwoTone', () => ({ default: () => null }));

describe('app bar text limit', () => {
    it('keeps a main text of up to 15 characters as it is', () => {
        expect(shortenAppBarTitle('Dwarika Group')).toBe('Dwarika Group');
        expect(shortenAppBarTitle('Engineering Lab')).toBe('Engineering Lab');
    });

    it('cuts a longer main text to 15 characters and adds an ellipsis', () => {
        expect(shortenAppBarTitle('[Local] Dwarika Group')).toBe('[Local] Dwarika…');
        expect(shortenAppBarTitle('Mohammed Wasim Akram')).toBe('Mohammed Wasim…');
    });

    it('keeps a subtext of up to 18 characters as it is', () => {
        expect(shortenAppBarSubtitle('Real Estate')).toBe('Real Estate');
        expect(shortenAppBarSubtitle('Software Engineer')).toBe('Software Engineer');
    });

    it('cuts a longer subtext to 18 characters and adds an ellipsis', () => {
        expect(shortenAppBarSubtitle('Senior Software Engineer')).toBe('Senior Software En…');
    });

    it('does not leave a space before the ellipsis', () => {
        expect(shortenAppBarTitle('EngineeringLab Team')).toBe('EngineeringLab…');
        expect(shortenAppBarSubtitle('Assistant Manager Sales')).toBe('Assistant Manager…');
    });

    it('shows nothing for a missing value', () => {
        expect(shortenAppBarTitle(undefined)).toBe('');
        expect(shortenAppBarSubtitle(undefined)).toBe('');
    });
});
