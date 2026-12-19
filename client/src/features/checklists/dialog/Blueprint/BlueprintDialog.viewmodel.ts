import { useState, useEffect, useRef } from 'react';
import { useAuthContext } from 'providers/AuthProvider';
import { useToastContext } from 'providers/ToastProvider';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useStoredList } from 'hooks/useStoredList';
import { ChecklistService } from 'features/checklists/service/ChecklistService';
import type { BlueprintRule } from 'features/checklists/service/ChecklistService';
import { FREQUENCY_OPTIONS, useDialog, type Frequency } from 'components';
import { failureMessage } from 'services/apiClient';
import {
    CHECKLIST_BLUEPRINTS_STORE,
    updateChecklistBlueprints,
} from 'features/checklists/layout/Main/ChecklistLayout.cache';

type UpdateRules = (rules: BlueprintRule[]) => BlueprintRule[];

export function useBlueprintDialogViewModel(
    isOpen: boolean,
    onDiscontinue: (id: string) => void,
    hiddenRuleIds: Set<string>,
) {
    const { user } = useAuthContext();
    const { enqueue } = useToastContext();
    const employeeId = user?.id;
    const reconnectTick = useSocketReconnectTick();

    const [selectedFrequency, setFrequency] = useState<Frequency>('DAILY');
    const rules = useStoredList<BlueprintRule>(employeeId ?? null, CHECKLIST_BLUEPRINTS_STORE);
    const [loadedFor, setLoadedFor] = useState<string | null>(null);
    const requestRef = useRef<{ employeeId: string; updates: UpdateRules[] } | null>(null);
    const discontinueConfirm = useDialog<BlueprintRule>();

    useEffect(() => {
        if (!isOpen || !employeeId) return;
        const request = { employeeId, updates: [] as UpdateRules[] };
        requestRef.current = request;
        void ChecklistService.getBlueprints()
            .then(async ({ rules: fetched }) => {
                if (requestRef.current !== request) return;
                const updated = request.updates.reduce((list, update) => update(list), fetched);
                await updateChecklistBlueprints(employeeId, () => updated);
                setLoadedFor(employeeId);
            })
            .catch((error: unknown) => {
                if (requestRef.current !== request) return;
                setLoadedFor(employeeId);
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
        if (!employeeId) return;
        const request = requestRef.current;
        if (request && request.employeeId === employeeId) request.updates.push(update);
        void updateChecklistBlueprints(employeeId, update);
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
            },
        },
        [employeeId],
    );

    const requestDiscontinue = (rule: BlueprintRule) => discontinueConfirm.open(rule);
    const confirmDiscontinue = (rule: BlueprintRule, close: () => void) => {
        close();
        onDiscontinue(rule.id);
    };

    const visibleRules = rules.filter(({ id }) => !hiddenRuleIds.has(id));
    const availableFrequencies = new Set(visibleRules.map(({ frequency }) => frequency));
    const tabs = FREQUENCY_OPTIONS.filter(({ value }) => availableFrequencies.has(value));
    const frequency = tabs.find(({ value }) => value === selectedFrequency)?.value ?? tabs[0]?.value;

    return {
        frequency,
        tabs,
        setFrequency,
        rows: visibleRules.filter((rule) => rule.frequency === frequency),
        loading: isOpen && !!employeeId && loadedFor !== employeeId && rules.length === 0,
        discontinueConfirm,
        requestDiscontinue,
        confirmDiscontinue,
    };
}
