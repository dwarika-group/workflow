import { useEffect, useRef, useState } from 'react';
import { useAuthContext } from 'providers/AuthProvider';
import { getRecord, getAllRecords, putRecord, deleteRecords, updateStoredList } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { TaskRow } from './TimelineView.types';

export const TIMELINE_ROWS_STORE: IndexedDbStore = 'ListChainlistTimeline';
const TIMELINE_TABS_STORE: IndexedDbStore = 'SystemTimelineTabs';

interface TimelineTabRecord {
    id: string;
    project_id: string;
    blueprint_id: string;
    setting_selected_tab: string;
    setting_scroll_position: number;
    setting_auto_collapse: boolean;
    created_at: number;
    updated_at: number;
}

export interface StoredTimelineRow {
    id: string;
    project_id: string;
    blueprint_id: string;
    row: TaskRow;
}

const timelineTabId = (projectId: string, blueprintId: string, selectedBlueprintId: string): string =>
    `${projectId}:${blueprintId}:${selectedBlueprintId}`;

async function mergeTimelineRecord(
    employeeId: string,
    projectId: string,
    blueprintId: string,
    selectedBlueprintId: string,
    patch: Partial<Pick<TimelineTabRecord, 'setting_scroll_position' | 'setting_auto_collapse'>>,
): Promise<void> {
    const id = timelineTabId(projectId, blueprintId, selectedBlueprintId);
    const existing = await getRecord<TimelineTabRecord>(employeeId, TIMELINE_TABS_STORE, id);
    await putRecord<TimelineTabRecord>(employeeId, TIMELINE_TABS_STORE, {
        id,
        project_id: projectId,
        blueprint_id: blueprintId,
        setting_selected_tab: selectedBlueprintId,
        setting_scroll_position: patch.setting_scroll_position ?? existing?.setting_scroll_position ?? 0,
        setting_auto_collapse: patch.setting_auto_collapse ?? existing?.setting_auto_collapse ?? true,
    });
}

export function useTimelineTabState(
    projectId: string | null,
    blueprintId: string | null,
    selectedBlueprintId: string | null,
) {
    const { user } = useAuthContext();
    const employeeId = user?.id ?? null;
    const [scrollX, setScrollXState] = useState(0);
    const [autoCollapse, setAutoCollapseState] = useState(true);
    const autoCollapseRef = useRef(autoCollapse);
    useEffect(() => {
        autoCollapseRef.current = autoCollapse;
    }, [autoCollapse]);

    useEffect(() => {
        if (!employeeId || !projectId || !blueprintId || !selectedBlueprintId) return;
        let cancelled = false;
        getRecord<TimelineTabRecord>(
            employeeId,
            TIMELINE_TABS_STORE,
            timelineTabId(projectId, blueprintId, selectedBlueprintId),
        ).then((record) => {
            if (cancelled) return;
            setScrollXState(record?.setting_scroll_position ?? 0);
            setAutoCollapseState(record?.setting_auto_collapse ?? true);
        });
        return () => {
            cancelled = true;
        };
    }, [employeeId, projectId, blueprintId, selectedBlueprintId]);

    const persistScrollX = (value: number) => {
        if (!employeeId || !projectId || !blueprintId || !selectedBlueprintId) return;
        void mergeTimelineRecord(employeeId, projectId, blueprintId, selectedBlueprintId, {
            setting_scroll_position: value,
        });
    };

    const setAutoCollapse = (value: boolean) => {
        setAutoCollapseState(value);
        if (!employeeId || !projectId || !blueprintId || !selectedBlueprintId) return;
        void mergeTimelineRecord(employeeId, projectId, blueprintId, selectedBlueprintId, {
            setting_auto_collapse: value,
        });
    };

    return { scrollX, autoCollapse, persistScrollX, setAutoCollapse };
}

export async function getCurrentTimelineTab(employeeId: string, projectId: string): Promise<string | null> {
    const tabs = await getAllRecords<TimelineTabRecord>(employeeId, TIMELINE_TABS_STORE);
    const current = tabs
        .filter((tab) => tab.project_id === projectId)
        .reduce<TimelineTabRecord | null>(
            (latest, r) => (!latest || r.updated_at > latest.updated_at ? r : latest),
            null,
        );
    return current?.setting_selected_tab ?? null;
}

export const updateTimelineRows = (employeeId: string, update: (records: StoredTimelineRow[]) => StoredTimelineRow[]) =>
    updateStoredList<StoredTimelineRow>(employeeId, TIMELINE_ROWS_STORE, update);

export async function removeStoredTimelines(employeeId: string, isRemoved: (projectId: string) => boolean) {
    const tabs = await getAllRecords<TimelineTabRecord>(employeeId, TIMELINE_TABS_STORE);
    await Promise.all([
        updateTimelineRows(employeeId, (records) => records.filter((record) => !isRemoved(record.project_id))),
        deleteRecords(
            employeeId,
            TIMELINE_TABS_STORE,
            tabs.filter((tab) => isRemoved(tab.project_id)).map((tab) => tab.id),
        ),
    ]);
}
