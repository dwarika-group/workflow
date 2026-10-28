import { useState, useCallback, useEffect, useMemo, startTransition } from 'react';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useMyPermissions } from 'providers/AuthProvider';
import { resolvePage } from './NavigationContext.model';
import type { ModuleId, NavigationParams } from './NavigationContext.types';
import type { NavigationContextValue } from './NavigationContext.types';

export function useNavigationViewModel(): NavigationContextValue {
    const permissions = useMyPermissions();
    const scoped = useScopedStorage();
    const [loadedFor, setLoadedFor] = useState(scoped);
    const [storedPage, setStoredPageState] = useState(() => scoped.get(ScopedKey.drawer.module, ''));

    if (loadedFor !== scoped) {
        setLoadedFor(scoped);
        setStoredPageState(scoped.get(ScopedKey.drawer.module, ''));
    }

    const setStoredPage = useCallback(
        (p: string) => {
            setStoredPageState(p);
            scoped.set(ScopedKey.drawer.module, p);
        },
        [scoped],
    );

    const page = resolvePage(permissions, storedPage as ModuleId | null);
    const [params, setParams] = useState<NavigationParams>({});

    useEffect(() => {
        if (page !== storedPage) {
            startTransition(() => {
                setParams({});
                setStoredPage(page);
            });
        }
    }, [page, storedPage, setStoredPage]);

    const navigate = useCallback(
        (p: ModuleId, navParams?: NavigationParams) => {
            startTransition(() => {
                setStoredPage(p);
                setParams(navParams ?? {});
            });
        },
        [setStoredPage],
    );

    return useMemo(() => ({ page, params, navigate }), [page, params, navigate]);
}
