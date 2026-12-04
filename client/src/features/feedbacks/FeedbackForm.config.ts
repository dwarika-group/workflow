export function parseFormTarget(value: string | undefined) {
    if (!value || value.trim().toLowerCase() === 'null') return null;
    try {
        const url = new URL(value);
        if (!['http:', 'https:'].includes(url.protocol)) return null;
        const match = /^\/form\/(c[a-z0-9]+)\/(c[a-z0-9]+)\/?$/i.exec(url.pathname);
        return match ? { projectId: match[1], blueprintId: match[2] } : null;
    } catch {
        return null;
    }
}

export const feedbackForm = parseFormTarget(import.meta.env.VITE_FEEDBACK_FORM);
