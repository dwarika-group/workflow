import { apiCall, writeResult, ApiEndpoint } from 'services/apiClient';

export const NoteService = {
    async saveNote(content: string, employeeId: string): Promise<string | null | undefined> {
        const res = await apiCall<{ content: string }>(ApiEndpoint.note.save, {
            body: { content },
            queueOnOffline: true,
            replaceQueued: true,
            optimisticIds: [employeeId],
        });
        const saved = writeResult(res, 'Failed to update note');
        return saved ? saved.content : saved;
    },
};
