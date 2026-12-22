import { OptionMenu } from 'components';
import { STATUS_LABEL } from 'features/timetables/shared/utility/statusOptions';
import { TimetableItem, TimetableGrid } from 'features/timetables/shared/series';
import type { WeeksItemRecordProps } from './WeeksItemRecord.types';
import type { WeekDay } from 'features/timetables/shared/utility/types';
import { useWeeksItemRecordViewModel } from './WeeksItemRecord.viewmodel';
import { useModuleMode } from 'providers/AuthProvider';

export function WeeksItemRecord(props: WeeksItemRecordProps) {
    const { schedule, canWrite, resetKey, onModify, pendingIds } = props;
    const { writeLocked } = useModuleMode('TIMETABLES');
    const { menu, openMenu, setAnchor, runModify, menuItems, visibleDays } = useWeeksItemRecordViewModel(props);

    if (visibleDays.length === 0) return null;

    return (
        <>
            <OptionMenu
                anchor={menu?.anchor ?? null}
                setAnchor={setAnchor}
                items={menuItems}
                onClick={(item) => {
                    if (!menu) return;
                    const day = Number(menu.id) as WeekDay;
                    if (item.id === 'modify') runModify(day, onModify);
                }}
            />
            <TimetableGrid
                items={visibleDays}
                resetKey={resetKey}
                getKey={({ key }) => key}
                renderItem={({ key, label, dayLabel }, index) => (
                    <TimetableItem
                        key={key}
                        id={String(key)}
                        title={label}
                        dateLabel={dayLabel}
                        statusLabel={STATUS_LABEL[schedule[key]]}
                        isMenuOpen={menu?.id === String(key)}
                        disabled={!canWrite || writeLocked || (pendingIds?.has(String(key)) ?? false)}
                        index={index}
                        onMenuOpen={openMenu}
                    />
                )}
            />
        </>
    );
}
