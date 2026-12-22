import { parseFormTarget } from 'features/chainlists/shared/utility/formTarget';

import { readFormPrefill } from 'features/chainlists/shared/utility/formPrefill';
import { FEEDBACK_FORM } from 'config/env';

export { parseFormTarget };

const target = parseFormTarget(FEEDBACK_FORM);
export const feedbackForm = target ? { ...target, prefill: readFormPrefill(new URL(FEEDBACK_FORM).search) } : null;
