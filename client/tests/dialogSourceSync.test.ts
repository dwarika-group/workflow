import { describe, expect, it, vi } from 'vitest';
import { CHANGED_ELSEWHERE_MESSAGE, createSourceTracker } from 'components/Dialog/ContentDialog/ContentDialog.model';
import { stableStringify } from 'utils/stableStringify';
import {
    isFormSettingEdited,
    rebaseFormSetting,
} from 'features/chainlists/shared/dialog/FormSettings/FormSettingsDialog.model';

const clean = () => false;
const dirty = () => true;

describe('stableStringify', () => {
    it('ignores key order at every depth', () => {
        expect(stableStringify({ a: 1, b: { c: 2, d: 3 } })).toBe(stableStringify({ b: { d: 3, c: 2 }, a: 1 }));
    });

    it('keeps array order significant', () => {
        expect(stableStringify([1, 2])).not.toBe(stableStringify([2, 1]));
    });

    it('tells different values apart', () => {
        expect(stableStringify({ a: 1 })).not.toBe(stableStringify({ a: 2 }));
        expect(stableStringify(null)).not.toBe(stableStringify({}));
    });
});

describe('dialog source tracker', () => {
    it('says the wording the user asked for when changes were kept', () => {
        expect(CHANGED_ELSEWHERE_MESSAGE).toBe('Changes were made from another device.');
    });

    it('reports nothing for an equal value, even rebuilt with another key order', () => {
        const tracker = createSourceTracker({ name: 'a', on: true });
        expect(tracker.observe({ on: true, name: 'a' }, true, clean)).toEqual({ kind: 'none' });
    });

    it('asks a clean open dialog to refresh, handing back the value it replaced', () => {
        const before = { on: false };
        const tracker = createSourceTracker(before);
        expect(tracker.observe({ on: true }, true, clean)).toEqual({ kind: 'refresh', previous: before });
    });

    it('reports a conflict instead when the open dialog has unsaved edits', () => {
        const before = { on: false };
        const tracker = createSourceTracker(before);
        expect(tracker.observe({ on: true }, true, dirty)).toEqual({ kind: 'conflict', previous: before });
    });

    it('follows changes made while the dialog is closed without reporting them', () => {
        const tracker = createSourceTracker({ on: false });
        expect(tracker.observe({ on: true }, false, dirty)).toEqual({ kind: 'none' });
        expect(tracker.observe({ on: true }, true, dirty)).toEqual({ kind: 'none' });
    });

    it('compares each change with the latest value it saw', () => {
        const first = { n: 1 };
        const second = { n: 2 };
        const tracker = createSourceTracker(first);
        tracker.observe(second, true, clean);
        expect(tracker.observe({ n: 3 }, true, clean)).toEqual({ kind: 'refresh', previous: second });
    });

    it('only checks for unsaved edits when something really changed while open', () => {
        const isDirty = vi.fn(() => false);
        const tracker = createSourceTracker({ n: 1 });
        tracker.observe({ n: 1 }, true, isDirty);
        tracker.observe({ n: 2 }, false, isDirty);
        expect(isDirty).not.toHaveBeenCalled();
        tracker.observe({ n: 3 }, true, isDirty);
        expect(isDirty).toHaveBeenCalledTimes(1);
    });

    it('treats a reset as the new baseline', () => {
        const tracker = createSourceTracker({ n: 1 });
        tracker.reset({ n: 5 });
        expect(tracker.observe({ n: 5 }, true, clean)).toEqual({ kind: 'none' });
        expect(tracker.observe({ n: 6 }, true, clean)).toMatchObject({ kind: 'refresh', previous: { n: 5 } });
    });
});

describe('form setting rebase', () => {
    const off = { setting_internal_form_enabled: false, setting_external_form_enabled: false };

    it('takes the other device change when nothing was edited here', () => {
        const incoming = { setting_internal_form_enabled: true, setting_external_form_enabled: false };
        expect(rebaseFormSetting(off, off, incoming)).toEqual(incoming);
    });

    it('keeps the toggle edited here and takes the one changed elsewhere', () => {
        const draft = { setting_internal_form_enabled: false, setting_external_form_enabled: true };
        const incoming = { setting_internal_form_enabled: true, setting_external_form_enabled: false };
        expect(rebaseFormSetting(draft, off, incoming)).toEqual({
            setting_internal_form_enabled: true,
            setting_external_form_enabled: true,
        });
    });

    it('keeps the edit when both sides changed the same toggle', () => {
        const draft = { setting_internal_form_enabled: true, setting_external_form_enabled: false };
        const incoming = { setting_internal_form_enabled: false, setting_external_form_enabled: false };
        const previous = { setting_internal_form_enabled: false, setting_external_form_enabled: true };
        expect(rebaseFormSetting(draft, previous, incoming).setting_internal_form_enabled).toBe(true);
    });

    it('knows whether the draft differs from its baseline', () => {
        expect(isFormSettingEdited(off, off)).toBe(false);
        expect(isFormSettingEdited({ ...off, setting_external_form_enabled: true }, off)).toBe(true);
        expect(isFormSettingEdited({ ...off, setting_internal_form_enabled: true }, off)).toBe(true);
    });
});
