import { mergeById } from 'utils/pagination';
import { ApiEndpoint, apiCall, throwOnFailure } from 'services/apiClient';
import type { SearchFilters } from 'providers/LayoutProvider';
import type { FormsPage } from './FormsView.types';

export async function fetchForms(order: SearchFilters['order'], page: number, q: string): Promise<FormsPage> {
    const endpoint = q ? ApiEndpoint.chainlist.formsSearch : ApiEndpoint.chainlist.formsList;
    const result = await apiCall<FormsPage>(endpoint, {
        query: { order, page: String(page), ...(q && { q }) },
    });
    if (!result.success || !result.data) throwOnFailure(result, 'Failed to load forms');
    return result.data!;
}

export async function reloadFormsPages(
    fetchPage: (page: number) => Promise<FormsPage>,
    throughPage: number,
    isCurrent: () => boolean,
): Promise<FormsPage | null> {
    let refreshed: FormsPage | null = null;
    let items: FormsPage['items'] = [];
    for (let page = 1; page <= throughPage && isCurrent(); page++) {
        const result = await fetchPage(page);
        if (!isCurrent()) return null;
        items = mergeById(items, result.items);
        refreshed = { ...result, items };
        if (!result.pagination.has_next) break;
    }
    return refreshed;
}
