import { OptionMenu } from 'components';
import { VirtualizedGrid } from 'layouts';
import { ConfirmDialog, DateDialog } from 'components';
import { useCalendarContext } from 'providers/CalendarProvider';
import { ChecklistItem } from 'features/checklists/series/Main';
import type { Dayjs } from 'dayjs';
import dayjs from 'utils/dayjs';
import type { ChecklistItemRecordProps, MenuActionPayload } from './ChecklistItemRecord.types';
import { GRID_MIN } from './ChecklistItemRecord.model';
import { useChecklistItemRecordViewModel } from './ChecklistItemRecord.viewmodel';

export default function ChecklistItemRecord({
    items,
    currentUserId,
    disabledIds,
    pendingAddIds,
    hasFab,
    hasNextPage,
    onReachedEnd,
    onCheckAction,
    onMenuAction,
}: ChecklistItemRecordProps) {
    const { closedDates, leaveDates } = useCalendarContext();
    const { pendingConfirm, setPendingConfirm, menu, setMenu, setAnchor, menuItems, handleMenuOpen } =
        useChecklistItemRecordViewModel(items, currentUserId, pendingAddIds);
    const postponing =
        pendingConfirm?.type === 'postpone' ? items.find((item) => item.id === pendingConfirm.id) : undefined;
    const postponingDoerId = postponing?.kind === 'delegated' ? postponing.doer_id : currentUserId;

    return (
        <>
            <ConfirmDialog
                isOpen={
                    pendingConfirm?.type === 'withdraw' ||
                    pendingConfirm?.type === 'discontinue' ||
                    pendingConfirm?.type === 'revision'
                }
                description={
                    pendingConfirm?.type === 'discontinue'
                        ? 'Do you really want to discontinue this rule?'
                        : pendingConfirm?.type === 'revision'
                          ? 'Do you really want to request a revision?'
                          : 'Do you really want to withdraw this task?'
                }
                onCancel={() => setPendingConfirm(null)}
                onConfirm={() => {
                    if (!pendingConfirm) return;
                    onMenuAction(pendingConfirm);
                    setPendingConfirm(null);
                }}
            />
            <DateDialog
                isOpen={Boolean(postponing)}
                afterDate={postponing ? dayjs(postponing.planned_at) : undefined}
                shouldDisableDate={(day) => {
                    const date = day.format('YYYY-MM-DD');
                    return closedDates.has(date) || (leaveDates.get(date)?.has(postponingDoerId) ?? false);
                }}
                onCancel={() => setPendingConfirm(null)}
                onConfirm={(date: Dayjs) => {
                    if (!pendingConfirm) return;
                    onMenuAction({ ...pendingConfirm, date: date.toISOString() });
                    setPendingConfirm(null);
                }}
            />
            <OptionMenu
                anchor={menu?.anchor ?? null}
                setAnchor={setAnchor}
                items={menuItems}
                onClick={(item) => {
                    if (!menu) return;
                    setMenu(null);
                    const actionId = item.id === 'discontinue' && menu.repeatingId ? menu.repeatingId : menu.id;
                    setPendingConfirm({ id: actionId, type: item.id as MenuActionPayload['type'] });
                }}
            />
            <VirtualizedGrid
                items={items}
                minItemWidth={GRID_MIN}
                hasFab={hasFab}
                getKey={(item) => item.id}
                hasNextPage={hasNextPage}
                onLoadMore={onReachedEnd}
                renderItem={(item, index) => (
                    <ChecklistItem
                        key={item.id}
                        item={item}
                        isDisabled={disabledIds.has(item.id) || pendingAddIds.has(item.id)}
                        isMenuOpen={menu?.id === item.id}
                        currentUserId={currentUserId}
                        index={index}
                        onCheckAction={onCheckAction}
                        onMenuOpen={handleMenuOpen}
                    />
                )}
            />
        </>
    );
}
