import { memo } from 'react';
import ProjectIcon from '@mui/icons-material/ArchitectureTwoTone';
import { ContentCard } from 'components';
import type { ProjectItemProps } from './ProjectItem.types';

export default memo(function ProjectItem({
    record,
    isMenuOpen,
    menuDisabled,
    index,
    menuEnabled = true,
    onMenuOpen,
}: ProjectItemProps) {
    return (
        <ContentCard
            id={record.id}
            index={index}
            leading={{ kind: 'avatar', icon: <ProjectIcon fontSize="small" /> }}
            primaryText={record.name}
            secondaryText={record.blueprint.name}
            isMenuOpen={isMenuOpen}
            onMenuOpen={onMenuOpen}
            menuDisabled={!menuEnabled || menuDisabled}
        />
    );
});
