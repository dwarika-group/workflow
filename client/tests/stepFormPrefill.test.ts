import { describe, expect, it } from 'vitest';
import { getPrefilledValue, readFormPrefill } from 'features/chainlists/shared/utility/formPrefill';
import { resolveStepFormUrl } from 'features/chainlists/timeline/utility/formulaFields';
import { parseFormTarget } from 'features/chainlists/shared/utility/formTarget';

const origin = 'https://app.example';
const link = `${origin}/form/cproject123/cblueprint456`;

describe('prefilling application forms', () => {
    it('requires the project and blueprint in the form address', () => {
        expect(parseFormTarget(`${link}/?Name=Example`, origin)).toEqual({
            projectId: 'cproject123',
            blueprintId: 'cblueprint456',
        });
        expect(parseFormTarget(`${origin}/project/cproject123/form`, origin)).toBeNull();
    });

    it('resolves HEAD and STEP using the row and encodes each result separately', () => {
        const query = new URLSearchParams({
            'Item Name': 'HEAD("Item")',
            Quantity: 'STEP(2, "Quantity")',
            Source: 'STEP("Source")',
            Missing: 'STEP(3, "Missing")',
            Literal: 'A + B & C',
        });
        const resolved = resolveStepFormUrl(
            `${link}?${query}`,
            [{ type: 'text', label: 'Item', data: 'Wood & Steel #2' }],
            new Map([
                [2, [{ type: 'number', label: 'Quantity', data: '12' }]],
                [4, [{ type: 'text', label: 'Source', data: 'Forwarded item' }]],
            ]),
            4,
        );

        expect(parseFormTarget(resolved.href, origin)).toEqual({
            projectId: 'cproject123',
            blueprintId: 'cblueprint456',
        });
        expect(resolved.search).toContain('Wood+%26+Steel+%232');
        expect(readFormPrefill(resolved.search)).toEqual(
            new Map([
                ['Item Name', 'Wood & Steel #2'],
                ['Quantity', '12'],
                ['Source', 'Forwarded item'],
                ['Literal', 'A + B & C'],
            ]),
        );
    });

    it('prefills matching scalar labels only and uses the field validation', () => {
        const params = readFormPrefill('?Name=Wood+%26+Steel&Quantity=not-a-number&Files=%2Fsome-file');
        expect(getPrefilledValue({ type: 'text', label: 'Name' }, params)).toBe('Wood & Steel');
        expect(getPrefilledValue({ type: 'number', label: 'Quantity' }, params)).toBeUndefined();
        expect(getPrefilledValue({ type: 'photos', label: 'Files' }, params)).toBeUndefined();
        expect(getPrefilledValue({ type: 'text', label: 'name' }, params)).toBeUndefined();
    });
});
