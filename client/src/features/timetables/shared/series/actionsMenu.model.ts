import WithdrawIcon from '@mui/icons-material/DeleteTwoTone';
import EditIcon from '@mui/icons-material/EditTwoTone';

export const MODIFY_ACTIONS_MENU = [{ id: 'modify', label: 'Modify', icon: EditIcon }];

export const MODIFY_WITHDRAW_ACTIONS_MENU = [
    { id: 'modify', label: 'Modify', icon: EditIcon },
    { id: 'withdraw', label: 'Withdraw', icon: WithdrawIcon, color: 'error' as const },
];
