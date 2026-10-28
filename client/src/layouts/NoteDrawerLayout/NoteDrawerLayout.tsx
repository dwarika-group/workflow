import { memo } from 'react';
import { Box, Divider, Drawer, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useIsDesktop } from 'hooks/useResponsive';
import FormatQuoteIcon from '@mui/icons-material/FormatQuoteTwoTone';
import HorizontalRuleIcon from '@mui/icons-material/HorizontalRuleTwoTone';
import TableChartIcon from '@mui/icons-material/TableChartTwoTone';
import ChecklistIcon from '@mui/icons-material/ChecklistTwoTone';
import { MarkdownEditor, TooltipButton } from 'components';
import {
    DRAWER_WIDTH,
    FORMAT_BUTTONS,
    CODE_BLOCK_BUTTON,
    LINK_BUTTON,
    INDENT_BUTTON,
    OUTDENT_BUTTON,
    EXTRA_FORMAT_BUTTONS,
    LIST_BUTTONS,
    ALIGN_BUTTONS,
    paperSx,
    iconBtnSx,
} from './NoteDrawerLayout.model';
import { useNoteDrawerViewModel } from './NoteDrawerLayout.viewmodel';
import { useNoteContext } from 'providers/NoteProvider';

const BulletListIcon = LIST_BUTTONS[0].icon;
const NumberedListIcon = LIST_BUTTONS[1].icon;

export default memo(function NoteDrawerLayout() {
    const theme = useTheme();
    const isDesktop = useIsDesktop();
    const { isOpen: open, close: onClose } = useNoteContext();
    const {
        content,
        setContent,
        focused,
        alignment,
        textareaRef,
        handleAlignmentChange,
        handleFocus,
        handleBlur,
        focusTextarea,
        saveSelection,
        applyFormat,
        applyLineFormat,
        insertBullet,
        insertTable,
        insertDivider,
        indentLines,
        outdentLines,
    } = useNoteDrawerViewModel();

    const hBtn = (level: string, label: string, title: string) => (
        <TooltipButton
            key={label}
            label={title}
            size="small"
            disabled={!focused}
            onMouseDown={saveSelection}
            onClick={() => applyLineFormat(level)}
            sx={{
                borderRadius: '50%',
                m: 0.5,
                fontSize: '0.65rem',
                fontWeight: 800,
                width: 30,
                height: 30,
                fontFamily: 'inherit',
            }}
        >
            {label}
        </TooltipButton>
    );

    const noteContent = (
        <Box
            sx={{
                width: DRAWER_WIDTH,
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
            }}
        >
            <Box
                sx={{
                    px: 2,
                    py: 1.5,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                }}
            >
                <Typography
                    variant="overline"
                    sx={{
                        fontWeight: 700,
                        letterSpacing: 2,
                        color: 'text.secondary',
                        fontSize: '0.7rem',
                    }}
                >
                    Note
                </Typography>
            </Box>
            <Divider />
            <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
                <Box onMouseDown={(e) => e.preventDefault()} sx={{ borderBottom: 1, borderColor: 'divider' }}>
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(7, 1fr)',
                            px: 0.5,
                            py: 0.25,
                        }}
                    >
                        {FORMAT_BUTTONS.map(({ key, label, icon: Icon }) => (
                            <TooltipButton
                                key={key}
                                label={label}
                                size="small"
                                disabled={!focused}
                                onMouseDown={saveSelection}
                                onClick={() => applyFormat(key)}
                                sx={iconBtnSx}
                            >
                                <Icon fontSize="small" />
                            </TooltipButton>
                        ))}
                        <TooltipButton
                            label={LINK_BUTTON.label}
                            size="small"
                            disabled={!focused}
                            onMouseDown={saveSelection}
                            onClick={() => applyFormat(LINK_BUTTON.key)}
                            sx={iconBtnSx}
                        >
                            <LINK_BUTTON.icon fontSize="small" />
                        </TooltipButton>
                    </Box>
                    <Divider />
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(7, 1fr)',
                            px: 0.5,
                            py: 0.25,
                        }}
                    >
                        {hBtn('# ', 'H1', 'Heading 1')}
                        {hBtn('## ', 'H2', 'Heading 2')}
                        {hBtn('### ', 'H3', 'Heading 3')}
                        {hBtn('#### ', 'H4', 'Heading 4')}
                        {hBtn('##### ', 'H5', 'Heading 5')}
                        {hBtn('###### ', 'H6', 'Heading 6')}
                        <TooltipButton
                            label="Blockquote"
                            size="small"
                            disabled={!focused}
                            onMouseDown={saveSelection}
                            onClick={() => applyLineFormat('> ')}
                            sx={iconBtnSx}
                        >
                            <FormatQuoteIcon fontSize="small" />
                        </TooltipButton>
                    </Box>
                    <Divider />
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(7, 1fr)',
                            px: 0.5,
                            py: 0.25,
                        }}
                    >
                        <TooltipButton
                            label="Divider"
                            size="small"
                            disabled={!focused}
                            onMouseDown={saveSelection}
                            onClick={insertDivider}
                            sx={iconBtnSx}
                        >
                            <HorizontalRuleIcon fontSize="small" />
                        </TooltipButton>
                        {EXTRA_FORMAT_BUTTONS.map(({ key, label, icon: Icon }) => (
                            <TooltipButton
                                key={key}
                                label={label}
                                size="small"
                                disabled={!focused}
                                onMouseDown={saveSelection}
                                onClick={() => applyFormat(key)}
                                sx={iconBtnSx}
                            >
                                <Icon fontSize="small" />
                            </TooltipButton>
                        ))}
                        <TooltipButton
                            label={CODE_BLOCK_BUTTON.label}
                            size="small"
                            disabled={!focused}
                            onMouseDown={saveSelection}
                            onClick={() => applyFormat(CODE_BLOCK_BUTTON.key)}
                            sx={iconBtnSx}
                        >
                            <CODE_BLOCK_BUTTON.icon fontSize="small" />
                        </TooltipButton>
                        <TooltipButton
                            label="Table"
                            size="small"
                            disabled={!focused}
                            onMouseDown={saveSelection}
                            onClick={insertTable}
                            sx={iconBtnSx}
                        >
                            <TableChartIcon fontSize="small" />
                        </TooltipButton>
                        <TooltipButton
                            label={INDENT_BUTTON.label}
                            size="small"
                            disabled={!focused}
                            onMouseDown={saveSelection}
                            onClick={indentLines}
                            sx={iconBtnSx}
                        >
                            <INDENT_BUTTON.icon fontSize="small" />
                        </TooltipButton>
                        <TooltipButton
                            label={OUTDENT_BUTTON.label}
                            size="small"
                            disabled={!focused}
                            onMouseDown={saveSelection}
                            onClick={outdentLines}
                            sx={iconBtnSx}
                        >
                            <OUTDENT_BUTTON.icon fontSize="small" />
                        </TooltipButton>
                    </Box>
                    <Divider />
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(7, 1fr)',
                            px: 0.5,
                            py: 0.25,
                        }}
                    >
                        <TooltipButton
                            label="Bullet list"
                            size="small"
                            disabled={!focused}
                            onMouseDown={saveSelection}
                            onClick={() => insertBullet('- ')}
                            sx={iconBtnSx}
                        >
                            <BulletListIcon fontSize="small" />
                        </TooltipButton>
                        <TooltipButton
                            label="Numbered list"
                            size="small"
                            disabled={!focused}
                            onMouseDown={saveSelection}
                            onClick={() => insertBullet('1. ')}
                            sx={iconBtnSx}
                        >
                            <NumberedListIcon fontSize="small" />
                        </TooltipButton>
                        <TooltipButton
                            label="Checklist"
                            size="small"
                            disabled={!focused}
                            onMouseDown={saveSelection}
                            onClick={() => insertBullet('- [ ] ')}
                            sx={iconBtnSx}
                        >
                            <ChecklistIcon fontSize="small" />
                        </TooltipButton>
                        {ALIGN_BUTTONS.map(({ value, label, icon: Icon }) => (
                            <TooltipButton
                                key={value}
                                label={label}
                                size="small"
                                color={alignment === value ? 'primary' : 'default'}
                                onClick={() => handleAlignmentChange(value)}
                                sx={iconBtnSx}
                            >
                                <Icon fontSize="small" />
                            </TooltipButton>
                        ))}
                    </Box>
                </Box>
                <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', position: 'relative' }}>
                    <MarkdownEditor
                        content={content}
                        focused={focused}
                        onChange={setContent}
                        onFocus={handleFocus}
                        onBlur={handleBlur}
                        onEnterEdit={focusTextarea}
                        textareaRef={textareaRef}
                        placeholder="Take a note..."
                        alignment={alignment as 'left' | 'center' | 'right' | 'justify'}
                    />
                </Box>
            </Box>
        </Box>
    );

    if (isDesktop) {
        return (
            <Box
                sx={{
                    flexShrink: 0,
                    overflow: 'hidden',
                    width: open ? DRAWER_WIDTH : 0,
                    transition: theme.transitions.create('width', {
                        easing: open ? theme.transitions.easing.easeOut : theme.transitions.easing.sharp,
                        duration: open
                            ? theme.transitions.duration.enteringScreen
                            : theme.transitions.duration.leavingScreen,
                    }),
                }}
            >
                <Box
                    sx={{
                        width: DRAWER_WIDTH,
                        height: '100%',
                        bgcolor: 'background.paper',
                        borderLeft: `1px solid ${theme.palette.divider}`,
                        overflow: 'hidden',
                    }}
                >
                    {noteContent}
                </Box>
            </Box>
        );
    }

    return (
        <Drawer
            variant="temporary"
            anchor="right"
            open={open}
            onClose={onClose}
            ModalProps={{ keepMounted: true }}
            sx={{
                zIndex: (t) => t.zIndex.snackbar + 2,
                '& .MuiDrawer-paper': {
                    ...paperSx,
                    borderLeft: `1px solid ${theme.palette.divider}`,
                },
            }}
        >
            {noteContent}
        </Drawer>
    );
});
