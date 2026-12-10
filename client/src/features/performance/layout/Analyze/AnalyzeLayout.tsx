import { Box, Stack } from '@mui/material';
import { getResponsiveGridColumns } from 'layouts/grid.model';
import { PageLayout, useListBottomClearance } from 'layouts/PageLayout';
import EmptyVector from 'features/performance/shared/vector/EmptyVector';
import { LeaderboardView } from 'features/performance/leaderboard/series/LeaderboardView';
import { GradeCard } from 'features/performance/analyze/widget/GradeCard';
import { MetricCard } from 'features/performance/analyze/widget/MetricCard';
import { AttendanceAveragesCard } from 'components';
import { AnalyzeDialog } from 'features/performance/analyze/dialog';
import { DiscreditDialog } from 'features/performance/discredit/dialog';
import { DiscreditItemRecord } from 'features/performance/discredit/record';
import { DisputeItemRecord } from 'features/performance/disputes/record';
import { useAnalyzeLayoutViewModel } from './AnalyzeLayout.viewmodel';
import { computeEndDate } from 'features/performance/analyze/utility/ranges';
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
        filterOpen,
        setFilterOpen,
        tab,
        setTab,
        discreditDialogTarget,
        setDiscreditDialogTarget,
        discreditForceEnable,
        liveDiscreditInitialInputs,
        discreditServerErrors,
        pendingDiscreditIds,
        handleApply,
        handleOpenDiscreditDialog,
        handleDiscreditsSaved,
        handleEditDiscredit,
        handleDiscreditEdited,
        handleWithdrawDiscredit,
        handleDiscreditSearchLoadMore,
        leaderboardEntries,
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
            header={
                employee && (tab === 'DISPUTES' || tab === 'DISCREDITS') ? (
                    <Box sx={{ px: APP_SPACING, pt: APP_SPACING, flexShrink: 0 }}>
                        <GradeCard
                            employee={employee}
                            rangeLabel={tab === 'DISPUTES' ? rangeLabel : undefined}
                            startDate={tab === 'DISPUTES' ? date.format('DD/MM/YYYY') : undefined}
                            endDate={
                                tab === 'DISPUTES' ? computeEndDate(range.value, date).format('DD/MM/YYYY') : undefined
                            }
                        />
                    </Box>
                ) : undefined
            }
            placeholder={
                tab === 'LEADERBOARD'
                    ? {
                          show: leaderboardEntries?.length === 0,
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
                onClick: tab === 'ANALYZE' ? () => setFilterOpen(true) : handleOpenDiscreditDialog,
            }}
            nav={{ tabs: navTabs, value: tab, onChange: setTab }}
            disableScroll={tab === 'LEADERBOARD' || tab === 'DISPUTES' || tab === 'DISCREDITS'}
            overlay={
                <>
                    <AnalyzeDialog
                        isOpen={filterOpen}
                        employeeOptions={filterEmployeeOptions}
                        initial={{ employee: filterEmployee, range, date }}
                        canChangeEmployee={canWrite && !writeLocked}
                        onApply={handleApply}
                        onCancel={() => setFilterOpen(false)}
                    />
                    <DiscreditDialog
                        isOpen={discreditDialogTarget !== null}
                        title={`${discreditDialogTarget?.mode === 'edit' ? 'Edit' : 'Create'} discredit`}
                        initialInputs={liveDiscreditInitialInputs ?? undefined}
                        forceEnable={discreditForceEnable}
                        isModify={discreditDialogTarget?.mode === 'edit'}
                        serverFieldErrors={discreditServerErrors}
                        onClose={() => setDiscreditDialogTarget(null)}
                        onSave={discreditDialogTarget?.mode === 'edit' ? handleDiscreditEdited : handleDiscreditsSaved}
                    />
                </>
            }
        >
            {tab === 'LEADERBOARD' && leaderboardEntries && <LeaderboardView entries={leaderboardEntries} />}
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
