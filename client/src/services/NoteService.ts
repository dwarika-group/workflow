import { operationQueue, ApiEndpoint } from 'services/apiClient';

export const NoteService = {
    saveNote(content: string): void {
        void operationQueue.addOrReplace({ endpoint: ApiEndpoint.note.save, body: { content } });
    },
};
