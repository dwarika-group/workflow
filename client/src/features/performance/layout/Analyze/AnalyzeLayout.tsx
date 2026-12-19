import { DialogItemScope } from 'components/Dialog/DialogItemScope';
import { Box, Stack } from '@mui/material';
import { getResponsiveGridColumns } from 'layouts/grid.model';
import { PageLayout, useListBottomClearance } from 'layouts/PageLayout';
import EmptyVector from 'features/performance/shared/vector/EmptyVector';
import { LeaderboardView } from 'features/performance/leaderboard/series/LeaderboardView';
import { GradeCard } from 'features/performance/analyze/widget/GradeCard';
import { MetricCard } from 'features/performance/analyze/widget/MetricCard';
import { AttendanceAveragesCard, DialogInstances } from 'components';
import { AnalyzeDialog } from 'features/performance/analyze/dialog';
import { DiscreditDialog } from 'features/performance/discredit/dialog';
import { DiscreditItemRecord } from 'features/performance/discredit/record';
import { DisputeItemRecord } from 'features/performance/disputes/record';
import { useAnalyzeLayoutViewModel } from './AnalyzeLayout.viewmodel';
import { APP_SPACING } from 'config/theme';

export default function AnalyzeLayout() {
    const {
        canWrite,
        writeLocked,
        employee,
        filterEmployee,
        filterEmployeeOptions,
        range,
        date,
        result,
        reportKey,
        filterDialog,
        tab,
        setTab,
        discreditDialog,
        discreditInputsOf,
        handleSaveDiscredits,
        hasDialogDiscredit,
        pendingDiscreditIds,
        handleApply,
        handleOpenDiscreditDialog,
        handleEditDiscredit,
        handleWithdrawDiscredit,
        handleDiscreditSearchLoadMore,
        leaderboardEntries,
        leaderboardHasNext,
        handleLeaderboardLoadMore,
        displayDiscredits,
        discreditHasNext,
        displayDisputes,
        disputesHasNext,
        handleDisputesLoadMore,
        rangeLabel,
        navTabs,
    } = useAnalyzeLayoutViewModel();
    const fabClearancePx = useListBottomClearance(true);

    return (
        <PageLayout
            placeholder={
                tab === 'LEADERBOARD'
                    ? {
                          show: !leaderboardEntries.length,
                          vector: <EmptyVector />,
                          title: 'No rankings yet',
                          readModeDescription: 'Top performers will appear here',
                      }
                    : tab === 'ANALYZE' && !result
                      ? {
                            show: true,
                            vector: <EmptyVector />,
                            title: 'Nothing here yet',
                            readModeDescription: 'Tap + to create a report',
                            writeModeDescription: 'Tap + to create a report',
                            canWrite,
                        }
                      : tab === 'DISPUTES' && displayDisputes.length === 0
                        ? {
                              show: true,
                              vector: <EmptyVector />,
                              title: 'No disputes',
                              readModeDescription: 'Disputed tasks will appear here',
                              writeModeDescription: 'Disputed tasks will appear here',
                              canWrite,
                          }
                        : tab === 'DISCREDITS' && displayDiscredits.length === 0
                          ? {
                                show: true,
                                vector: <EmptyVector />,
                                title: 'No discredits',
                                readModeDescription: 'Discredits will appear here',
                                writeModeDescription: 'Tap + to add a discredit',
                                canWrite,
                            }
                          : { show: false }
            }
            fab={{
                show: tab === 'ANALYZE' || (tab === 'DISCREDITS' && canWrite && !!employee),
                disabled: tab === 'DISCREDITS' && writeLocked,
                tooltip: `Create ${tab === 'ANALYZE' ? 'report' : 'discredit'}`,
                onClick: tab === 'ANALYZE' ? () => filterDialog.open(null) : handleOpenDiscreditDialog,
            }}
            nav={{ tabs: navTabs, value: tab, onChange: setTab }}
            disableScroll={tab === 'LEADERBOARD' || tab === 'DISPUTES' || tab === 'DISCREDITS'}
            overlay={
                <>
                    <DialogInstances of={filterDialog}>
                        {(_, { isOpen, close }) => (
                            <AnalyzeDialog
                                isOpen={isOpen}
                                employeeOptions={filterEmployeeOptions}
                                initial={{ employee: filterEmployee, range, date }}
                                canChangeEmployee={canWrite && !writeLocked}
                                onApply={(emp, rng, dt) => handleApply(emp, rng, dt, close)}
                                onCancel={close}
                            />
                        )}
                    </DialogInstances>
                    <DialogInstances of={discreditDialog} live={discreditInputsOf}>
                        {(instance, { isOpen, close, live }) => (
                            <DialogItemScope present={hasDialogDiscredit(instance)}>
                                <DiscreditDialog
                                    isOpen={isOpen}
                                    title={`${instance.mode === 'edit' ? 'Edit' : 'Create'} discredit`}
                                    initialInputs={live ?? undefined}
                                    forceEnable={instance.forceEnable}
                                    isModify={instance.mode === 'edit'}
                                    serverFieldErrors={instance.serverErrors}
                                    onClose={close}
                                    onSave={(items) => handleSaveDiscredits(items, instance, close)}
                                />
                            </DialogItemScope>
                        )}
                    </DialogInstances>
                </>
            }
        >
            {tab === 'LEADERBOARD' && leaderboardEntries.length > 0 && (
                <LeaderboardView
                    entries={leaderboardEntries}
                    hasNextPage={leaderboardHasNext}
                    onLoadMore={handleLeaderboardLoadMore}
                />
            )}
            {tab === 'ANALYZE' && result && employee && (
                <Box sx={{ px: APP_SPACING }}>
                    <Stack key={reportKey} spacing={APP_SPACING} sx={{ pt: APP_SPACING, pb: `${fabClearancePx}px` }}>
                        <GradeCard
                            employee={employee}
                            grade={result.grade}
                            rangeLabel={rangeLabel}
                            startDate={result.startDate}
                            endDate={result.endDate}
                            index={0}
                        />
                        <Box
                            sx={{
                                display: 'grid',
                                gridTemplateColumns: getResponsiveGridColumns(260, 'auto-fit'),
                                gap: APP_SPACING,
                            }}
                        >
                            <MetricCard title="Received" {...result.received} index={1} />
                            <MetricCard title="Delegated" {...result.delegated} index={2} />
                        </Box>
                        {result.attendance.map((d, i) => (
                            <AttendanceAveragesCard
                                key={`${d.name}:${i}`}
                                title={d.name}
                                summary={d.summary}
                                index={3 + i}
                            />
                        ))}
                    </Stack>
                </Box>
            )}
            {tab === 'DISPUTES' && displayDisputes.length > 0 && (
                <DisputeItemRecord
                    disputes={displayDisputes}
                    hasNextPage={disputesHasNext}
                    onReachedEnd={handleDisputesLoadMore}
                />
            )}
            {tab === 'DISCREDITS' && displayDiscredits.length > 0 && (
                <DiscreditItemRecord
                    discredits={displayDiscredits}
                    onEdit={(id) => handleEditDiscredit(employee!.id, id)}
                    onWithdraw={(id) => handleWithdrawDiscredit(employee!.id, id)}
                    pendingAddIds={pendingDiscreditIds}
                    canWrite={canWrite}
                    hasFab={canWrite && !!employee}
                    hasNextPage={discreditHasNext}
                    onReachedEnd={handleDiscreditSearchLoadMore}
                />
            )}
        </PageLayout>
    );
}
