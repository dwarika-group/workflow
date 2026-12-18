import { dropCachedPattern } from 'util/cacheBuild.util';
import { DISPUTES_ALL_PATTERN } from './disputes/disputes.constants';
import { PERFORMANCE_SEARCH_PATTERN } from './performance.constants';

export const invalidateAllDisputes = (): Promise<void> => dropCachedPattern(DISPUTES_ALL_PATTERN);

export const invalidatePerformanceSearches = (): Promise<void> => dropCachedPattern(PERFORMANCE_SEARCH_PATTERN);
