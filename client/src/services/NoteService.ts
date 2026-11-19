import { operationQueue, ApiEndpoint } from 'services/apiClient';

export const NoteService = {
    saveNote(content: string, employeeId: string): Promise<void> {
        return operationQueue.addOrReplace({ endpoint: ApiEndpoint.note.save, body: { content } }, employeeId);
    },
};
