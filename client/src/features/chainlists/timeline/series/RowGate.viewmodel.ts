import { createContext, useContext } from 'react';
import { COMPLETE_STAGE, isUnitBuilt } from './ProgressiveRow.model';
import type { RowStage } from './ProgressiveRow.model';

export const RowStageContext = createContext<RowStage>(COMPLETE_STAGE);

export function useRowUnitBuilt(unit: number): boolean {
    return isUnitBuilt(useContext(RowStageContext), unit);
}
