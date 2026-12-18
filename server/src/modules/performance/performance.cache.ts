import { dropCachedPattern } from 'util/cacheBuild.util';
import { DISPUTES_ALL_PATTERN } from './disputes/disputes.constants';

export const invalidateAllDisputes = (): Promise<void> => dropCachedPattern(DISPUTES_ALL_PATTERN);

export const invalidatePerformanceSearches = (): Promise<void> => dropCachedPattern('v1:performance:*:search:*');
