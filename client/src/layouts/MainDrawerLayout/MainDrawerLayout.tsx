import { memo, useState } from 'react';
import {
    Box,
    Chip,
    Drawer,
    List,
    ListItem,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    Divider,
    Typography,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import SignoutIcon from '@mui/icons-material/LogoutTwoTone';
import FeedbackIcon from '@mui/icons-material/FeedbackTwoTone';
import ViewIcon from '@mui/icons-material/VisibilityTwoTone';
import BuildIcon from '@mui/icons-material/BuildCircleTwoTone';
import LockIcon from '@mui/icons-material/LockTwoTone';
import ChangePinIcon from '@mui/icons-material/PasswordTwoTone';
import RemovePinIcon from '@mui/icons-material/LockOpenTwoTone';
import { storageUsageLabel } from 'providers/EmployeeProvider/employeeStorage';
import { getBuildNumber } from 'config/build';
import { useIsDesktop } from 'hooks/useResponsive';
import { useAuthContext, useMyPermissions, hasModuleAccess } from 'providers/AuthProvider';
import { EmployeeAvatar, OptionMenu, TooltipButton } from 'components';
import { useNavigationContext, MODULES } from 'routes/NavigationContext';
import { useMenuContext } from 'providers/MenuProvider';
import { useToastStackClearance } from 'providers/ToastProvider';
import { TOAST_EXIT_MS } from 'providers/ToastProvider/ToastStack.model';
import {
    avatarSx,
    DESKTOP_DRAWER_WIDTH,
    drawerPaperSx,
    FAB_GAP,
    MIN_BUSY_MS,
    shortenAppBarTitle,
    shortenAppBarSubtitle,
    startFakeAppBarBusy,
} from 'providers/LayoutProvider/LayoutProvider.model';
import { AUTO_LOCK_OPTIONS, DEFAULT_AUTO_LOCK, sameAutoLock } from 'providers/PinProvider/pinLock';
import type { AutoLock } from 'providers/PinProvider/pinLock';

interface MainDrawerLayoutProps {
    onSignout: () => void;
    signoutDisabled: boolean;
    onAccount: (ready: Promise<void>) => Promise<void>;
    accountLoading: boolean;
    onFeedback?: () => void;
    pinEnabled?: boolean;
    autoLock?: AutoLock;
    onAutoLockChange?: (value: AutoLock) => void;
    onLock?: () => void;
    onPinChange?: () => void;
    onPinRemove?: () => void;
}

export default memo(function MainDrawerLayout({
    onSignout,
    signoutDisabled,
    onAccount,
    accountLoading,
    onFeedback,
    pinEnabled = false,
    autoLock = DEFAULT_AUTO_LOCK,
    onAutoLockChange,
    onLock,
    onPinChange,
    onPinRemove,
}: MainDrawerLayoutProps) {
    const theme = useTheme();
    const isDesktop = useIsDesktop();
    const { page, navigate } = useNavigationContext();
    const { isOpen: open, close: onClose } = useMenuContext();
    const permissions = useMyPermissions();
    const { user } = useAuthContext();
    const [accountAnchor, setAccountAnchor] = useState<HTMLElement | null>(null);
    const toastClearance = useToastStackClearance();
    const profileBottom = isDesktop && toastClearance > 0 ? `${FAB_GAP + toastClearance}px` : 1;

    const navItems = MODULES.filter((m) => hasModuleAccess(permissions, m.permission));

    const content = (
        <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', height: '100%' }}>
            <Box sx={{ px: 2, py: 1.5 }}>
                <Typography
                    variant="overline"
                    sx={{
                        fontWeight: 700,
                        letterSpacing: 2,
                        color: 'text.secondary',
                        fontSize: '0.7rem',
                    }}
                >
                    Menu
                </Typography>
            </Box>
            <Divider />
            <List aria-label="Modules" sx={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
                {navItems.map((item, i) => (
                    <Box key={item.id}>
                        {i > 0 && item.group !== navItems[i - 1].group && <Divider sx={{ my: 1 }} />}
                        <ListItem disablePadding>
                            <ListItemButton
                                selected={page === item.id}
                                onClick={() => {
                                    if (page === item.id && (page === 'EMPLOYEES' || page === 'TIMETABLES')) {
                                        startFakeAppBarBusy(MIN_BUSY_MS);
                                    }
                                    navigate(item.id);
                                    if (!isDesktop) onClose();
                                }}
                            >
                                <ListItemIcon>
                                    <item.icon />
                                </ListItemIcon>
                                <ListItemText primary={item.label} />
                                {item.id === 'STORAGE' && user?.storage && (
                                    <Chip
                                        size="small"
                                        color="primary"
                                        variant="outlined"
                                        label={storageUsageLabel(user.storage)}
                                        sx={{ bgcolor: 'searchBar.background' }}
                                    />
                                )}
                            </ListItemButton>
                        </ListItem>
                    </Box>
                ))}
                {onFeedback && (
                    <ListItem disablePadding>
                        <ListItemButton
                            onClick={() => {
                                if (!isDesktop) onClose();
                                onFeedback();
                            }}
                        >
                            <ListItemIcon>
                                <FeedbackIcon />
                            </ListItemIcon>
                            <ListItemText primary="Feedbacks" />
                        </ListItemButton>
                    </ListItem>
                )}
            </List>
            <Divider />
            <Box
                sx={{
                    position: 'relative',
                    mt: 1,
                    mb: profileBottom,
                    flexShrink: 0,
                    transition: `margin-bottom ${TOAST_EXIT_MS}ms ease`,
                    '&:hover .MuiListItemButton-root': { bgcolor: accountAnchor ? 'action.selected' : 'action.hover' },
                }}
            >
                <ListItemButton
                    aria-label="Account options"
                    aria-haspopup="menu"
                    aria-expanded={Boolean(accountAnchor)}
                    onClick={(event) => setAccountAnchor(event.currentTarget)}
                    selected={Boolean(accountAnchor)}
                    sx={{ minWidth: 0, pr: 8 }}
                >
                    <Box sx={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <EmployeeAvatar
                            employeeId={user?.id}
                            src={user?.avatar_url}
                            sx={{ ...avatarSx, flexShrink: 0 }}
                        />
                        <Box sx={{ minWidth: 0, ml: 0.5 }}>
                            <Typography variant="body1" noWrap>
                                {shortenAppBarTitle(user?.name)}
                            </Typography>
                            <Typography variant="caption" component="p" noWrap sx={{ m: 0 }}>
                                {shortenAppBarSubtitle(user?.designation)}
                            </Typography>
                        </Box>
                    </Box>
                </ListItemButton>
                <Box
                    sx={{
                        position: 'absolute',
                        right: 0,
                        mr: 3,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        display: 'flex',
                    }}
                >
                    <TooltipButton
                        edge="end"
                        color={pinEnabled ? 'inherit' : 'error'}
                        aria-label={pinEnabled ? 'Lock' : 'Signout'}
                        label={pinEnabled ? 'Lock' : 'Signout'}
                        onClick={pinEnabled ? onLock : onSignout}
                        disabled={accountLoading || (!pinEnabled && signoutDisabled)}
                    >
                        {pinEnabled ? <LockIcon fontSize="inherit" /> : <SignoutIcon fontSize="inherit" />}
                    </TooltipButton>
                </Box>
            </Box>
            <OptionMenu
                anchor={accountAnchor}
                setAnchor={setAccountAnchor}
                items={[
                    {
                        id: 'build',
                        label: getBuildNumber() || '—',
                        icon: BuildIcon,
                        disabled: true,
                    },
                    { id: 'account', fetchOnClick: true, label: 'Preview', icon: ViewIcon, loading: accountLoading },
                    {
                        id: 'locking',
                        label: 'Locking',
                        icon: LockIcon,
                        items: pinEnabled
                            ? [
                                  {
                                      id: 'auto-lock',
                                      label: 'Auto Lock',
                                      icon: LockIcon,
                                      items: AUTO_LOCK_OPTIONS.map((option) => ({
                                          id: `auto-lock:${option.id}`,
                                          label: option.label,
                                          radio: sameAutoLock(option, autoLock),
                                          keepOpen: true,
                                      })),
                                  },
                                  { id: 'pin-change', label: 'Change PIN', icon: ChangePinIcon },
                                  { id: 'pin-remove', label: 'Remove PIN', icon: RemovePinIcon, color: 'error' },
                              ]
                            : [{ id: 'pin-setup', label: 'Setup PIN', icon: LockIcon }],
                    },
                    ...(pinEnabled
                        ? [
                              {
                                  id: 'signout',
                                  label: 'Signout',
                                  icon: SignoutIcon,
                                  color: 'error' as const,
                                  disabled: signoutDisabled,
                              },
                          ]
                        : []),
                ]}
                onClick={(item, ready) => {
                    if (item.disabled || item.loading || (item.id === 'signout' && signoutDisabled)) return;
                    const autoLockOption = AUTO_LOCK_OPTIONS.find(({ id }) => item.id === `auto-lock:${id}`);
                    if (autoLockOption) {
                        onAutoLockChange?.({ mode: autoLockOption.mode, ttl: autoLockOption.ttl });
                        return;
                    }
                    if (item.id === 'account') {
                        return onAccount(ready).finally(() => {
                            setAccountAnchor(null);
                            if (!isDesktop) onClose();
                        });
                    } else if (item.id === 'signout') {
                        setAccountAnchor(null);
                        onSignout();
                    } else if (item.id.startsWith('pin-')) {
                        setAccountAnchor(null);
                        if (item.id === 'pin-change') onPinChange?.();
                        if (item.id === 'pin-remove') onPinRemove?.();
                        if (item.id === 'pin-setup') onLock?.();
                    }
                }}
            />
        </Box>
    );

    if (isDesktop) {
        return (
            <Box
                sx={{
                    flexShrink: 0,
                    overflow: 'hidden',
                    position: 'relative',
                    width: open ? DESKTOP_DRAWER_WIDTH : 0,
                    transition: theme.transitions.create('width', {
                        easing: open ? theme.transitions.easing.easeOut : theme.transitions.easing.sharp,
                        duration: open
                            ? theme.transitions.duration.enteringScreen
                            : theme.transitions.duration.leavingScreen,
                    }),
                }}
            >
                <Box
                    sx={{
                        position: 'absolute',
                        right: 0,
                        top: 0,
                        bottom: 0,
                        width: DESKTOP_DRAWER_WIDTH,
                        bgcolor: 'background.paper',
                        borderRight: `1px solid ${theme.palette.divider}`,
                        overflow: 'hidden',
                    }}
                >
                    {content}
                </Box>
            </Box>
        );
    }

    return (
        <Drawer
            variant="temporary"
            open={open}
            onClose={onClose}
            ModalProps={{ keepMounted: true }}
            sx={{
                zIndex: (t) => t.zIndex.snackbar + 2,
                '& .MuiDrawer-paper': {
                    ...drawerPaperSx,
                    borderRight: `1px solid ${theme.palette.divider}`,
                },
            }}
        >
            {content}
        </Drawer>
    );
});
