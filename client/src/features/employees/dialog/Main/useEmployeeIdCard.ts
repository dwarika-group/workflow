import { useEffect, useState } from 'react';
import type { EmployeeFormData } from 'providers/EmployeeProvider';
import { avatarUrlToPhotoUrl, BLOOD_GROUP_OPTIONS, renderIdCard } from './EmployeeDialog.model';

export function useEmployeeIdCard(form: EmployeeFormData | null, ownerId: string | null) {
    const [result, setResult] = useState<{ form: EmployeeFormData; image: string | null } | null>(null);

    useEffect(() => {
        if (!form?.avatar_url) return;

        let active = true;
        let image: string | undefined;
        void renderIdCard(form, avatarUrlToPhotoUrl(form.avatar_url), ownerId)
            .then((blob) => {
                if (!active) return;
                image = URL.createObjectURL(blob);
                setResult({ form, image });
            })
            .catch(() => {
                if (active) setResult({ form, image: null });
            });

        return () => {
            active = false;
            if (image) URL.revokeObjectURL(image);
        };
    }, [form, ownerId]);

    if (!form || result?.form !== form) return undefined;
    if (!result.image) return null;

    const { name, designation, phone, email, blood_group } = form;
    const bloodGroup = BLOOD_GROUP_OPTIONS.find(({ value }) => value === blood_group)?.label ?? blood_group;
    return {
        image: result.image,
        alt: `ID card for ${name}, ${designation}. Phone ${phone}. Email ${email}. Blood group ${bloodGroup}.`,
    };
}
