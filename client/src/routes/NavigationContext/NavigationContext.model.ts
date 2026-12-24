import ChecklistIcon from '@mui/icons-material/FactCheckTwoTone';
import ChainlistsIcon from '@mui/icons-material/SchemaTwoTone';
import PipelinesIcon from '@mui/icons-material/AccountTreeTwoTone';
import LeaderboardIcon from '@mui/icons-material/LeaderboardTwoTone';
import FingerprintIcon from '@mui/icons-material/FingerprintTwoTone';
import PeopleAltIcon from '@mui/icons-material/PeopleAltTwoTone';
import CloudIcon from '@mui/icons-material/CloudTwoTone';
import CampaignIcon from '@mui/icons-material/CampaignTwoTone';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonthTwoTone';
import HelpIcon from '@mui/icons-material/HelpTwoTone';
import { hasModuleAccess, useMyPermissions } from 'providers/AuthProvider';
import type { Permission } from 'providers/AuthProvider';

export const MODULES = [
    {
        group: 1,
        id: 'CHECKLISTS',
        label: 'Checklists',
        icon: ChecklistIcon,
        permission: 'CHECKLISTS',
    },
    {
        group: 1,
        id: 'CHAINLISTS',
        label: 'Chainlists',
        icon: ChainlistsIcon,
        permission: 'CHAINLISTS',
    },
    {
        group: 1,
        id: 'PIPELINES',
        label: 'Pipelines',
        icon: PipelinesIcon,
        permission: 'PIPELINES',
    },
    {
        group: 2,
        id: 'PERFORMANCE',
        label: 'Performance',
        icon: LeaderboardIcon,
        permission: 'PERFORMANCE',
    },
    {
        group: 2,
        id: 'ATTENDANCE',
        label: 'Attendance',
        icon: FingerprintIcon,
        permission: 'ATTENDANCE',
    },
    {
        group: 2,
        id: 'EMPLOYEES',
        label: 'Employees',
        icon: PeopleAltIcon,
        permission: 'EMPLOYEES',
    },
    {
        group: 3,
        id: 'BROADCASTS',
        label: 'Broadcasts',
        icon: CampaignIcon,
        permission: 'BROADCASTS',
    },
    {
        group: 3,
        id: 'TIMETABLES',
        label: 'Timetables',
        icon: CalendarMonthIcon,
        permission: 'TIMETABLES',
    },
    {
        group: 4,
        id: 'STORAGE',
        label: 'Storage',
        icon: CloudIcon,
        permission: 'STORAGE',
    },
    {
        group: 5,
        id: 'GUIDEBOOKS',
        label: 'Guidebooks',
        icon: HelpIcon,
        permission: undefined,
    },
] as const satisfies readonly {
    group: number;
    id: string;
    label: string;
    icon: typeof ChecklistIcon;
    permission?: Permission['module'];
}[];

export type ModuleId = (typeof MODULES)[number]['id'];

export function resolvePage(permissions: ReturnType<typeof useMyPermissions>, candidate: string | null): ModuleId {
    const preferred = candidate === 'GUIDEBOOK' ? 'GUIDEBOOKS' : candidate;
    const mod = MODULES.find((m) => m.id === preferred && hasModuleAccess(permissions, m.permission));
    return mod?.id ?? MODULES.find((m) => hasModuleAccess(permissions, m.permission))?.id ?? 'GUIDEBOOKS';
}
