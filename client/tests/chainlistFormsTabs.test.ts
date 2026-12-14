import { describe, expect, it } from 'vitest';
import { buildTabs } from 'features/chainlists/layout/Main/ChainlistsLayout.model';

describe('Chainlists tabs', () => {
    it('shows only Workspace and Forms on phones', () => {
        const tabs = buildTabs(0, false);
        expect(tabs.map(({ label }) => label)).toEqual(['Workspace', 'Forms']);
    });

    it('shows Forms beside Workspace and Timeline on desktop', () => {
        const tabs = buildTabs(1, true);
        expect(tabs.slice(0, 3).map(({ label }) => label)).toEqual(['Workspace', 'Forms', 'Timeline']);
    });
});
