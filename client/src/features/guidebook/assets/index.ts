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
            'Sign in, open your profile and manage your PIN. Learn how to open your private note and what to do if you can’t sign in.',
        date: '24-11-2026',
        file: 'account.md',
        chapters: 6,
        type: 'basics',
    },
    {
        key: 'note',
        title: 'Note',
        description:
            'Write and format a private note. Add checklists, links and tables. Your note saves as you type and syncs across devices.',
        date: '24-11-2026',
        file: 'note.md',
        chapters: 5,
        type: 'basics',
    },
    {
        key: 'CHECKLISTS',
        title: 'Checklists',
        description:
            'Create, assign and track one-off and repeating tasks. Set due dates, check off your work and verify tasks you gave to others.',
        date: '24-11-2026',
        file: 'checklists.md',
        chapters: 8,
        type: 'basics',
        permission: 'CHECKLISTS',
    },
    {
        key: 'CHAINLISTS',
        title: 'Chainlists',
        description:
            'Follow a project on its timeline, choose who does the next step and finish work assigned to you. Collect submissions through forms.',
        date: '24-11-2026',
        file: 'chainlists.md',
        chapters: 9,
        type: 'others',
        permission: 'CHAINLISTS',
    },
    {
        key: 'PIPELINES',
        title: 'Pipelines',
        description:
            'Build blueprints with reusable steps and forms. Choose who does each step and start projects that run once or repeat.',
        date: '24-11-2026',
        file: 'pipelines.md',
        chapters: 7,
        type: 'others',
        permission: 'PIPELINES',
    },
    {
        key: 'PERFORMANCE',
        title: 'Performance',
        description:
            'See an employee’s score, grade and the work behind them. Review overdue tasks and record discredits when needed.',
        date: '24-11-2026',
        file: 'performance.md',
        chapters: 6,
        type: 'others',
        permission: 'PERFORMANCE',
    },
    {
        key: 'ATTENDANCE',
        title: 'Attendance',
        description:
            'See who checked in, who was absent and who was on leave. Manage time off and pair fingerprint devices.',
        date: '24-11-2026',
        file: 'attendance.md',
        chapters: 4,
        type: 'others',
        permission: 'ATTENDANCE',
    },
    {
        key: 'EMPLOYEES',
        title: 'Employees',
        description:
            'View and update profiles, documents and permissions. Add employees, change their access or deactivate their accounts.',
        date: '24-11-2026',
        file: 'employees.md',
        chapters: 7,
        type: 'basics',
        permission: 'EMPLOYEES',
    },
    {
        key: 'BROADCASTS',
        title: 'Broadcasts',
        description: 'Send announcements now, schedule them for later or set them to repeat.',
        date: '24-11-2026',
        file: 'broadcasts.md',
        chapters: 4,
        type: 'others',
        permission: 'BROADCASTS',
    },
    {
        key: 'TIMETABLES',
        title: 'Timetables',
        description: 'Set the weekly work schedule and manage holidays, office closures and individual leave.',
        date: '24-11-2026',
        file: 'timetables.md',
        chapters: 6,
        type: 'others',
        permission: 'TIMETABLES',
    },
    {
        key: 'release-4',
        title: 'Release 4',
        description:
            'See who is online, lock the app with a PIN and format notes as you type. This update also improves timelines, task cards, postponing and reminders.',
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
