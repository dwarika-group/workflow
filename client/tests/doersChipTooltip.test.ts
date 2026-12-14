import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DoersChip } from 'components/DoersChip/DoersChip';

vi.mock('providers/AuthProvider', () => ({ useAuthContext: () => ({ user: { id: 'self' } }) }));
vi.mock('hooks/useProtectedFile', () => ({ useProtectedFile: (path?: string) => path }));
vi.mock('components/EmployeeAvatar/EmployeeAvatar', () => ({
    EmployeeAvatar: ({ employeeId, src }: { employeeId: string; src?: string }) =>
        createElement('span', { 'data-employee-avatar': employeeId, 'data-src': src }),
}));
vi.mock('@mui/material', () => ({
    Box: ({ component = 'div', children }: { component?: string; children?: ReactNode }) =>
        createElement(component, null, children),
    Chip: ({ label }: { label: string }) => createElement('span', null, label),
    Typography: ({ children }: { children?: ReactNode }) => createElement('span', null, children),
    Tooltip: ({ title, children }: { title?: ReactNode; children?: ReactNode }) =>
        createElement('div', null, children, createElement('aside', null, title)),
}));

describe('doer hover details', () => {
    it('shows every full name, designation and live employee avatar in a vertical list', () => {
        const html = renderToStaticMarkup(
            createElement(DoersChip, {
                doers: [
                    { id: 'other', name: 'Other Full Name', designation: 'Engineer', avatar_url: '/other.webp' },
                    { id: 'self', name: 'My Full Name', designation: 'Manager', avatar_url: '/self.webp' },
                ],
            }),
        );
        expect(html).toContain('My + 1 other');
        expect(html).toContain('<ul><li>');
        expect(html).toContain('Other Full Name');
        expect(html).toContain('Engineer');
        expect(html).toContain('My Full Name');
        expect(html).toContain('Manager');
        expect(html).toContain('data-employee-avatar="other" data-src="/other.webp"');
        expect(html).toContain('data-employee-avatar="self" data-src="/self.webp"');
    });

    it('also shows full details for a single doer and uses a fallback for missing designation', () => {
        const html = renderToStaticMarkup(
            createElement(DoersChip, { doers: [{ id: 'one', name: 'Single Full Name' }] }),
        );
        expect(html).toContain('Single Full Name');
        expect(html).toContain('data-employee-avatar="one"');
        expect(html).toContain('—');
    });

    it('uses the shared 25-character limit for both lines', () => {
        const html = renderToStaticMarkup(
            createElement(DoersChip, {
                doers: [
                    {
                        id: 'long',
                        name: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
                        designation: 'abcdefghijklmnopqrstuvwxyz',
                    },
                ],
            }),
        );
        expect(html).toContain('ABCDEFGHIJKLMNOPQRSTUVWX…');
        expect(html).toContain('abcdefghijklmnopqrstuvwx…');
        expect(html).not.toContain('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
        expect(html).not.toContain('abcdefghijklmnopqrstuvwxyz');
    });

    it('renders nothing when there are no doers', () => {
        expect(renderToStaticMarkup(createElement(DoersChip, { doers: [] }))).toBe('');
    });
});
