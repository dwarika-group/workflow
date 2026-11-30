export const notificationSubject = (label: string): string => {
    const organization = process.env.ORG_NAME?.trim() || process.env.APP_NAME?.trim();
    return organization ? `${label} — ${organization}` : label;
};
