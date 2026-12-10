import { useEffect, useRef, useState } from 'react';
import { useAuthContext } from 'providers/AuthProvider';
import { getRecord, getAllRecords, putRecord, mergeRecords, deleteRecords, reconcileRecords } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { TaskRow, TaskPoint } from './TimelineView.types';

const TIMELINE_STORE: IndexedDbStore = 'DataChainlistTimeline';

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

type TimelineRowRecord = Omit<TaskRow, 'created_at'> & {
    id: string;
    project_id: string;
    blueprint_id: string;
    row_created_at: string;
    created_at: number;
    updated_at: number;
};

const isRowRecord = (r: TimelineTabRecord | TimelineRowRecord): r is TimelineRowRecord => 'points' in r;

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
    const existing = await getRecord<TimelineTabRecord>(employeeId, TIMELINE_STORE, id);
    await putRecord<TimelineTabRecord>(employeeId, TIMELINE_STORE, {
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
            TIMELINE_STORE,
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
    const all = await getAllRecords<TimelineTabRecord | TimelineRowRecord>(employeeId, TIMELINE_STORE);
    const forProject = all.filter((r): r is TimelineTabRecord => !isRowRecord(r) && r.project_id === projectId);
    const current = forProject.reduce<TimelineTabRecord | null>(
        (latest, r) => (!latest || r.updated_at > latest.updated_at ? r : latest),
        null,
    );
    return current?.setting_selected_tab ?? null;
}

export interface CachedTimelineRow {
    project_id: string;
    blueprint_id: string;
    row: TaskRow;
}

const toRow = (r: TimelineRowRecord): TaskRow => {
    const { project_id: _p, blueprint_id: _b, row_created_at, created_at: _c, updated_at: _u, ...rest } = r;
    return { ...rest, created_at: row_created_at };
};

export async function getCachedTimelineRows(employeeId: string): Promise<CachedTimelineRow[]> {
    const all = await getAllRecords<TimelineTabRecord | TimelineRowRecord>(employeeId, TIMELINE_STORE);
    return all
        .filter(isRowRecord)
        .map((r) => ({ project_id: r.project_id, blueprint_id: r.blueprint_id, row: toRow(r) }));
}

export async function cacheTimelineRows(
    employeeId: string,
    projectId: string,
    blueprintId: string,
    rows: TaskRow[],
): Promise<void> {
    await mergeRecords<TimelineRowRecord>(
        employeeId,
        TIMELINE_STORE,
        rows.map((row) => {
            const { created_at, ...rest } = row;
            return { ...rest, project_id: projectId, blueprint_id: blueprintId, row_created_at: created_at };
        }),
    );
}

export async function cacheTimelineRow(
    employeeId: string,
    projectId: string,
    blueprintId: string,
    row: TaskRow,
): Promise<void> {
    await cacheTimelineRows(employeeId, projectId, blueprintId, [row]);
}

export async function removeCachedTimelineRow(employeeId: string, id: string): Promise<void> {
    await deleteRecords(employeeId, TIMELINE_STORE, [id]);
}

export async function removeCachedTimeline(employeeId: string, projectId: string): Promise<void> {
    const all = await getAllRecords<TimelineTabRecord | TimelineRowRecord>(employeeId, TIMELINE_STORE);
    await deleteRecords(
        employeeId,
        TIMELINE_STORE,
        all.filter((r) => r.project_id === projectId).map((r) => r.id),
    );
}

export async function removeCachedTimelinesExcept(employeeId: string, projectIds: Set<string>): Promise<void> {
    const all = await getAllRecords<TimelineTabRecord | TimelineRowRecord>(employeeId, TIMELINE_STORE);
    const stale = all.filter((r) => !projectIds.has(r.project_id)).map((r) => r.id);
    if (stale.length > 0) await deleteRecords(employeeId, TIMELINE_STORE, stale);
}

export async function reconcileCachedTimelineRows(
    employeeId: string,
    projectId: string,
    blueprintId: string,
    rows: TaskRow[],
): Promise<void> {
    await reconcileRecords<TimelineRowRecord>(
        employeeId,
        TIMELINE_STORE,
        rows.map((row) => {
            const { created_at, ...rest } = row;
            return { ...rest, project_id: projectId, blueprint_id: blueprintId, row_created_at: created_at };
        }),
        (existing) =>
            isRowRecord(existing) && existing.project_id === projectId && existing.blueprint_id === blueprintId,
    );
}

export async function patchCachedTimelinePoint(
    employeeId: string,
    projectId: string,
    blueprintId: string,
    taskId: string,
    changes: Partial<TaskPoint>,
): Promise<void> {
    const rows = await getCachedTimelineRows(employeeId);
    const row = rows.find(
        (record) =>
            record.project_id === projectId &&
            record.blueprint_id === blueprintId &&
            record.row.points.some((point) => point.id === taskId),
    )?.row;
    if (!row) return;
    await cacheTimelineRow(employeeId, projectId, blueprintId, {
        ...row,
        points: row.points.map((point) => (point.id === taskId ? { ...point, ...changes } : point)),
    });
}
