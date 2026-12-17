import { useEffect, useState } from 'react';
import type { EmployeeFormData } from 'providers/EmployeeProvider';
import { BLOOD_GROUP_OPTIONS, renderIdCard } from './EmployeeDialog.model';

export function useEmployeeIdCard(
    form: EmployeeFormData | null,
    employeeId: string | null | undefined,
    ownerId: string | null,
) {
    const [result, setResult] = useState<{
        employeeId: string | null | undefined;
        form: EmployeeFormData;
        image: string | null;
    } | null>(null);

    useEffect(() => {
        if (!form?.photo_url) return;

        let active = true;
        void renderIdCard(form, form.photo_url, ownerId)
            .then((blob) => {
                if (active) setResult({ employeeId, form, image: URL.createObjectURL(blob) });
            })
            .catch(() => {
                if (active) setResult({ employeeId, form, image: null });
            });

        return () => {
            active = false;
        };
    }, [form, employeeId, ownerId]);

    useEffect(
        () => () => {
            if (result?.image) URL.revokeObjectURL(result.image);
        },
        [result],
    );

    if (!form || !result || result.employeeId !== employeeId) return undefined;
    if (!result.image) return null;

    const { name, designation, phone, email, blood_group } = result.form;
    const bloodGroup = BLOOD_GROUP_OPTIONS.find(({ value }) => value === blood_group)?.label ?? blood_group;
    return {
        image: result.image,
        alt: `ID card for ${name}, ${designation}. Phone ${phone}. Email ${email}. Blood group ${bloodGroup}.`,
    };
}
