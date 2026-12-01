import { matchesSearch, searchKeywords } from 'utils/searchKeywords';
import { Box, LinearProgress, List, ListItem, ListItemText, Paper } from '@mui/material';
import HistoryIcon from '@mui/icons-material/HistoryTwoTone';
import SearchIcon from '@mui/icons-material/SearchTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import { TooltipButton } from 'components';
import type { SearchHistoryEntry } from 'hooks/useSearchHistory';

interface SearchHistoryDropdownProps {
    entries: SearchHistoryEntry[];
    query: string;
    showBusy: boolean;
    onFill: (q: string) => void;
    onSearch: (q: string) => void;
    onRemove: (id: string) => void;
}

export function SearchHistoryDropdown({
    entries,
    query,
    showBusy,
    onFill,
    onSearch,
    onRemove,
}: SearchHistoryDropdownProps) {
    const filtered = query.trim() ? entries.filter((e) => matchesSearch(searchKeywords(query), e.query)) : entries;

    if (!filtered.length) return null;

    return (
        <Paper
            elevation={4}
            sx={{
                position: 'absolute',
                top: 'calc(100% + 6px)',
                left: 0,
                right: 0,
                zIndex: 1400,
                borderRadius: 1,
                overflow: 'hidden',
            }}
        >
            <Box sx={{ height: 8 }} />
            <List disablePadding>
                {filtered.map((entry) => (
                    <ListItem
                        key={entry.id}
                        disablePadding
                        sx={{ px: 2, py: 0.75, '&:hover': { bgcolor: 'action.hover' } }}
                        secondaryAction={
                            <Box sx={{ display: 'flex', gap: 0.25 }}>
                                <TooltipButton
                                    label="Search"
                                    size="small"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => onSearch(entry.query)}
                                    sx={{ p: 0.75 }}
                                >
                                    <SearchIcon sx={{ fontSize: '1.25rem' }} />
                                </TooltipButton>
                                <TooltipButton
                                    label="Remove"
                                    size="small"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => onRemove(entry.id)}
                                    sx={{ p: 0.75, color: 'error.main' }}
                                >
                                    <DeleteIcon sx={{ fontSize: '1.25rem' }} />
                                </TooltipButton>
                            </Box>
                        }
                    >
                        <HistoryIcon sx={{ fontSize: '1.25rem', color: 'text.disabled', mr: 1.5, flexShrink: 0 }} />
                        <ListItemText
                            primary={entry.query}
                            slotProps={{ primary: { variant: 'body1', noWrap: true } }}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => onFill(entry.query)}
                            sx={{ cursor: 'pointer', mr: 11 }}
                        />
                    </ListItem>
                ))}
            </List>
            <Box sx={{ height: 8 }} />
            {showBusy && <LinearProgress aria-label="Loading…" color="inherit" />}
        </Paper>
    );
}
