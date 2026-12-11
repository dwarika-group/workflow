export const FORM_OPTIONS_MAX = 100;

export const LOCATION_PARTS = [
    { key: 'coordinates', label: 'Coordinates' },
    { key: 'city', label: 'City' },
    { key: 'area', label: 'Area' },
] as const;

export type LocationPart = (typeof LOCATION_PARTS)[number]['key'];
export type LocationParts = Partial<Record<LocationPart, boolean>>;
export const DEFAULT_LOCATION_PARTS: LocationParts = { area: true };

type LocationField = { label: string; location_parts?: LocationParts };
const enabledParts = (field: LocationField) => field.location_parts ?? DEFAULT_LOCATION_PARTS;

export const locationResponseLabels = (field: LocationField): string[] =>
    LOCATION_PARTS.filter(({ key }) => enabledParts(field)[key]).map(({ label }) => `${field.label} / ${label}`);

export const locationResponseColumns = (field: LocationField, data: string | string[]) =>
    LOCATION_PARTS.flatMap(({ key, label }, index) =>
        enabledParts(field)[key]
            ? [
                  {
                      type: 'text' as const,
                      label: `${field.label} / ${label}`,
                      data: Array.isArray(data) ? (data[index] ?? '').trim() : '',
                  },
              ]
            : [],
    );

export function validLocationResponse(field: LocationField, value: string | string[], required: boolean): boolean {
    if (value === '' || (Array.isArray(value) && value.length === 0)) return !required;
    if (!Array.isArray(value) || value.length !== LOCATION_PARTS.length) return false;
    const selected = enabledParts(field);
    return LOCATION_PARTS.every(({ key }, index) => {
        if (!selected[key]) return true;
        const part = (value[index] ?? '').trim();
        if (key !== 'coordinates') return !!part && part.length <= 100;
        const match = part.match(/^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/);
        return !!match && Math.abs(Number(match[1])) <= 90 && Math.abs(Number(match[2])) <= 180;
    });
}
