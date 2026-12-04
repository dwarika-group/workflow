import { parseStepFormTarget } from 'features/chainlists/shared/utility/formTarget';

export const MAX_STEP_FORM_LINKS = 10;
export const STEP_FORM_LABEL_MAX_CHARS = 25;
export const STEP_FORM_URL_MAX_CHARS = 300;

export function validateStepFormLinks(links: unknown): boolean {
    if (links == null) return true;
    if (!Array.isArray(links) || links.length < 1 || links.length > MAX_STEP_FORM_LINKS) return false;
    const labels = new Set<string>();
    for (const link of links) {
        if (!link || typeof link.label !== 'string' || typeof link.form !== 'string') return false;
        const label = link.label.trim();
        const form = link.form.trim();
        if (!label || label.length > STEP_FORM_LABEL_MAX_CHARS || labels.has(label)) return false;
        if (form.length > STEP_FORM_URL_MAX_CHARS || !parseStepFormTarget(form)) return false;
        labels.add(label);
    }
    return true;
}
