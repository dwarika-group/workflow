import { Box, Stack } from '@mui/material';
import { PageLayout, useListBottomClearance } from 'layouts/PageLayout';
import EmptyVector from 'features/performance/shared/vector/EmptyVector';
import { GradeCard } from 'features/performance/analyze/widget/GradeCard';
import { MetricCard } from 'features/performance/analyze/widget/MetricCard';
import { AttendanceCard } from 'features/performance/analyze/widget/AttendanceCard';
import { AnalyzeDialog } from 'features/performance/analyze/dialog';
import { DiscreditDialog } from 'features/performance/discredit/dialog';
import { DiscreditItemRecord } from 'features/performance/discredit/record';
import { DetailItemRecord } from 'features/performance/details/record';
import { useAnalyzeLayoutViewModel } from './AnalyzeLayout.viewmodel';
import { APP_SPACING } from 'config/theme';

export default function AnalyzeLayout() {
    const {
        canWrite,
        writeLocked,
        isBusy,
        employee,
        selfEmployee,
        filterEmployeeOptions,
        range,
        date,
        result,
        history,
        attendance,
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
        animKey,
        handleApply,
        handleOpenDiscreditDialog,
        handleDiscreditsSaved,
        handleEditDiscredit,
        handleDiscreditEdited,
        handleWithdrawDiscredit,
        handleDiscreditSearchLoadMore,
        displayGrade,
        displayDiscredits,
        discreditHasNext,
        displayDetails,
        detailsHasNext,
        handleDetailsLoadMore,
        assignedColor,
        completedColor,
        missedColor,
        rangeLabel,
        navTabs,
    } = useAnalyzeLayoutViewModel();
    const fabClearancePx = useListBottomClearance(true);

    return (
        <PageLayout
            placeholder={
                tab === 'ANALYZE' && (isBusy || !(result && history))
                    ? {
                          show: true,
                          vector: <EmptyVector />,
                          title: 'Nothing here yet',
                          readModeDescription: 'Generated reports appear here',
                          writeModeDescription: 'Tap + to generate a performance report',
                          canWrite,
                      }
                    : tab === 'DETAILS' && displayDetails.length === 0
                      ? {
                            show: true,
                            vector: <EmptyVector />,
                            title: 'No pending tasks',
                            readModeDescription: 'No pending or delayed tasks in this period',
                            writeModeDescription: 'No pending or delayed tasks in this period',
                            canWrite,
                        }
                      : tab === 'DISCREDITS' && displayDiscredits.length === 0
                        ? {
                              show: true,
                              vector: <EmptyVector />,
                              title: 'No discredits',
                              readModeDescription: 'Tap + to add a discredit',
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
            disableScroll={tab === 'DETAILS' || tab === 'DISCREDITS'}
            overlay={
                <>
                    <AnalyzeDialog
                        isOpen={filterOpen}
                        employeeOptions={filterEmployeeOptions}
                        initial={{ employee: employee ?? selfEmployee, range, date }}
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
            {tab === 'ANALYZE' && result && history && employee && (
                <Box sx={{ px: APP_SPACING }}>
                    <Stack key={animKey} spacing={APP_SPACING} sx={{ pt: APP_SPACING, pb: `${fabClearancePx}px` }}>
                        <GradeCard
                            employee={employee}
                            grade={displayGrade}
                            rangeLabel={rangeLabel}
                            startDate={result.startDate}
                            endDate={result.endDate}
                            index={0}
                        />
                        <Box
                            sx={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))',
                                gap: APP_SPACING,
                            }}
                        >
                            <MetricCard
                                title="Assignments"
                                assigned={result.kraAssigned}
                                completed={result.kpiDone}
                                score={result.score1}
                                assignedColor={assignedColor}
                                completedColor={completedColor}
                                missedColor={missedColor}
                                index={1}
                            />
                            <MetricCard
                                title="Deadlines"
                                assigned={result.kraDone}
                                completed={result.kpiBeforeTime}
                                score={result.score2}
                                assignedColor={assignedColor}
                                completedColor={completedColor}
                                missedColor={missedColor}
                                index={2}
                            />
                        </Box>
                        {attendance?.map((d, i) => (
                            <AttendanceCard key={d.id} deviceName={d.name} summary={d.summary} index={3 + i} />
                        ))}
                    </Stack>
                </Box>
            )}
            {tab === 'DETAILS' && displayDetails.length > 0 && (
                <DetailItemRecord
                    details={displayDetails}
                    hasNextPage={detailsHasNext}
                    onReachedEnd={handleDetailsLoadMore}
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
