import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Box } from '@mui/material';
import { getEntranceAnimationSx } from 'components';
import { RowStageContext } from './RowGate.viewmodel';
import { BUILD_FRAME_BUDGET_MS, EMPTY_STAGE, createBuildScheduler, isSameStage } from './ProgressiveRow.model';

const scheduler = createBuildScheduler({
    now: () => performance.now(),
    requestFrame: (callback) => {
        requestAnimationFrame(callback);
    },
    flush: (work) => flushSync(work),
    frameBudgetMs: BUILD_FRAME_BUDGET_MS,
});

interface ProgressiveRowProps {
    rowKey: string;
    index: number;
    total: number;
    children: ReactNode;
}

export default function ProgressiveRow({ rowKey, index, total, children }: ProgressiveRowProps) {
    const [stage, setStage] = useState(EMPTY_STAGE);
    const totalRef = useRef(total);

    useEffect(() => {
        totalRef.current = total;
    });

    useEffect(
        () =>
            scheduler.register(
                rowKey,
                () => totalRef.current,
                (next) => setStage((current) => (current.complete || isSameStage(current, next) ? current : next)),
            ),
        [rowKey],
    );

    return (
        <Box sx={getEntranceAnimationSx(index)}>
            <RowStageContext.Provider value={stage}>{children}</RowStageContext.Provider>
        </Box>
    );
}
