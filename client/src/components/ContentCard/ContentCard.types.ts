import type { ReactElement, ReactNode } from 'react';
import type { CardProps, SxProps, Theme, TooltipProps } from '@mui/material';
import type { PresenceDetails } from 'utils/presence';
import type { EmployeeTooltipPerson } from 'components/EmployeeTooltip/EmployeeTooltip';

type CardWidth = 'constrained' | 'auto';
type CardHeight = 'full' | 'auto';
type CardContentLayout = 'row' | 'column';
type CardAnimation = 'fadeUp' | 'none';

export type ContentCardLeading =
    | { kind: 'employee'; employeeId: string | undefined; avatarUrl?: string }
    | { kind: 'avatar'; icon: ReactNode; presence?: PresenceDetails; color?: string | null; tooltip?: string }
    | {
          kind: 'checkbox';
          checked: boolean;
          indeterminate?: boolean;
          onChange: () => void;
          tooltip?: string;
          disabled?: boolean;
      };

export interface ContentCardChip {
    label?: ReactNode;
    tooltip?: string;
    employees?: EmployeeTooltipPerson[];
    icon?: ReactElement;
    color?: 'default' | 'warning' | 'error';
    badge?: { content: ReactNode; color: 'warning' | 'error'; label: string };
}

export type ContentCardChipInput = string | number | ContentCardChip;

export interface ContentCardOwnProps {
    width?: CardWidth;
    height?: CardHeight;
    animate?: CardAnimation;
    index?: number;
    contentLayout?: CardContentLayout;
    contentSx?: SxProps<Theme>;
    actions?: ReactNode;
    id?: string;
    leading?: ContentCardLeading;
    primaryText?: string;
    primaryBold?: boolean;
    primaryWrap?: boolean;
    secondaryText?: string;
    secondaryTooltip?: string | ((child: ReactElement) => ReactNode);
    secondaryTooltipPlacement?: TooltipProps['placement'];
    secondaryLines?: number;
    body?: ReactNode;
    bodySelectable?: boolean;
    bodyCheckbox?: Extract<ContentCardLeading, { kind: 'checkbox' }>;
    leftChip?: ContentCardChipInput | ContentCardChipInput[];
    rightChip?: ContentCardChipInput | ContentCardChipInput[];
    chipBg?: string;
    isMenuOpen?: boolean;
    onMenuOpen?: (id: string, anchor: HTMLElement) => void;
    menuDisabled?: boolean;
    trailingBadge?: { label: string };
}

export type ContentCardProps = Omit<CardProps, 'width' | 'height' | 'id'> & ContentCardOwnProps;
