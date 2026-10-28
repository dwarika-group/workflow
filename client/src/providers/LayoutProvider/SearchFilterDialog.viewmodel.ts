import { useState, useEffect, useRef } from 'react';
import type { SearchFilters } from './LayoutProvider.types';

interface UseSearchFilterDialogArgs {
    isOpen: boolean;
    filters: SearchFilters;
    onSave: (filters: SearchFilters) => void;
    onClose: () => void;
}

export function useSearchFilterDialogViewModel({ isOpen, filters, onSave, onClose }: UseSearchFilterDialogArgs) {
    const [draft, setDraft] = useState<SearchFilters>(filters);
    const initialRef = useRef<SearchFilters>(filters);

    useEffect(() => {
        if (isOpen) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setDraft(filters);
            initialRef.current = filters;
        }
    }, [isOpen, filters]);

    const handleSave = () => {
        onSave(draft);
        onClose();
    };

    return { draft, setDraft, initialRef, handleSave };
}
