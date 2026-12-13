import { describe, expect, it } from 'vitest';
import { buildTabs } from 'features/chainlists/layout/Main/ChainlistsLayout.model';

describe('Chainlists tabs', () => {
    it('shows Forms next to Workspace and disables Timeline on phones', () => {
        const tabs = buildTabs(0, false, true);
        expect(tabs.map(({ label }) => label)).toEqual(['Workspace', 'Forms', 'Timeline']);
        expect(tabs[2]).toMatchObject({ id: 'TIMELINE', disabled: true });
    });

    it('keeps Forms out of the desktop navigation', () => {
        const tabs = buildTabs(1, true, false);
        expect(tabs.map(({ id }) => id)).not.toContain('FORMS');
    });
});
