import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { isProtectedPath, getProtectedFileUrl } from 'hooks/useProtectedFile';
import type { PreviewFile, ResolvedPreviewFile } from './PreviewProvider.types';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const isLocationFile = (file: PreviewFile): boolean => !!file.location;

export const isPdfFile = (file: PreviewFile): boolean => file.type === 'document';

export const getFileExtension = (file: PreviewFile): string => (file.type === 'document' ? 'pdf' : 'webp');

export const downloadFilename = (file: PreviewFile): string => `${Date.now()}.${getFileExtension(file)}`;

export const resolveFile = async (file: PreviewFile, ownerId?: string | null): Promise<ResolvedPreviewFile> => {
    if (file.location) return { ...file, src: '', isObjectUrl: false };

    try {
        let src: string;
        let isObjectUrl = false;
        let revoke = false;

        if (file.blob) {
            src = URL.createObjectURL(file.blob);
            isObjectUrl = true;
            revoke = true;
        } else if (file.url && isProtectedPath(file.url)) {
            const objectUrl = await getProtectedFileUrl(file.url, ownerId);
            if (!objectUrl) throw new Error('Failed to load file');
            src = objectUrl;
            isObjectUrl = true;
        } else {
            src = file.url ?? '';
        }

        if (isPdfFile(file)) {
            const pdf = await getDocument({ url: src }).promise;
            return { ...file, src, isObjectUrl, revoke, pdf };
        }
        return { ...file, src, isObjectUrl, revoke };
    } catch {
        return { ...file, src: '', isObjectUrl: false, error: true };
    }
};
