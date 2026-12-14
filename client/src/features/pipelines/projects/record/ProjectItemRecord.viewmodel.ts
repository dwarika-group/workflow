import { useState, useMemo } from 'react';
import ModifyIcon from '@mui/icons-material/EditTwoTone';
import DeviceHubIcon from '@mui/icons-material/DeviceHubTwoTone';
import DynamicFormIcon from '@mui/icons-material/DynamicFormTwoTone';
import type { PipelineProjectData } from 'features/pipelines/projects/series/ProjectItem.types';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import { useRowMenu } from 'components';
import { lockWriteActions, useModuleMode } from 'providers/AuthProvider';

export function useProjectItemRecordViewModel(
    projects: PipelineProjectData[],
    canWrite: boolean,
    pendingIds: Set<string> | undefined,
    onModify: (id: string) => void,
    onFormSettings: (project: PipelineProjectData, blueprintId: string) => void,
) {
    const { menu, setMenu, openMenu, setAnchor } = useRowMenu(pendingIds);
    const { writeLocked } = useModuleMode('PIPELINES');
    const [removeTarget, setRemoveTarget] = useState<string | null>(null);

    const project = projects.find(({ id }) => id === menu?.id);
    const menuItems = useMemo(() => {
        if (!canWrite) return [];
        return lockWriteActions(
            [
                ...(project?.forms?.length
                    ? [
                          {
                              id: 'forms',
                              label: 'Forms',
                              icon: DynamicFormIcon,
                              items: project.forms.map(({ blueprint_id, name }) => {
                                  const characters = [...name];
                                  return {
                                      id: `form:${blueprint_id}`,
                                      label: characters.length > 15 ? `${characters.slice(0, 14).join('')}…` : name,
                                      icon: DeviceHubIcon,
                                  };
                              }),
                          },
                      ]
                    : []),
                {
                    id: 'modify',
                    label: 'Modify',
                    icon: ModifyIcon,
                },
                { id: 'remove', label: 'Remove', icon: DeleteIcon, color: 'error' as const },
            ],
            writeLocked,
        );
    }, [canWrite, writeLocked, project]);

    const handleMenuClick = (itemId: string) => {
        if (!canWrite || writeLocked || !menu || pendingIds?.has(menu.id)) return;
        const id = menu.id;
        if (itemId === 'modify') {
            setMenu(null);
            onModify(id);
            return;
        }
        setMenu(null);
        if (project && itemId.startsWith('form:')) onFormSettings(project, itemId.slice(5));
        if (itemId === 'remove') setRemoveTarget(id);
    };

    return {
        menu,
        setAnchor,
        menuItems,
        handleMenuOpen: openMenu,
        handleMenuClick,
        removeTarget,
        setRemoveTarget,
    };
}
