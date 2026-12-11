import type { ReactElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import OptionMenu from 'components/OptionMenu/OptionMenu';
import type { OptionMenuProps } from 'components/OptionMenu/OptionMenu.types';

const hooks = vi.hoisted(() => ({ cursor: 0, values: [] as unknown[] }));
vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    useEffect: () => undefined,
    useRef: <T>(current: T) => ({ current }),
    useState: <T>(initial: T) => {
        const index = hooks.cursor++;
        if (index >= hooks.values.length) hooks.values[index] = initial;
        return [
            hooks.values[index],
            (next: T | ((value: T) => T)) => {
                hooks.values[index] =
                    typeof next === 'function' ? (next as (value: T) => T)(hooks.values[index] as T) : next;
            },
        ];
    },
}));
vi.mock('@mui/icons-material/ChevronRight', () => ({ default: () => null }));
vi.mock('@mui/material', () => ({
    CircularProgress: () => null,
    Popover: () => null,
    MenuList: () => null,
    MenuItem: () => null,
    ListItemText: () => null,
    ListItemIcon: () => null,
    Switch: () => null,
    Radio: () => null,
}));
vi.mock('hooks/useFrozenWhileOpen', () => ({ useFrozenWhileOpen: <T>(value: T) => value }));

afterEach(() => {
    hooks.values.length = 0;
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

it('disables each selected item only until its delay and any request have finished', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { setTimeout });
    let resolveRequest!: () => void;
    const request = new Promise<void>((resolve) => (resolveRequest = resolve));
    const onClick = vi.fn<OptionMenuProps['onClick']>((item) => (item.fetchOnClick ? request : undefined));
    const props: OptionMenuProps = {
        anchor: {} as HTMLElement,
        setAnchor: vi.fn(),
        items: [
            { id: 'preview', label: 'Preview', fetchOnClick: true },
            { id: 'edit', label: 'Edit' },
            { id: 'remove', label: 'Remove' },
            { id: 'reorder', label: 'Reorder', toggle: false },
        ],
        onClick,
    };
    type MenuItem = ReactElement<{ disabled?: boolean; onClick: (event: { currentTarget: HTMLElement }) => void }>;

    const render = () => {
        hooks.cursor = 0;
        const [popover] = OptionMenu(props).props.children as [
            ReactElement<{ children: ReactElement<{ children: MenuItem[] }> }>,
        ];
        return popover.props.children.props.children.map(({ props }) => props);
    };
    const click = (item: MenuItem['props']) => item.onClick({ currentTarget: props.anchor! });

    click(render()[3]!);
    expect(onClick).toHaveBeenCalledWith(props.items[3], expect.any(Promise));
    expect(render()[3]!.disabled).toBeFalsy();
    expect(vi.getTimerCount()).toBe(0);
    onClick.mockClear();

    click(render()[0]!);
    expect(onClick).toHaveBeenCalledOnce();
    expect(render().map((item) => !!item.disabled)).toEqual([true, false, false, false]);

    click(render()[1]!);
    expect(render().map((item) => !!item.disabled)).toEqual([true, true, false, false]);
    await vi.advanceTimersByTimeAsync(499);
    expect(onClick).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);
    expect(onClick).toHaveBeenCalledTimes(2);
    expect(render().map((item) => !!item.disabled)).toEqual([true, false, false, false]);

    resolveRequest();
    await vi.advanceTimersByTimeAsync(0);
    expect(render().map((item) => !!item.disabled)).toEqual([false, false, false, false]);
});

it('delays opted-in submenu actions while keeping the selected item open', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { setTimeout, innerWidth: 400 });
    const anchor = { getBoundingClientRect: () => ({ left: 10, right: 100 }) } as HTMLElement;
    const onClick = vi.fn<OptionMenuProps['onClick']>();
    const props: OptionMenuProps = {
        depth: 1,
        delayNestedActions: true,
        anchor,
        setAnchor: vi.fn(),
        items: [{ id: 'append-row', label: 'Row', keepOpen: true }],
        onClick,
    };
    type MenuItem = ReactElement<{ disabled?: boolean; onClick: (event: { currentTarget: HTMLElement }) => void }>;
    const render = () => {
        hooks.cursor = 0;
        const [popover] = OptionMenu(props).props.children as [
            ReactElement<{ children: ReactElement<{ children: MenuItem[] }> }>,
        ];
        return popover.props.children.props.children[0]!.props;
    };

    render().onClick({ currentTarget: anchor });
    expect(render().disabled).toBe(true);
    await vi.advanceTimersByTimeAsync(499);
    expect(onClick).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(onClick).toHaveBeenCalledWith(props.items[0], expect.any(Promise));
    expect(render().disabled).toBe(false);
    expect(props.setAnchor).not.toHaveBeenCalled();
});
