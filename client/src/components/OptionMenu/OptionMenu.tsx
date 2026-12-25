import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import ChevronRightIcon from '@mui/icons-material/ChevronRightTwoTone';
import {
    Box,
    CircularProgress,
    Popover,
    MenuList,
    MenuItem,
    ListItemText,
    ListItemIcon,
    Switch,
    Radio,
} from '@mui/material';
import type { PopoverActions } from '@mui/material';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import type { OptionMenuItem, OptionMenuProps } from './OptionMenu.types';

const ACTION_DELAY_MS = 500;
const MENU_WIDTH = 200;
const SUBMENU_MAX_HEIGHT = '40vh';
const VIEWPORT_MARGIN = 16;

export default function OptionMenu({
    anchor,
    setAnchor,
    items,
    onClick,
    onClose,
    depth = 0,
    onPendingChange,
}: OptionMenuProps & { onPendingChange?: (pending: boolean) => void }) {
    const nested = depth > 0;
    const frozenItems = useFrozenWhileOpen(items, !!anchor);
    const actionRef = useRef<PopoverActions>(null);
    const [pendingItems, setPendingItems] = useState<{ id: string; anchor: HTMLElement }[]>([]);
    const actionAnchor = useRef(anchor);
    const isItemPending = (id: string) => pendingItems.some((item) => item.anchor === anchor && item.id === id);
    const [submenu, setSubmenu] = useState<{ id: string; anchor: HTMLElement } | null>(null);
    const [childPending, setChildPending] = useState(false);
    const pending = childPending || pendingItems.some((item) => item.anchor === anchor);
    const submenuItem = frozenItems.find((item) => item.id === submenu?.id);
    const bounds = nested ? anchor?.getBoundingClientRect() : undefined;
    const spaceLeft = bounds ? bounds.left - VIEWPORT_MARGIN : 0;
    const spaceRight = bounds ? window.innerWidth - bounds.right - VIEWPORT_MARGIN : MENU_WIDTH;
    const openLeft = spaceRight < MENU_WIDTH && spaceLeft > spaceRight;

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

    useEffect(() => {
        actionAnchor.current = anchor;
        return () => {
            actionAnchor.current = null;
        };
    }, [anchor]);

    useEffect(() => {
        onPendingChange?.(pending);
        return () => onPendingChange?.(false);
    }, [onPendingChange, pending]);

    const selectItem = async (item: OptionMenuItem) => {
        if (!anchor || item.disabled || item.loading || isItemPending(item.id)) return;
        if (item.toggle !== undefined || item.radio !== undefined) {
            await onClick(item, Promise.resolve());
            return;
        }
        const pending = { id: item.id, anchor };
        setPendingItems((current) => [...current, pending]);
        const ready = new Promise<void>((resolve) => window.setTimeout(resolve, ACTION_DELAY_MS));
        try {
            if (item.fetchOnClick) {
                await onClick(item, ready);
            } else {
                await ready;
                if (actionAnchor.current === anchor) await onClick(item, ready);
            }
        } finally {
            await ready;
            setPendingItems((current) => current.filter((action) => action !== pending));
        }
    };

    return (
        <>
            <Popover
                action={actionRef}
                open={Boolean(anchor)}
                anchorEl={anchor}
                marginThreshold={VIEWPORT_MARGIN}
                onClose={(_event, reason) => {
                    if (pending || frozenItems.some((i) => i.loading)) return;
                    setSubmenu(null);
                    setAnchor(null);
                    onClose?.(reason);
                }}
                disableRestoreFocus
                anchorOrigin={{
                    vertical: nested ? 'top' : 'bottom',
                    horizontal: openLeft ? 'left' : 'right',
                }}
                transformOrigin={{
                    vertical: 'top',
                    horizontal: nested && !openLeft ? 'left' : 'right',
                }}
                sx={{ zIndex: (t) => t.zIndex.tooltip + depth, ...(nested && { pointerEvents: 'none' }) }}
                slotProps={{
                    paper: {
                        sx: {
                            width: MENU_WIDTH,
                            maxWidth: `calc(100vw - ${2 * VIEWPORT_MARGIN}px)`,
                            ...(nested && { maxHeight: SUBMENU_MAX_HEIGHT }),
                            pointerEvents: 'auto',
                        },
                        onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
                            if (nested && !pending && event.key === 'ArrowLeft') {
                                event.preventDefault();
                                event.stopPropagation();
                                setAnchor(null);
                            }
                        },
                    },
                    transition: {
                        onEntered: (paper: HTMLElement) => {
                            if (document.activeElement === paper)
                                paper
                                    .querySelector<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])')
                                    ?.focus();
                        },
                    },
                }}
            >
                <MenuList autoFocusItem={nested}>
                    {frozenItems.map((item) => {
                        const loading = item.loading || isItemPending(item.id);
                        const disabled = item.disabled || loading;
                        return (
                            <MenuItem
                                key={item.id}
                                disabled={disabled}
                                selected={item.selected}
                                role={item.radio === undefined ? undefined : 'menuitemradio'}
                                aria-checked={item.radio}
                                aria-haspopup={item.items ? 'menu' : undefined}
                                aria-expanded={item.items ? submenu?.id === item.id : undefined}
                                onPointerMove={(event) => {
                                    if (
                                        event.pointerType !== 'mouse' ||
                                        (!event.movementX && !event.movementY) ||
                                        disabled ||
                                        childPending ||
                                        item.id === submenu?.id
                                    )
                                        return;
                                    setSubmenu(item.items ? { id: item.id, anchor: event.currentTarget } : null);
                                }}
                                onClick={(event) => {
                                    if (!childPending) {
                                        if (item.items) setSubmenu({ id: item.id, anchor: event.currentTarget });
                                        else if (!item.keepOpen) setSubmenu(null);
                                    }
                                    if (!item.items) void selectItem(item);
                                }}
                                onKeyDown={(event) => {
                                    if (item.items && !childPending && event.key === 'ArrowRight') {
                                        event.preventDefault();
                                        setSubmenu({ id: item.id, anchor: event.currentTarget });
                                    }
                                }}
                                sx={{
                                    minHeight: 'auto',
                                    ...(item.color && !disabled ? { color: `${item.color}.main` } : {}),
                                }}
                            >
                                {loading ? (
                                    <ListItemIcon>
                                        <CircularProgress size={18} aria-label={item.label} />
                                    </ListItemIcon>
                                ) : item.radio !== undefined ? (
                                    <ListItemIcon aria-hidden="true">
                                        <Radio
                                            checked={item.radio}
                                            disabled={disabled}
                                            size="small"
                                            slotProps={{ input: { tabIndex: -1 } }}
                                            sx={{ p: 0, pointerEvents: 'none' }}
                                        />
                                    </ListItemIcon>
                                ) : item.toggle !== undefined ? (
                                    <ListItemIcon>
                                        <Switch
                                            size="small"
                                            checked={item.toggle}
                                            disabled={disabled}
                                            onClick={(e) => e.stopPropagation()}
                                            onChange={() => {
                                                setSubmenu(null);
                                                void selectItem(item);
                                            }}
                                            sx={{ ml: '-10px' }}
                                        />
                                    </ListItemIcon>
                                ) : item.swatch ? (
                                    <ListItemIcon aria-hidden="true">
                                        <Box
                                            sx={{ width: 20, height: 20, borderRadius: '50%', bgcolor: item.swatch }}
                                        />
                                    </ListItemIcon>
                                ) : item.icon ? (
                                    <ListItemIcon sx={item.color && !item.disabled ? { color: 'inherit' } : undefined}>
                                        <item.icon fontSize="small" />
                                    </ListItemIcon>
                                ) : null}
                                <ListItemText>{item.label}</ListItemText>
                                {item.items && <ChevronRightIcon fontSize="small" />}
                            </MenuItem>
                        );
                    })}
                </MenuList>
            </Popover>
            {anchor && submenu && submenuItem?.items && (
                <OptionMenu
                    depth={depth + 1}
                    onPendingChange={setChildPending}
                    anchor={submenu.anchor}
                    setAnchor={(next) => {
                        if (!next) {
                            const trigger = submenu.anchor;
                            setSubmenu(null);
                            requestAnimationFrame(() => {
                                if (trigger.isConnected) trigger.focus();
                            });
                        }
                    }}
                    items={submenuItem.items}
                    onClick={async (item, ready) => {
                        try {
                            await onClick(item, ready);
                        } finally {
                            await ready;
                            if (!item.keepOpen) setSubmenu(null);
                        }
                    }}
                />
            )}
        </>
    );
}
