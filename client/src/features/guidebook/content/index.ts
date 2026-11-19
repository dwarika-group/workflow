import type { Permission } from 'providers/AuthProvider';

interface GuideDefinition {
    key: string;
    title: string;
    description: string;
    date: string;
    file: string;
    chapters: number;
    type: 'basics' | 'others' | 'changelog';
    permission?: Permission['module'];
}

const guides: GuideDefinition[] = [
    {
        key: 'account',
        title: 'Account',
        description:
            'Sign in and manage your session. Access your personal note from here — a private space to jot down quick reminders and keep important information within reach.',
        date: '06-11-2026',
        file: 'account.md',
        chapters: 5,
        type: 'basics',
    },
    {
        key: 'note',
        title: 'Note',
        description:
            'A Markdown formatting and syntax guide with a cheat sheet for your personal note. Learn to use headings, bold, italic, lists, links, and code blocks to keep your notes readable and well structured.',
        date: '30-10-2026',
        file: 'note.md',
        chapters: 11,
        type: 'basics',
    },
    {
        key: 'CHECKLISTS',
        title: 'Checklists',
        description:
            'Create, assign, and track tasks across three distinct checklist types, each designed for different workflows. Set due dates and monitor progress to ensure every item gets completed on schedule.',
        date: '12-11-2026',
        file: 'checklists.md',
        chapters: 8,
        type: 'basics',
        permission: 'CHECKLISTS',
    },
    {
        key: 'CHAINLISTS',
        title: 'Chainlists',
        description:
            'Track live progress on a project’s timeline, resolve steps as they come due, and choose doers when needed. Work pending tasks from Workspace, or accept submissions through a public link or API.',
        date: '13-11-2026',
        file: 'chainlists.md',
        chapters: 9,
        type: 'others',
        permission: 'CHAINLISTS',
    },
    {
        key: 'PIPELINES',
        title: 'Pipelines',
        description:
            'Design reusable blueprints made of ordered steps, chain them into larger workflows, and attach a submission form. Assign doers and durations, then schedule projects to run once or on a recurring basis.',
        date: '13-11-2026',
        file: 'pipelines.md',
        chapters: 7,
        type: 'others',
        permission: 'PIPELINES',
    },
    {
        key: 'PERFORMANCE',
        title: 'Performance',
        description:
            'Generate performance reports, review scores and grades per employee, then issue discredits where needed. Track how individuals perform over time and maintain a complete record of all assessments.',
        date: '14-11-2026',
        file: 'performance.md',
        chapters: 6,
        type: 'others',
        permission: 'PERFORMANCE',
    },
    {
        key: 'ATTENDANCE',
        title: 'Attendance',
        description:
            'Track employee check-ins and punch records, manage leave submissions, and pair the physical devices that capture attendance. View daily logs and see who is present, absent or on approved leave.',
        date: '13-11-2026',
        file: 'attendance.md',
        chapters: 4,
        type: 'others',
        permission: 'ATTENDANCE',
    },
    {
        key: 'EMPLOYEES',
        title: 'Employees',
        description:
            'Create and manage employee records, roles, permissions, and documents in one place. Keep each profile current with designations and access levels, and onboard or offboard team members as needed.',
        date: '13-11-2026',
        file: 'employees.md',
        chapters: 7,
        type: 'basics',
        permission: 'EMPLOYEES',
    },
    {
        key: 'BROADCASTS',
        title: 'Broadcasts',
        description:
            'Compose, schedule, and send company-wide announcements to your employees. Draft messages ahead of time for later delivery, or send them immediately to keep your whole team informed and up to date.',
        date: '04-11-2026',
        file: 'broadcasts.md',
        chapters: 4,
        type: 'others',
        permission: 'BROADCASTS',
    },
    {
        key: 'TIMETABLES',
        title: 'Timetables',
        description:
            'Configure the working calendar by defining weeks, public holidays, closures and employee leaves. Set the standard schedule to keep attendance, payroll, and performance data accurate and consistent.',
        date: '13-11-2026',
        file: 'timetables.md',
        chapters: 6,
        type: 'others',
        permission: 'TIMETABLES',
    },
    {
        key: 'release-4',
        title: 'Release 4',
        description:
            'The fourth release, with employee status, account preview and PIN locking, a visual note editor, and updates to Chainlists and Timetables.',
        date: '19-11-2026',
        file: 'release-4.md',
        chapters: 6,
        type: 'changelog',
    },
    {
        key: 'release-3',
        title: 'Release 3',
        description:
            'The third release, with every change after Release 2. Sign-in codes arrive faster, task reminders are smarter, and Undo shows the full effect of a change straight away.',
        date: '14-11-2026',
        file: 'release-3.md',
        chapters: 3,
        type: 'changelog',
    },
    {
        key: 'release-2',
        title: 'Release 2',
        description:
            'The second release, with every change after Release 1. Live updates that no longer stop, password-protected form links, Form submit for Write users and timeline fixes.',
        date: '06-11-2026',
        file: 'release-2.md',
        chapters: 6,
        type: 'changelog',
    },
    {
        key: 'release-1',
        title: 'Release 1',
        description:
            'The first release, with every change up to 31 October 2026. Sign in with a WhatsApp code, then run tasks, workflows, people, attendance and announcements from one place.',
        date: '31-10-2026',
        file: 'release-1.md',
        chapters: 6,
        type: 'changelog',
    },
];

export default guides;
