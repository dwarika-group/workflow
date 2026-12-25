import type { Permission } from 'providers/AuthProvider';

interface GuideDefinition {
    key: string;
    title: string;
    description: string;
    date: string | null;
    file?: string;
    changes?: number;
    type: 'basics' | 'others' | 'changelog';
    permission?: Permission['module'];
}

const guides: GuideDefinition[] = [
    {
        key: 'account',
        title: 'Account',
        description:
            'Sign in, preview your profile and manage your PIN. Learn how to open your private note and get back into a locked app.',
        date: '23-12-2026',
        file: 'account.md',
        type: 'basics',
    },
    {
        key: 'note',
        title: 'Note',
        description:
            'Write and format a private note with links, checklists and tables. Your note syncs across devices when you finish editing.',
        date: '23-12-2026',
        file: 'note.md',
        type: 'basics',
    },
    {
        key: 'engineering',
        title: 'Engineering',
        description:
            'Explore how the client, API, Android app and storage work together through caching, background jobs, live updates and releases.',
        date: '23-12-2026',
        file: 'engineering.md',
        type: 'basics',
    },
    {
        key: 'tips',
        title: 'Tips',
        description:
            'Clear cached files in Chrome while keeping your sign-in and site data, change the display theme on Android, install the attendance app, and see why right-click shows no menu.',
        date: '23-12-2026',
        file: 'tips.md',
        type: 'basics',
    },
    {
        key: 'license',
        title: 'License',
        description:
            'See the open-source software, hosted services, fonts and icons the app uses, and the licence or terms each one comes under.',
        date: '25-12-2026',
        file: 'license.md',
        type: 'basics',
    },
    {
        key: 'CHECKLISTS',
        title: 'Checklists',
        description:
            'Create, assign and track one-time and repeating tasks. Set due dates, complete your work and review tasks you delegated.',
        date: '25-12-2026',
        type: 'others',
        permission: 'CHECKLISTS',
    },
    {
        key: 'CHAINLISTS',
        title: 'Chainlists',
        description:
            'Follow a project through its timeline, submit forms and copy answers. Find the steps assigned to you in the Workspace.',
        date: '23-12-2026',
        type: 'others',
        permission: 'CHAINLISTS',
    },
    {
        key: 'PIPELINES',
        title: 'Pipelines',
        description:
            'Build reusable blueprints with steps and forms. Choose who does each step and set up projects to run once or on a schedule.',
        date: '23-12-2026',
        type: 'others',
        permission: 'PIPELINES',
    },
    {
        key: 'PERFORMANCE',
        title: 'Performance',
        description:
            'Review an employee’s score and attendance. See received and delegated tasks, spot late work and record any discredits.',
        date: '23-12-2026',
        type: 'others',
        permission: 'PERFORMANCE',
    },
    {
        key: 'ATTENDANCE',
        title: 'Attendance',
        description:
            'Review monthly punch records, absences and leave. Download reports and manage the devices used to check in.',
        date: '25-12-2026',
        type: 'others',
        permission: 'ATTENDANCE',
    },
    {
        key: 'EMPLOYEES',
        title: 'Employees',
        description:
            'Add employees and manage their profiles, documents and permissions. See who is online and update account access as needed.',
        date: '25-12-2026',
        type: 'others',
        permission: 'EMPLOYEES',
    },
    {
        key: 'BROADCASTS',
        title: 'Broadcasts',
        description:
            'Send announcements now, schedule them for later or set them to repeat. Choose who gets each message and review past sends.',
        date: '23-12-2026',
        type: 'others',
        permission: 'BROADCASTS',
    },
    {
        key: 'TIMETABLES',
        title: 'Timetables',
        description:
            'Set the weekly work schedule and manage holidays, closures and leave. See how these dates affect work and attendance.',
        date: '23-12-2026',
        type: 'others',
        permission: 'TIMETABLES',
    },
    {
        key: 'STORAGE',
        title: 'Storage',
        description:
            'Upload files to your own storage space and share them with colleagues or a public link. Download files shared with you in one place.',
        date: '25-12-2026',
        type: 'others',
        permission: 'STORAGE',
    },
    {
        key: 'release-8',
        title: 'Release 8',
        description:
            'Store files in the new Storage module, preview Office, code and notebook files, set up faces on attendance devices and check their live vitals.',
        date: '25-12-2026',
        file: 'release-8.md',
        changes: 91,
        type: 'changelog',
    },
    {
        key: 'release-7',
        title: 'Release 7',
        description:
            'Pair Android phones as attendance devices, submit project forms from Chainlists, and keep changes on screen with stacked Undo toasts.',
        date: '23-12-2026',
        file: 'release-7.md',
        changes: 186,
        type: 'changelog',
    },
    {
        key: 'release-6',
        title: 'Release 6',
        description:
            'Add remarks to Checklist tasks, search for phrases, sort tasks from the search bar, and get clearer assignment alerts.',
        date: '12-12-2026',
        file: 'release-6.md',
        changes: 97,
        type: 'changelog',
    },
    {
        key: 'release-5',
        title: 'Release 5',
        description:
            'See the Performance Leaderboard, open forms from Timeline steps, and get assignment alerts and combined task reminders.',
        date: '04-12-2026',
        file: 'release-5.md',
        changes: 114,
        type: 'changelog',
    },
    {
        key: 'release-4',
        title: 'Release 4',
        description:
            'See who is online, lock the app with a PIN and format notes as you type. Review received and delegated work side by side.',
        date: '28-11-2026',
        file: 'release-4.md',
        changes: 57,
        type: 'changelog',
    },
    {
        key: 'release-3',
        title: 'Release 3',
        description:
            'Get sign-in codes faster, see Chainlist steps in task reminders and preview more of your changes during the Undo countdown.',
        date: '14-11-2026',
        file: 'release-3.md',
        changes: 22,
        type: 'changelog',
    },
    {
        key: 'release-2',
        title: 'Release 2',
        description:
            'Protect shared forms with a password, submit entries with Write access and see project timeline updates without refreshing.',
        date: '06-11-2026',
        file: 'release-2.md',
        changes: 35,
        type: 'changelog',
    },
    {
        key: 'release-1',
        title: 'Release 1',
        description:
            'Sign in with a WhatsApp code and manage tasks, projects, employees, attendance and announcements together in one place.',
        date: '31-10-2026',
        file: 'release-1.md',
        changes: 31,
        type: 'changelog',
    },
];

export default guides;
