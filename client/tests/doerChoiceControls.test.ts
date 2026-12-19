import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DoerChoiceControls } from 'features/chainlists/shared/series/DoerChoiceControls';

vi.mock('@mui/material', () => ({
    Box: ({ children }: { children: ReactNode }) => createElement('div', null, children),
}));
vi.mock('@mui/icons-material/GroupAddTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/SkipNextTwoTone', () => ({ default: () => null }));
vi.mock('providers/EmployeeProvider', () => ({
    useEmployeeContext: () => ({ getEmployeeById: () => ({ id: 'assigned-doer', name: 'Assigned Doer' }) }),
}));
vi.mock('components', () => ({
    ConfirmDialog: () => null,
    DialogInstances: () => null,
    useDialog: () => ({ instances: [], open: () => '', close: () => {}, update: () => {} }),
    EmployeePicker: ({ emptyValueLabel, disabled }: { emptyValueLabel?: string; disabled: boolean }) =>
        createElement('input', { placeholder: emptyValueLabel, disabled }),
    OptionPicker: ({ value, disabled }: { value: string; disabled: boolean }) =>
        createElement('input', { defaultValue: value, disabled }),
    TooltipButton: ({ label, disabled }: { label: string; disabled: boolean }) =>
        createElement('button', { disabled }, label),
}));

describe('Choose Doer controls', () => {
    it('keeps Everyone and Skip available after assigning a specific doer', () => {
        const html = renderToStaticMarkup(
            createElement(DoerChoiceControls, {
                assigned: true,
                chosenDoerId: 'assigned-doer',
                doerIds: ['assigned-doer'],
                onChoose: vi.fn(),
            }),
        );
        expect(html).toContain('<button>Everyone</button>');
        expect(html).toContain('<button>Skip</button>');
    });

    it('shows Everyone in the editable picker and disables the Everyone button when assigned to all doers', () => {
        const html = renderToStaticMarkup(
            createElement(DoerChoiceControls, {
                assigned: true,
                chosenDoerId: null,
                doerIds: ['assigned-doer'],
                onChoose: vi.fn(),
            }),
        );

        expect(html).toContain('<input placeholder="Everyone"/>');
        expect(html).toContain('<button disabled="">Everyone</button>');
        expect(html).toContain('<button>Skip</button>');
    });

    it('renders Everyone as the disabled field value while the assignment is pending', () => {
        const html = renderToStaticMarkup(
            createElement(DoerChoiceControls, {
                assigned: true,
                chosenDoerId: null,
                disabled: true,
                doerIds: ['assigned-doer'],
                onChoose: vi.fn(),
            }),
        );

        expect(html).toContain('<input disabled="" value="Everyone"/>');
        expect(html.match(/<button disabled="">/g)).toHaveLength(2);
    });

    it('keeps pending or read-only actions disabled', () => {
        for (const restriction of [{ disabled: true }, { readOnly: true }]) {
            const html = renderToStaticMarkup(
                createElement(DoerChoiceControls, {
                    assigned: true,
                    chosenDoerId: 'assigned-doer',
                    doerIds: ['assigned-doer'],
                    onChoose: vi.fn(),
                    ...restriction,
                }),
            );
            expect(html.match(/<button disabled="">/g)).toHaveLength(2);
        }
    });
});
