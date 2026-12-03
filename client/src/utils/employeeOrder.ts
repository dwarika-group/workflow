interface NamedEmployee {
    department?: string | null;
    name: string;
}

export const compareEmployeesByDepartmentAndName = (a: NamedEmployee, b: NamedEmployee): number =>
    (a.department ?? '').localeCompare(b.department ?? '') || a.name.localeCompare(b.name);
