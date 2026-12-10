import { useEffect, useState } from 'react';
import { useAuthContext } from 'providers/AuthProvider';
import { getRememberedExpanded, rememberExpanded } from 'utils/expandedMemory';
import { getCachedWorkspaceTaskExpanded, setCachedWorkspaceTaskExpanded } from './WorkspaceView.cache';

const SCOPE = 'workspace-task';

export function useWorkspaceTaskExpanded(taskId: string, persistExpansion: boolean) {
    const { user } = useAuthContext();
    const employeeId = user?.id ?? null;
    const [loaded, setLoaded] = useState<boolean | undefined>(undefined);
    const expanded = loaded ?? (employeeId ? getRememberedExpanded(employeeId, SCOPE, taskId) : undefined) ?? false;

    useEffect(() => {
        if (!employeeId || getRememberedExpanded(employeeId, SCOPE, taskId) !== undefined) return;
        let cancelled = false;
        getCachedWorkspaceTaskExpanded(employeeId, taskId).then((value) => {
            rememberExpanded(employeeId, SCOPE, taskId, value);
            if (!cancelled) setLoaded(value);
        });
        return () => {
            cancelled = true;
        };
    }, [employeeId, taskId]);

    const setExpanded = (next: boolean) => {
        setLoaded(next);
        if (employeeId) {
            rememberExpanded(employeeId, SCOPE, taskId, next);
            if (persistExpansion) void setCachedWorkspaceTaskExpanded(employeeId, taskId, next);
        }
    };

    return { expanded, setExpanded };
}
