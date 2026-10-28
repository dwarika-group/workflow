import { useState } from 'react';

export function usePreviewDialogViewModel() {
    const [pdfPages, setPdfPages] = useState<Record<string, number>>({});
    const pageFor = (key: string) => pdfPages[key] ?? 1;
    const setPageFor = (key: string, page: number) => setPdfPages((prev) => ({ ...prev, [key]: page }));

    return { pageFor, setPageFor };
}
