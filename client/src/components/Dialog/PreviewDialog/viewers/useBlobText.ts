import { useEffect, useState } from 'react';

export const TEXT_PREVIEW_MAX = 2 * 1024 * 1024;

export function useBlobText(blob: Blob | null, max = TEXT_PREVIEW_MAX): { text: string | null; truncated: boolean } {
    const [state, setState] = useState<{ blob: Blob | null; text: string | null }>({ blob: null, text: null });

    useEffect(() => {
        if (!blob) return;
        let cancelled = false;
        void blob
            .slice(0, max)
            .text()
            .then((text) => {
                if (!cancelled) setState({ blob, text });
            });
        return () => {
            cancelled = true;
        };
    }, [blob, max]);

    return { text: state.blob === blob ? state.text : null, truncated: !!blob && blob.size > max };
}
