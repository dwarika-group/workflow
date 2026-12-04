import { parseFormTarget } from 'features/chainlists/shared/utility/formTarget';

import { readFormPrefill } from 'features/chainlists/shared/utility/formPrefill';

export { parseFormTarget };

const formLink = import.meta.env.VITE_FEEDBACK_FORM;
const target = parseFormTarget(formLink);
export const feedbackForm = target ? { ...target, prefill: readFormPrefill(new URL(formLink).search) } : null;
