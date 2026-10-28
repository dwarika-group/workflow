import type { Employee } from 'providers/EmployeeProvider';
import type { ModuleId } from './NavigationContext.model';

export type { ModuleId };

export interface NavigationParams {
    performanceEmployee?: Employee;
    attendanceEmployee?: Employee;
}

export interface NavigationContextValue {
    page: ModuleId;
    params: NavigationParams;
    navigate: (page: ModuleId, params?: NavigationParams) => void;
}
