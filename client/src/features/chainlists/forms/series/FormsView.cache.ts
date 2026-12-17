import { updateStoredList } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { FormCard } from './FormsView.types';

export const FORMS_STORE: IndexedDbStore = 'ListChainlistForms';

export const updateFormCards = (employeeId: string, update: (cards: FormCard[]) => FormCard[]) =>
    updateStoredList<FormCard>(employeeId, FORMS_STORE, update);
