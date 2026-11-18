import { memo } from 'react';
import {
    Box,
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
import LogoutIcon from '@mui/icons-material/LogoutTwoTone';
import { useIsDesktop } from 'hooks/useResponsive';
import { useMyPermissions, hasModuleAccess } from 'providers/AuthProvider';
import { useNavigationContext, MODULES } from 'routes/NavigationContext';
import { useMenuContext } from 'providers/MenuProvider';
import { DRAWER_WIDTH, paperSx } from './MainDrawerLayout.model';

interface MainDrawerLayoutProps {
    onLogout: () => void;
    logoutDisabled: boolean;
}

export default memo(function MainDrawerLayout({ onLogout, logoutDisabled }: MainDrawerLayoutProps) {
    const theme = useTheme();
    const isDesktop = useIsDesktop();
    const { page, navigate } = useNavigationContext();
    const { isOpen: open, close: onClose } = useMenuContext();
    const permissions = useMyPermissions();

    const navItems = MODULES.filter((m) => hasModuleAccess(permissions, m.permission));

    const content = (
        <Box sx={{ width: DRAWER_WIDTH, display: 'flex', flexDirection: 'column', height: '100%' }}>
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
            <List sx={{ flex: 1, overflow: 'auto' }}>
                {navItems.map((item, i) => (
                    <Box key={item.id}>
                        {i > 0 && item.group !== navItems[i - 1].group && <Divider sx={{ my: 1 }} />}
                        <ListItem disablePadding>
                            <ListItemButton
                                selected={page === item.id}
                                onClick={() => {
                                    navigate(item.id);
                                    if (!isDesktop) onClose();
                                }}
                            >
                                <ListItemIcon>
                                    <item.icon />
                                </ListItemIcon>
                                <ListItemText primary={item.label} />
                            </ListItemButton>
                        </ListItem>
                    </Box>
                ))}
                <Divider sx={{ my: 1 }} />
                <ListItem disablePadding>
                    <ListItemButton disabled={logoutDisabled} onClick={onLogout}>
                        <ListItemIcon>
                            <LogoutIcon />
                        </ListItemIcon>
                        <ListItemText primary="Logout" />
                    </ListItemButton>
                </ListItem>
            </List>
            {import.meta.env.VITE_COMMIT_ID && (
                <Box sx={{ p: 1.5 }}>
                    <Typography variant="caption" sx={{ color: 'text.disabled', display: 'block', lineHeight: 1 }}>
                        {(import.meta.env.VITE_COMMIT_ID as string).toUpperCase()}
                    </Typography>
                </Box>
            )}
        </Box>
    );

    if (isDesktop) {
        return (
            <Box
                sx={{
                    flexShrink: 0,
                    overflow: 'hidden',
                    position: 'relative',
                    width: open ? DRAWER_WIDTH : 0,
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
                        width: DRAWER_WIDTH,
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
                    ...paperSx,
                    borderRight: `1px solid ${theme.palette.divider}`,
                },
            }}
        >
            {content}
        </Drawer>
    );
});
