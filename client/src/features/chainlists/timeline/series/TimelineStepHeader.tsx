import { Fragment, memo } from 'react';
import { Box } from '@mui/material';
import { StepSummary } from 'components';
import { useCalendarContext } from 'providers/CalendarProvider';
import { isOfficeClosed, isOnLeave } from 'utils/officeCalendar';
import { getCardWidth } from './ProjectTaskRow.model';
import { Connector } from './ProjectTaskRow';
import type { ChainlistStep } from 'features/chainlists/shared/series/BlueprintItem.types';

function HeaderStepCard({
    step,
    index,
    isDoerDisabled,
}: {
    step: ChainlistStep;
    index: number;
    isDoerDisabled: (id: string) => boolean;
}) {
    return (
        <Box
            sx={{
                width: getCardWidth(step),
                flexShrink: 0,
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 1,
                bgcolor: 'searchBar.background',
                p: 2,
            }}
        >
            <StepSummary number={index + 1} step={step} isDoerDisabled={isDoerDisabled} />
        </Box>
    );
}

export default memo(function TimelineStepHeader({ steps }: { steps: ChainlistStep[] }) {
    const calendar = useCalendarContext();
    const isDoerDisabled = (id: string) => {
        const today = new Date();
        return isOfficeClosed(calendar, today) || isOnLeave(calendar, id, today);
    };

    return (
        <Box sx={{ display: 'flex', alignItems: 'stretch', pr: '1px' }}>
            {steps.map((step, index) => (
                <Fragment key={step.id}>
                    <HeaderStepCard step={step} index={index} isDoerDisabled={isDoerDisabled} />
                    {index < steps.length - 1 && <Connector />}
                </Fragment>
            ))}
        </Box>
    );
});
