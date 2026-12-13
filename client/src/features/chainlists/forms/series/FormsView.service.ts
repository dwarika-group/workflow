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
