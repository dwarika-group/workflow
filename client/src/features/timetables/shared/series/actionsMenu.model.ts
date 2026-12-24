import WithdrawIcon from '@mui/icons-material/DeleteTwoTone';
import ModifyIcon from '@mui/icons-material/ContentCutTwoTone';

export const MODIFY_ACTIONS_MENU = [{ id: 'modify', label: 'Modify', icon: ModifyIcon }];

export const MODIFY_WITHDRAW_ACTIONS_MENU = [
    { id: 'modify', label: 'Modify', icon: ModifyIcon },
    { id: 'withdraw', label: 'Withdraw', icon: WithdrawIcon, color: 'error' as const },
];
