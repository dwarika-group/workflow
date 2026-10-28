import { OptionMenu, formatShortDate } from 'components';
import { STATUS_LABEL } from 'features/timetables/shared/utility/statusOptions';
import { TimetableItem, TimetableGrid } from 'features/timetables/shared/series';
import type { PublicItemRecordProps } from './PublicItemRecord.types';
import { usePublicItemRecordViewModel } from './PublicItemRecord.viewmodel';

export function PublicItemRecord(props: PublicItemRecordProps) {
    const { items, canWrite, onModify, pendingIds } = props;
    const { menu, openMenu, setAnchor, runModify, menuItems } = usePublicItemRecordViewModel(props);

    if (items.length === 0) return null;

    return (
        <>
            <OptionMenu
                anchor={menu?.anchor ?? null}
                setAnchor={setAnchor}
                items={menuItems}
                onClick={(item) => {
                    if (!menu) return;
                    const id = menu.id;
                    if (item.id === 'modify') runModify(id, onModify);
                }}
            />
            <TimetableGrid
                items={items}
                getKey={(h) => h.id}
                renderItem={(h, index) => (
                    <TimetableItem
                        key={h.id}
                        id={h.id}
                        title={h.name}
                        dateLabel={formatShortDate(h.date)}
                        statusLabel={STATUS_LABEL[h.status]}
                        isMenuOpen={menu?.id === h.id}
                        disabled={!canWrite || (pendingIds?.has(h.id) ?? false)}
                        index={index}
                        onMenuOpen={openMenu}
                    />
                )}
            />
        </>
    );
}
