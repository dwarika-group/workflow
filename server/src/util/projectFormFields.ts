import type { Prisma } from '@prisma/client';

export function projectFormFields(form: Prisma.JsonValue, isRoot: boolean): Prisma.JsonValue {
    if (!isRoot || !Array.isArray(form)) return form;

    // The Serial Number field associates an independent form response with a parent row.
    return form.filter(
        (field) => !(field && typeof field === 'object' && !Array.isArray(field) && field.type === 'serial'),
    );
}
