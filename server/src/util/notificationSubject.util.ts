import { APP_NAME, orgName } from 'config/env.config';

export const notificationSubject = (label: string): string => {
    const organization = orgName() || APP_NAME;
    return organization ? `${label} — ${organization}` : label;
};
