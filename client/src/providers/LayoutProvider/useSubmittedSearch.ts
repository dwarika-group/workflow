import { startTransition, useEffect, useState } from 'react';
import type { SearchFilters } from './LayoutProvider.types';

export function useSubmittedSearch(
    draftQuery: string,
    onSearch: (callback: (query: string, filters: SearchFilters) => void) => void,
    setFakeBusy: () => void,
): string {
    const [submittedQuery, setSubmittedQuery] = useState('');

    onSearch((query) => {
        const term = query.trim();
        setSubmittedQuery(term);
        if (term) setFakeBusy();
    });

    useEffect(() => {
        if (!draftQuery.trim()) startTransition(() => setSubmittedQuery(''));
    }, [draftQuery]);

    return draftQuery.trim() ? submittedQuery : '';
}
