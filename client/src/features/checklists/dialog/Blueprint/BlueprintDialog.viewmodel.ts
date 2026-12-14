import { useState, useEffect, useRef } from 'react';
import { useAuthContext } from 'providers/AuthProvider';
import { useToastContext } from 'providers/ToastProvider';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useIdSet } from 'hooks/useIdSet';
import { ChecklistService } from 'features/checklists/service/ChecklistService';
import type { BlueprintRule } from 'features/checklists/service/ChecklistService';
import { FREQUENCY_OPTIONS, type Frequency } from 'components';
import { failureMessage } from 'services/apiClient';

type UpdateRules = (rules: BlueprintRule[]) => BlueprintRule[];

export function useBlueprintDialogViewModel(
    isOpen: boolean,
    onDiscontinue: (id: string, onRestore?: () => void) => void,
) {
    const { user } = useAuthContext();
    const { enqueue } = useToastContext();
    const employeeId = user?.id;
    const reconnectTick = useSocketReconnectTick();

    const [selectedFrequency, setFrequency] = useState<Frequency>('DAILY');
    const [snapshot, setSnapshot] = useState<{ employeeId: string; rules: BlueprintRule[] } | null>(null);
    const requestRef = useRef<{ employeeId: string; updates: UpdateRules[] } | null>(null);
    const disabled = useIdSet();
    const [discontinueTarget, setDiscontinueTarget] = useState<BlueprintRule | null>(null);
    const current = snapshot?.employeeId === employeeId ? snapshot : null;

    useEffect(() => {
        if (!isOpen || !employeeId) return;
        const request = { employeeId, updates: [] as UpdateRules[] };
        requestRef.current = request;
        void ChecklistService.getBlueprints()
            .then(({ rules }) => {
                if (requestRef.current !== request) return;
                const updated = request.updates.reduce((list, update) => update(list), rules);
                setSnapshot({ employeeId, rules: updated });
            })
            .catch((error: unknown) => {
                if (requestRef.current !== request) return;
                setSnapshot((prev) => (prev?.employeeId === employeeId ? prev : { employeeId, rules: [] }));
                enqueue({ message: failureMessage(error, 'Failed to load blueprint') });
            })
            .finally(() => {
                if (requestRef.current === request) requestRef.current = null;
            });
        return () => {
            if (requestRef.current === request) requestRef.current = null;
        };
    }, [isOpen, employeeId, reconnectTick, enqueue]);

    const updateRules = (update: UpdateRules) => {
        const request = requestRef.current;
        if (request && request.employeeId === employeeId) request.updates.push(update);
        setSnapshot((prev) => (prev && prev.employeeId === employeeId ? { ...prev, rules: update(prev.rules) } : prev));
    };

    useSocketEvents(
        {
            'checklists:blueprint:create': ({ rule }) => {
                if (rule.doer_id !== employeeId) return;
                updateRules((rules) => (rules.some(({ id }) => id === rule.id) ? rules : [rule, ...rules]));
            },
            'checklists:discontinue': ({ id, optimistic }) => {
                if (optimistic) return;
                updateRules((rules) => rules.filter((rule) => rule.id !== id));
                disabled.remove(id);
            },
        },
        [employeeId, disabled.remove],
    );

    const requestDiscontinue = (rule: BlueprintRule) => setDiscontinueTarget(rule);
    const cancelDiscontinue = () => setDiscontinueTarget(null);
    const confirmDiscontinue = () => {
        const rule = discontinueTarget;
        setDiscontinueTarget(null);
        if (!rule) return;

        disabled.add(rule.id);
        onDiscontinue(rule.id, () => disabled.remove(rule.id));
    };

    const visibleRules = current?.rules.filter(({ id }) => !disabled.ids.has(id)) ?? [];
    const availableFrequencies = new Set(visibleRules.map(({ frequency }) => frequency));
    const tabs = FREQUENCY_OPTIONS.filter(({ value }) => availableFrequencies.has(value));
    const frequency = tabs.find(({ value }) => value === selectedFrequency)?.value ?? tabs[0]?.value;

    return {
        frequency,
        tabs,
        setFrequency,
        rows: visibleRules.filter((rule) => rule.frequency === frequency),
        loading: isOpen && !!employeeId && !current,
        discontinueTarget,
        requestDiscontinue,
        cancelDiscontinue,
        confirmDiscontinue,
    };
}
