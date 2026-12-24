import { TABS as attendanceTabs } from 'features/attendance/layout/Main/AttendanceLayout.model';
import { TABS as broadcastTabs } from 'features/broadcasts/layout/Main/BroadcastLayout.model';
import { FORMS_TAB, TIMELINE_TAB, WORKSPACE_TAB } from 'features/chainlists/layout/Main/ChainlistsLayout.model';
import { TABS as checklistTabs } from 'features/checklists/layout/Main/ChecklistLayout.model';
import { TABS as employeeTabs } from 'features/employees/layout/Main/EmployeeLayout.model';
import { TABS as performanceTabs } from 'features/performance/layout/Analyze/AnalyzeLayout.model';
import { TABS as pipelineTabs } from 'features/pipelines/layout/Main/PipelinesLayout.model';
import { TABS as storageTabs } from 'features/storage/layout/Main/StorageLayout.model';
import { TABS as timetableTabs } from 'features/timetables/layout/Timetable/TimetableLayout.model';

import type { Permission } from 'providers/AuthProvider';
import { hasModuleAccess } from 'providers/AuthProvider/AuthProvider.model';

const moduleTabs = {
    ATTENDANCE: attendanceTabs,
    BROADCASTS: broadcastTabs,
    CHAINLISTS: [WORKSPACE_TAB, FORMS_TAB, TIMELINE_TAB],
    CHECKLISTS: checklistTabs,
    EMPLOYEES: employeeTabs,
    PERFORMANCE: performanceTabs,
    PIPELINES: pipelineTabs,
    STORAGE: storageTabs,
    TIMETABLES: timetableTabs,
};

export function getGuidebooksSections(key: string, permissions?: Permission[]) {
    if (!Object.hasOwn(moduleTabs, key)) return [];
    const module = key as keyof typeof moduleTabs;
    return moduleTabs[module]
        .filter((tab) =>
            hasModuleAccess(permissions, module, 'requiresWrite' in tab && tab.requiresWrite ? 'WRITE' : undefined),
        )
        .map(({ id, label, icon }) => ({
            id,
            label,
            icon,
            file: `${key.toLowerCase()}-${id.toLowerCase().replaceAll('_', '-')}.md`,
        }));
}
