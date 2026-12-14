export interface StepFormLink {
    label: string;
    form: string;
}

const STEP_FORM_URL = /^https?:\/\/[^/?#]+\/form\/c[a-z0-9]{8,63}\/c[a-z0-9]{8,63}\/?(?:\?[^#]*)?$/i;
const FORM_LINK_PATH = /^\/form\/(c[a-z0-9]{8,63})\/(c[a-z0-9]{8,63})\/?$/i;

export function parseFormTarget(value: string | undefined, expectedOrigin?: string) {
    if (!value || value.trim().toLowerCase() === 'null') return null;
    try {
        const url = new URL(value);
        if (!['http:', 'https:'].includes(url.protocol)) return null;
        if (expectedOrigin && (url.origin !== expectedOrigin || url.username || url.password || url.hash)) return null;
        const match = FORM_LINK_PATH.exec(url.pathname);
        return match ? { projectId: match[1]!, blueprintId: match[2]! } : null;
    } catch {
        return null;
    }
}

export function parseStepFormTarget(value: string) {
    return STEP_FORM_URL.test(value) ? parseFormTarget(value, window.location.origin) : null;
}

export const publicFormLink = (projectId: string, blueprintId: string) =>
    `${window.location.origin}/form/${projectId}/${blueprintId}`;
