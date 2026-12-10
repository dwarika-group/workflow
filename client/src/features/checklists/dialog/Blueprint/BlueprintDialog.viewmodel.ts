import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuthContext } from 'providers/AuthProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useToastContext } from 'providers/ToastProvider';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useIdSet } from 'hooks/useIdSet';
import type { Employee } from 'providers/EmployeeProvider';
import { useContentDialogRows } from 'components';
import { ChecklistService } from 'features/checklists/service/ChecklistService';
import type { BlueprintRule } from 'features/checklists/service/ChecklistService';
import type { Frequency } from 'components';
import { failureMessage } from 'services/apiClient';

const createRow = (): BlueprintRule => ({ id: '', name: '', frequency: '' });

export function useBlueprintDialogViewModel(
    isOpen: boolean,
    onDiscontinue: (id: string, onRestore?: () => void) => void,
) {
    const { user } = useAuthContext();
    const { employees } = useEmployeeContext();
    const { enqueue } = useToastContext();

    const [frequency, setFrequency] = useState<Frequency>('DAILY');
    const rowsApi = useContentDialogRows<BlueprintRule>({
        createRow,
        initial: [],
        isRowValid: () => true,
        canAddOnEnter: false,
    });
    const disabled = useIdSet();
    const { ids: loadingFrequencies, add: startLoading, remove: stopLoading } = useIdSet();
    const [discontinueTarget, setDiscontinueTarget] = useState<BlueprintRule | null>(null);

    const cacheRef = useRef<Map<string, BlueprintRule[]>>(new Map());
    const requestsRef = useRef(new Map<string, symbol>());
    const frequencyRef = useRef(frequency);
    useEffect(() => {
        frequencyRef.current = frequency;
    }, [frequency]);
    const isOpenRef = useRef(isOpen);
    useEffect(() => {
        isOpenRef.current = isOpen;
    }, [isOpen]);

    const lockedEmployee: Employee | null = user
        ? (employees.find((e) => e.id === user.id) ?? {
              id: user.id,
              name: user.name,
              designation: user.designation,
              avatar_url: user.avatar_url,
              phone_code: '',
              phone: '',
              permissions: [],
          })
        : null;

    const loadData = useCallback(
        async (freq: string) => {
            const request = Symbol(freq);
            requestsRef.current.set(freq, request);
            startLoading(freq);
            try {
                const result = await ChecklistService.getBlueprint(freq);
                if (requestsRef.current.get(freq) !== request) return;
                cacheRef.current.set(freq, result.rules);
                if (frequencyRef.current === freq) rowsApi.setRows(result.rules);
            } catch (err: unknown) {
                if (requestsRef.current.get(freq) === request) {
                    enqueue({ message: failureMessage(err, 'Failed to load blueprint') });
                }
            } finally {
                if (requestsRef.current.get(freq) === request) {
                    requestsRef.current.delete(freq);
                    stopLoading(freq);
                }
            }
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [enqueue, startLoading, stopLoading],
    );

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        if (reconnectTick === 0) return;
        cacheRef.current.clear();
        if (isOpenRef.current) void loadData(frequencyRef.current);
    }, [reconnectTick, loadData]);

    useEffect(() => {
        if (!isOpen) return;
        const cached = cacheRef.current.get(frequency);
        if (cached) {
            rowsApi.setRows(cached);
            return;
        }
        rowsApi.setRows([]);
        void loadData(frequency);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, frequency]);

    useSocketEvents(
        {
            'checklists:blueprint:create': ({ rule }) => {
                const freq = rule.frequency;
                const cached = cacheRef.current.get(freq);
                if (cached && !cached.some((r) => r.id === rule.id)) {
                    cacheRef.current.set(freq, [rule, ...cached]);
                }
                if (requestsRef.current.has(freq)) void loadData(freq);
                if (frequencyRef.current === freq && isOpen) {
                    rowsApi.setRows((prev) => (prev.some((r) => r.id === rule.id) ? prev : [rule, ...prev]));
                }
            },
            'checklists:discontinue': ({ id, optimistic }) => {
                for (const [freq, cached] of cacheRef.current) {
                    if (cached.some((r) => r.id === id)) {
                        cacheRef.current.set(
                            freq,
                            cached.filter((r) => r.id !== id),
                        );
                        break;
                    }
                }
                if (!optimistic) {
                    for (const freq of [...requestsRef.current.keys()]) void loadData(freq);
                }
                rowsApi.setRows((prev) => prev.filter((rule) => rule.id !== id));
            },
        },
        [isOpen, loadData],
    );

    const requestDiscontinue = (rule: BlueprintRule) => setDiscontinueTarget(rule);
    const cancelDiscontinue = () => setDiscontinueTarget(null);

    const confirmDiscontinue = () => {
        const rule = discontinueTarget;
        setDiscontinueTarget(null);
        if (!rule) return;

        disabled.add(rule.id);
        rowsApi.setRows((prev) => prev.filter((r) => r.id !== rule.id));
        const cached = cacheRef.current.get(frequency);
        if (cached) {
            cacheRef.current.set(
                frequency,
                cached.filter((r) => r.id !== rule.id),
            );
        }

        onDiscontinue(rule.id, () => {
            const restore = (prev: BlueprintRule[]) =>
                prev.some(({ id }) => id === rule.id)
                    ? prev
                    : [...prev, rule].sort((a, b) => a.name.localeCompare(b.name));
            if (frequencyRef.current === frequency) rowsApi.setRows(restore);
            const c = cacheRef.current.get(frequency);
            if (c) cacheRef.current.set(frequency, restore(c));
            disabled.remove(rule.id);
        });
    };

    return {
        frequency,
        setFrequency,
        rowsApi,
        loading: loadingFrequencies.has(frequency),
        disabledIds: disabled.ids,
        lockedEmployee,
        discontinueTarget,
        requestDiscontinue,
        cancelDiscontinue,
        confirmDiscontinue,
    };
}
