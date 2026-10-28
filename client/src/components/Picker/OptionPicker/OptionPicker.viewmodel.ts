import { useEffect, useState } from 'react';

export function useOptionPickerViewModel() {
    const [open, setOpen] = useState(false);

    useEffect(() => {
        if (!open) return undefined;
        let armed = false;
        const raf = requestAnimationFrame(() => {
            armed = true;
        });
        const handleScroll = (event: Event) => {
            if (!armed) return;
            const target = event.target;
            if (target instanceof HTMLElement && target.closest('.MuiAutocomplete-popper')) return;
            setOpen(false);
        };
        window.addEventListener('scroll', handleScroll, true);
        return () => {
            cancelAnimationFrame(raf);
            window.removeEventListener('scroll', handleScroll, true);
        };
    }, [open]);

    return { open, setOpen };
}
