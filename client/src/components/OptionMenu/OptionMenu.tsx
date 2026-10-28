import { useEffect, useRef } from 'react';
import { CircularProgress, Popover, MenuList, MenuItem, ListItemText, ListItemIcon, Switch } from '@mui/material';
import type { PopoverActions } from '@mui/material';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import type { OptionMenuProps } from './OptionMenu.types';

export default function OptionMenu({ anchor, setAnchor, items, onClick }: OptionMenuProps) {
    const frozenItems = useFrozenWhileOpen(items, !!anchor);
    const actionRef = useRef<PopoverActions>(null);

    useEffect(() => {
        if (!anchor) return;
        let frameId: number;
        const tick = () => {
            actionRef.current?.updatePosition();
            frameId = requestAnimationFrame(tick);
        };
        frameId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frameId);
    }, [anchor]);

    return (
        <Popover
            action={actionRef}
            open={Boolean(anchor)}
            anchorEl={anchor}
            onClose={() => {
                if (frozenItems.some((i) => i.loading)) return;
                setAnchor(null);
            }}
            disableRestoreFocus
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            sx={{ zIndex: (t) => t.zIndex.tooltip }}
            slotProps={{ paper: { sx: { maxWidth: 200, width: '100%' } } }}
        >
            <MenuList>
                {frozenItems.map((item) => (
                    <MenuItem
                        key={item.id}
                        disabled={item.disabled || item.loading}
                        onClick={() => onClick(item)}
                        sx={{
                            minHeight: 'auto',
                            ...(item.color && !item.disabled && !item.loading ? { color: `${item.color}.main` } : {}),
                        }}
                    >
                        {item.loading ? (
                            <ListItemIcon>
                                <CircularProgress size={18} />
                            </ListItemIcon>
                        ) : item.toggle !== undefined ? (
                            <ListItemIcon>
                                <Switch
                                    size="small"
                                    checked={item.toggle}
                                    disabled={item.disabled || item.loading}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={() => onClick(item)}
                                    sx={{ ml: '-10px' }}
                                />
                            </ListItemIcon>
                        ) : item.icon ? (
                            <ListItemIcon sx={item.color && !item.disabled ? { color: 'inherit' } : undefined}>
                                <item.icon fontSize="small" />
                            </ListItemIcon>
                        ) : null}
                        <ListItemText>{item.label}</ListItemText>
                    </MenuItem>
                ))}
            </MenuList>
        </Popover>
    );
}
