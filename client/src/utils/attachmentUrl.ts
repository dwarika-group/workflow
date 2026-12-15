export function chainlistAttachmentUrl(projectId: string, category: 'forms' | 'steps', reference: string): string {
    const match = /^(photos|documents)\/(\d{26}\.(?:webp|pdf))$/.exec(reference);
    if (!match) return reference;
    const type = match[1] === 'photos' ? 'photo' : 'document';
    return `/api/v1/chainlists/projects/${encodeURIComponent(projectId)}/${category}/uploads/${type}/${match[2]}/show`;
}

export function employeeAttachmentUrl(
    employeeId: string,
    type: 'avatar' | 'documents',
    reference: string | null | undefined,
): string | undefined {
    if (!reference) return reference ?? undefined;
    const match =
        type === 'avatar' ? /^photos\/(\d{26}\.webp)$/.exec(reference) : /^documents\/(\d{26}\.pdf)$/.exec(reference);
    if (!match) return reference;
    const route = type === 'avatar' ? 'upload/avatar' : 'records';
    return `/api/v1/employees/${encodeURIComponent(employeeId)}/${route}/${match[1]}/show`;
}
