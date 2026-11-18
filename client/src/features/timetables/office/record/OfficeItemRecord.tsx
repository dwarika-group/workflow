import { OptionMenu, formatShortDate } from 'components';
import { STATUS_LABEL } from 'features/timetables/shared/utility/statusOptions';
import { TimetableItem, TimetableGrid, WithdrawConfirmDialog } from 'features/timetables/shared/series';
import type { OfficeItemRecordProps } from './OfficeItemRecord.types';
import { useOfficeItemRecordViewModel } from './OfficeItemRecord.viewmodel';
import { useModuleMode } from 'providers/AuthProvider';

export function OfficeItemRecord(props: OfficeItemRecordProps) {
    const { items, canWrite, onModify, onRemove, pendingAddIds } = props;
    const { writeLocked } = useModuleMode('TIMETABLES');
    const { menu, openMenu, closeMenu, setAnchor, runModify, withdrawTarget, setWithdrawTarget, isPast, menuItems } =
        useOfficeItemRecordViewModel(props);

    if (items.length === 0) return null;

    return (
        <>
            <WithdrawConfirmDialog
                isOpen={withdrawTarget !== null}
                description="Do you really want to remove this closure?"
                onCancel={() => setWithdrawTarget(null)}
                onConfirm={() => {
                    if (withdrawTarget) onRemove(withdrawTarget);
                    setWithdrawTarget(null);
                }}
            />
            <OptionMenu
                anchor={menu?.anchor ?? null}
                setAnchor={setAnchor}
                items={menuItems}
                onClick={(item) => {
                    if (!menu) return;
                    const id = menu.id;
                    if (item.id === 'modify') {
                        runModify(id, onModify);
                        return;
                    }
                    closeMenu();
                    if (item.id === 'withdraw') setWithdrawTarget(id);
                }}
            />
            <TimetableGrid
                items={items}
                hasFab={canWrite}
                getKey={(item) => item.id}
                renderItem={(item, index) => (
                    <TimetableItem
                        key={item.id}
                        id={item.id}
                        title={item.note}
                        dateLabel={formatShortDate(item.date)}
                        statusLabel={STATUS_LABEL[item.status]}
                        isMenuOpen={menu?.id === item.id}
                        disabled={
                            !canWrite || writeLocked || (pendingAddIds?.has(item.id) ?? false) || isPast(item.date)
                        }
                        index={index}
                        onMenuOpen={openMenu}
                    />
                )}
            />
        </>
    );
}
