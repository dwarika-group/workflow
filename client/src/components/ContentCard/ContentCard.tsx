import { selectableTextSx } from 'hooks/useSelectableText';
import { forwardRef, memo } from 'react';
import { Avatar, Badge, Box, Card, CardContent, Checkbox, Chip, Tooltip, Typography } from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVertTwoTone';
import { TooltipButton } from 'components';
import { EmployeeAvatar } from 'components/EmployeeAvatar';
import { EmployeeTooltip } from 'components/EmployeeTooltip/EmployeeTooltip';
import { PresenceBadge } from 'components/PresenceBadge';
import { useProtectedFile } from 'hooks/useProtectedFile';
import { spaceBetween, statusBadgeSlotProps } from 'config/theme';
import { stepNameSx } from 'components/StepSummary/StepSummary.model';
import {
    AVATAR_SX,
    CARD_MIN_WIDTH,
    CARD_SHADOW,
    CARD_SHADOW_HOVER,
    CARD_TRANSITION,
    getEntranceAnimationSx,
    normalizeChips,
    secondaryTypographySx,
} from './ContentCard.model';
import type { ContentCardChip, ContentCardProps } from './ContentCard.types';

function CardCheckbox({
    checked,
    indeterminate,
    onChange,
    disabled,
    tooltip,
}: NonNullable<ContentCardProps['bodyCheckbox']>) {
    return (
        <Tooltip title={tooltip ?? ''} enterDelay={500}>
            <span>
                <Checkbox checked={checked} indeterminate={indeterminate} onChange={onChange} disabled={disabled} />
            </span>
        </Tooltip>
    );
}

function ChipSlot({ chips, bg }: { chips: ContentCardChip[]; bg: string }) {
    const rendered = chips.map((chip, i) => {
        const el = (
            <Chip
                key={i}
                icon={chip.icon}
                label={chip.label}
                aria-label={chip.badge ? `${chip.label}, ${chip.badge.label}` : undefined}
                variant="outlined"
                color={chip.color ?? 'secondary'}
                size="small"
                sx={{
                    bgcolor: bg,
                    ...(chip.icon && !chip.label && { '& .MuiChip-label': { pl: 0.5, pr: 1 } }),
                }}
            />
        );
        const decorated = chip.badge ? (
            <Badge key={i} badgeContent={chip.badge.content} color={chip.badge.color} slotProps={statusBadgeSlotProps}>
                {el}
            </Badge>
        ) : (
            el
        );
        if (chip.employees?.length)
            return (
                <EmployeeTooltip key={i} employees={chip.employees}>
                    {decorated}
                </EmployeeTooltip>
            );
        return chip.tooltip ? (
            <Tooltip key={i} title={chip.tooltip} enterDelay={300}>
                {decorated}
            </Tooltip>
        ) : (
            decorated
        );
    });
    if (chips.length <= 1) return <>{rendered}</>;
    return <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>{rendered}</Box>;
}

export const ContentCard = memo(
    forwardRef<HTMLDivElement, ContentCardProps>(function ContentCard(
        {
            sx,
            className,
            width = 'constrained',
            height = 'full',
            animate = 'fadeUp',
            index,
            contentLayout,
            contentSx,
            actions,
            id,
            leading,
            primaryText,
            primaryBold,
            primaryWrap,
            secondaryText,
            secondaryTooltip,
            secondaryTooltipPlacement,
            secondaryLines,
            body,
            bodySelectable,
            bodyCheckbox,
            leftChip,
            rightChip,
            chipBg = 'searchBar.background',
            isMenuOpen,
            onMenuOpen,
            menuDisabled,
            trailingBadge,
            children,
            ...props
        },
        ref,
    ) {
        const avatarSrc = useProtectedFile(leading?.kind === 'employee' ? leading.avatarUrl : undefined);
        const leftChips = normalizeChips(leftChip);
        const rightChips = normalizeChips(rightChip);
        const resolvedBody = children ?? body;

        const secondaryElement = (
            <Typography
                variant="caption"
                component="p"
                noWrap={(secondaryLines ?? 1) <= 1}
                sx={secondaryTypographySx(secondaryLines, !!secondaryTooltip)}
            >
                {secondaryText}
            </Typography>
        );
        const secondaryWithTooltip =
            typeof secondaryTooltip === 'function' ? (
                secondaryTooltip(secondaryElement)
            ) : secondaryTooltip ? (
                <Tooltip title={secondaryTooltip} enterDelay={300} placement={secondaryTooltipPlacement}>
                    {secondaryElement}
                </Tooltip>
            ) : (
                secondaryElement
            );

        return (
            <Card
                ref={ref}
                className={className}
                sx={[
                    {
                        boxShadow: CARD_SHADOW,
                        transition: CARD_TRANSITION,
                        '&:hover': { boxShadow: CARD_SHADOW_HOVER },
                        ...(width === 'constrained' && { maxWidth: '100%', minWidth: { xs: 0, sm: CARD_MIN_WIDTH } }),
                        ...(height === 'full' && { height: '100%' }),
                        ...(animate === 'fadeUp' && {
                            ...getEntranceAnimationSx(index),
                            willChange: 'transform, opacity',
                        }),
                    },
                    ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
                ]}
                {...props}
            >
                {actions}
                <CardContent
                    sx={[
                        { '&:last-child': { pb: 2 } },
                        ...(contentLayout === 'row' ? [{ display: 'flex', gap: 0.5 }] : []),
                        ...(Array.isArray(contentSx) ? contentSx : contentSx ? [contentSx] : []),
                    ]}
                >
                    {!!(leading || primaryText || secondaryText || onMenuOpen || trailingBadge) && (
                        <Box
                            sx={{
                                display: 'flex',
                                alignItems: 'center',
                                flexDirection: contentLayout === 'column' ? 'column' : 'row',
                                textAlign: contentLayout === 'column' ? 'center' : undefined,
                                gap: 1.5,
                                mb: resolvedBody || leftChips.length || rightChips.length ? 1.5 : 0,
                            }}
                        >
                            {leading?.kind === 'employee' && (
                                <EmployeeAvatar
                                    employeeId={leading.employeeId}
                                    src={avatarSrc}
                                    sx={{ ...AVATAR_SX, cursor: 'default' }}
                                />
                            )}
                            {leading?.kind === 'avatar' &&
                                (leading.presence ? (
                                    <PresenceBadge presence={leading.presence}>
                                        <Avatar
                                            sx={{
                                                ...AVATAR_SX,
                                                ...(leading.color ? { bgcolor: leading.color } : {}),
                                                cursor: 'default',
                                            }}
                                        >
                                            {leading.icon}
                                        </Avatar>
                                    </PresenceBadge>
                                ) : (
                                    <Tooltip title={leading.tooltip ?? ''} enterDelay={300}>
                                        <Avatar
                                            sx={{
                                                ...AVATAR_SX,
                                                ...(leading.color ? { bgcolor: leading.color } : {}),
                                                cursor: 'default',
                                            }}
                                        >
                                            {leading.icon}
                                        </Avatar>
                                    </Tooltip>
                                ))}
                            {leading?.kind === 'checkbox' && <CardCheckbox {...leading} />}
                            <Box
                                sx={{ flex: 1, minWidth: 0, maxWidth: contentLayout === 'column' ? '100%' : undefined }}
                            >
                                {primaryText && (
                                    <Typography
                                        variant="body1"
                                        noWrap={!primaryWrap}
                                        sx={primaryBold ? { fontWeight: 500 } : undefined}
                                    >
                                        {primaryText}
                                    </Typography>
                                )}
                                {secondaryText && secondaryWithTooltip}
                            </Box>
                            {onMenuOpen ? (
                                <TooltipButton
                                    label="Options"
                                    wrapperStyle={{ alignSelf: 'flex-start' }}
                                    aria-label="options"
                                    disabled={menuDisabled}
                                    onClick={(e) => onMenuOpen(id ?? '', e.currentTarget)}
                                    sx={{
                                        color: isMenuOpen ? 'action.active' : 'inherit',
                                        bgcolor: isMenuOpen ? 'action.hover' : 'transparent',
                                    }}
                                >
                                    <MoreVertIcon fontSize="inherit" />
                                </TooltipButton>
                            ) : (
                                trailingBadge && <Avatar sx={AVATAR_SX}>{trailingBadge.label}</Avatar>
                            )}
                        </Box>
                    )}
                    {resolvedBody &&
                        (bodyCheckbox ? (
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
                                <CardCheckbox {...bodyCheckbox} />
                                <Box
                                    sx={{
                                        flex: 1,
                                        minWidth: 0,
                                        display: 'flex',
                                        alignItems: 'center',
                                        minHeight: (theme) => `calc(${theme.typography.caption.lineHeight} * 2em)`,
                                        typography: 'caption',
                                    }}
                                >
                                    <Typography
                                        variant="caption"
                                        component="p"
                                        data-selectable-text={bodySelectable ? '' : undefined}
                                        sx={{ ...stepNameSx, minHeight: 0, ...(bodySelectable && selectableTextSx) }}
                                    >
                                        {resolvedBody}
                                    </Typography>
                                </Box>
                            </Box>
                        ) : typeof resolvedBody === 'string' ? (
                            <Box sx={{ mb: 1.5 }}>
                                <Typography
                                    variant="caption"
                                    component="p"
                                    noWrap
                                    data-selectable-text={bodySelectable ? '' : undefined}
                                    sx={{ m: 0, mx: 1, ...(bodySelectable && selectableTextSx) }}
                                >
                                    {resolvedBody}
                                </Typography>
                            </Box>
                        ) : (
                            resolvedBody
                        ))}
                    {(leftChips.length > 0 || rightChips.length > 0) && (
                        <Box
                            sx={{
                                ...spaceBetween,
                                mx: contentLayout === 'column' ? 0 : 1,
                                gap: contentLayout === 'column' ? 0.5 : 1,
                            }}
                        >
                            {leftChips.length > 0 ? <ChipSlot chips={leftChips} bg={chipBg} /> : <span />}
                            <ChipSlot chips={rightChips} bg={chipBg} />
                        </Box>
                    )}
                </CardContent>
            </Card>
        );
    }),
);
