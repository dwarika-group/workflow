import { Fragment, memo } from 'react';
import { Box } from '@mui/material';
import { StepSummary } from 'components';
import { getCardWidth } from './ProjectTaskRow.model';
import { Connector } from './ProjectTaskRow';
import type { ChainlistStep } from 'features/chainlists/shared/series/BlueprintItem.types';

function HeaderStepCard({ step, index }: { step: ChainlistStep; index: number }) {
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
            <StepSummary number={index + 1} step={step} />
        </Box>
    );
}

export default memo(function TimelineStepHeader({ steps }: { steps: ChainlistStep[] }) {
    return (
        <Box sx={{ display: 'flex', alignItems: 'stretch', pr: '1px' }}>
            {steps.map((step, index) => (
                <Fragment key={step.id}>
                    <HeaderStepCard step={step} index={index} />
                    {index < steps.length - 1 && <Connector />}
                </Fragment>
            ))}
        </Box>
    );
});
