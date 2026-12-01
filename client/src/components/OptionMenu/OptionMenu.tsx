import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { LinearProgress, Popover, MenuList, MenuItem, ListItemText, ListItemIcon, Switch } from '@mui/material';
import type { PopoverActions } from '@mui/material';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import type { OptionMenuItem, OptionMenuProps } from './OptionMenu.types';

const ACTION_DELAY_MS = 500;
const MENU_WIDTH = 200;
const VIEWPORT_MARGIN = 16;

export default function OptionMenu({ anchor, setAnchor, items, onClick, onClose, nested = false }: OptionMenuProps) {
    const frozenItems = useFrozenWhileOpen(items, !!anchor);
    const actionRef = useRef<PopoverActions>(null);
    const [pendingItem, setPendingItem] = useState<{ id: string; anchor: HTMLElement } | null>(null);
    const actionAnchor = useRef(anchor);
    const isPending = pendingItem !== null && pendingItem.anchor === anchor;
    const [submenu, setSubmenu] = useState<{ id: string; anchor: HTMLElement } | null>(null);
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

    const selectItem = async (item: OptionMenuItem) => {
        if (!anchor || isPending) return;
        if (nested) {
            await onClick(item, Promise.resolve());
            return;
        }
        const pending = { id: item.id, anchor };
        setPendingItem(pending);
        const ready = new Promise<void>((resolve) => window.setTimeout(resolve, ACTION_DELAY_MS));
        try {
            if (item.fetchOnClick) {
                await Promise.all([onClick(item, ready), ready]);
            } else {
                await ready;
                if (actionAnchor.current === anchor) await onClick(item, ready);
            }
        } finally {
            setPendingItem((current) => (current === pending ? null : current));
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
                    if (isPending || frozenItems.some((i) => i.loading)) return;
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
                sx={{ zIndex: (t) => t.zIndex.tooltip + Number(nested), ...(nested && { pointerEvents: 'none' }) }}
                slotProps={{
                    paper: {
                        sx: {
                            width: MENU_WIDTH,
                            maxWidth: `calc(100vw - ${2 * VIEWPORT_MARGIN}px)`,
                            pointerEvents: 'auto',
                        },
                        onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
                            if (nested && event.key === 'ArrowLeft') {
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
                                    .querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')
                                    ?.focus();
                        },
                    },
                }}
            >
                <MenuList autoFocusItem={nested}>
                    {frozenItems.map((item) => (
                        <MenuItem
                            key={item.id}
                            disabled={item.disabled || item.loading || isPending}
                            aria-haspopup={item.items ? 'menu' : undefined}
                            aria-expanded={item.items ? submenu?.id === item.id : undefined}
                            onPointerMove={(event) => {
                                if (
                                    event.pointerType !== 'mouse' ||
                                    (!event.movementX && !event.movementY) ||
                                    isPending ||
                                    item.disabled ||
                                    item.loading ||
                                    item.id === submenu?.id
                                )
                                    return;
                                setSubmenu(item.items ? { id: item.id, anchor: event.currentTarget } : null);
                            }}
                            onClick={(event) => {
                                if (item.items) setSubmenu({ id: item.id, anchor: event.currentTarget });
                                else if (!item.keepOpen) setSubmenu(null);
                                if (!item.items) void selectItem(item);
                            }}
                            onKeyDown={(event) => {
                                if (item.items && event.key === 'ArrowRight') {
                                    event.preventDefault();
                                    setSubmenu({ id: item.id, anchor: event.currentTarget });
                                }
                            }}
                            sx={{
                                minHeight: 'auto',
                                position: 'relative',
                                ...(item.color && !item.disabled && !item.loading
                                    ? { color: `${item.color}.main` }
                                    : {}),
                            }}
                        >
                            {item.toggle !== undefined ? (
                                <ListItemIcon>
                                    <Switch
                                        size="small"
                                        checked={item.toggle}
                                        disabled={item.disabled || item.loading || isPending}
                                        onClick={(e) => e.stopPropagation()}
                                        onChange={() => {
                                            setSubmenu(null);
                                            void selectItem(item);
                                        }}
                                        sx={{ ml: '-10px' }}
                                    />
                                </ListItemIcon>
                            ) : item.icon ? (
                                <ListItemIcon sx={item.color && !item.disabled ? { color: 'inherit' } : undefined}>
                                    <item.icon fontSize="small" />
                                </ListItemIcon>
                            ) : null}
                            <ListItemText>{item.label}</ListItemText>
                            {item.items && <ChevronRightIcon fontSize="small" />}
                            {(item.loading || (isPending && pendingItem?.id === item.id)) && (
                                <LinearProgress
                                    aria-label={item.label}
                                    sx={{ position: 'absolute', inset: 'auto 0 0' }}
                                />
                            )}
                        </MenuItem>
                    ))}
                </MenuList>
            </Popover>
            {anchor && submenu && submenuItem?.items && (
                <OptionMenu
                    nested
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
                    onClick={(item, ready) => {
                        if (!item.keepOpen) setSubmenu(null);
                        return onClick(item, ready);
                    }}
                />
            )}
        </>
    );
}
