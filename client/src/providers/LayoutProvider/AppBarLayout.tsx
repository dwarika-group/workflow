import { AppBar, Avatar, Box, InputAdornment, InputBase, LinearProgress, Toolbar, Typography } from '@mui/material';
import { useTheme, styled } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import MenuIcon from '@mui/icons-material/MenuTwoTone';
import SearchIcon from '@mui/icons-material/SearchTwoTone';
import CloseIcon from '@mui/icons-material/CloseTwoTone';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownwardTwoTone';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpwardTwoTone';
import TuneIcon from '@mui/icons-material/TuneTwoTone';
import { EmployeeAvatar, TooltipButton } from 'components';
import { mutedInputPlaceholder } from 'config/theme';
import { SearchFilterDialog } from './SearchFilterDialog';
import { SearchHistoryDropdown } from './SearchHistoryDropdown';
import {
    APP_BAR_ELEVATION,
    appBarBackground,
    APPBAR_HEIGHT,
    APPBAR_HEIGHT_MOBILE,
    avatarSx,
    shortenAppBarTitle,
    shortenAppBarSubtitle,
} from './LayoutProvider.model';
import { useAppBarLayoutViewModel } from './AppBarLayout.viewmodel';
import { SEARCH_MAX_CHARS } from './queryStore';

const Search = styled('div')(({ theme }) => ({
    position: 'relative',
    borderRadius: theme.shape.borderRadius,
    backgroundColor: theme.palette.searchBar.background,
    '&:hover': {
        backgroundColor: theme.palette.searchBar.backgroundHover,
    },
    width: '100%',
}));

const SearchIconWrapper = styled('div')(({ theme }) => ({
    padding: theme.spacing(0, 2),
    height: '100%',
    position: 'absolute',
    pointerEvents: 'none',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
}));

const StyledInputBase = styled(InputBase)(({ theme }) => ({
    color: 'inherit',
    width: '100%',
    '&.Mui-disabled .MuiInputBase-input::placeholder, &.Mui-focused .MuiInputBase-input::placeholder':
        mutedInputPlaceholder(theme),
    '& .MuiInputBase-input': {
        padding: theme.spacing(1, 1, 1, 0),
        paddingLeft: `calc(1em + ${theme.spacing(4)})`,
        width: '100%',
        '&:placeholder-shown': {
            userSelect: 'none',
            WebkitUserSelect: 'none',
        },
    },
}));

export default function AppBarLayout() {
    const theme = useTheme();
    const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
    const toolbarColor = appBarBackground(theme);
    const {
        mainMenuOpen,
        noteMenuOpen,
        query,
        searchPlaceholder,
        orderToggle,
        showRegistryYear,
        registryMaxYear,
        alphabeticalSort,
        searchEnabled,
        filtersEnabled,
        filtersPersistent,
        yearDisabled,
        orderDisabled,
        filters,
        history,
        setQuery,
        setFilters,
        submitSearch,
        removeFromHistory,
        filterDialogOpen,
        setFilterDialogOpen,
        historyOpen,
        setHistoryOpen,
        user,
        avatarSrc,
        fullName,
        inputRef,
        showBusy,
        handleToggleMain,
        handleToggleNote,
        showHistory,
        handleFill,
        handleFillAndSearch,
    } = useAppBarLayoutViewModel(isDesktop);

    const oldestFirst = filters.order === 'OLDEST';
    const orderLabel = alphabeticalSort ? (oldestFirst ? 'Z–A' : 'A–Z') : oldestFirst ? 'Oldest' : 'Newest';

    const searchInput = (
        <Search>
            <SearchIconWrapper sx={{ color: searchEnabled ? 'inherit' : 'action.disabled' }}>
                <SearchIcon sx={{ fontSize: '1.1rem' }} />
            </SearchIconWrapper>
            <StyledInputBase
                inputRef={inputRef}
                disabled={!searchEnabled}
                placeholder={searchPlaceholder}
                value={searchEnabled ? query : ''}
                onChange={(e) => {
                    setQuery(e.target.value);
                    setHistoryOpen(true);
                }}
                inputProps={{ 'aria-label': 'search', maxLength: SEARCH_MAX_CHARS }}
                onFocus={() => setHistoryOpen(true)}
                onBlur={() => setHistoryOpen(false)}
                onKeyDown={(e) => {
                    if (!query && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'a') {
                        e.preventDefault();
                        return;
                    }
                    if (e.key === 'Escape') {
                        setQuery('');
                        setHistoryOpen(false);
                    }
                    if (e.key === 'Enter') {
                        setHistoryOpen(false);
                        submitSearch();
                    }
                }}
                endAdornment={
                    <InputAdornment position="end" sx={{ mr: 0.75, gap: 0.25 }}>
                        {searchEnabled && query && (
                            <TooltipButton
                                label="Clear"
                                color="inherit"
                                size="small"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                    setQuery('');
                                    setHistoryOpen(true);
                                    inputRef.current?.focus();
                                }}
                                aria-label="clear search"
                                sx={{ p: 0.75 }}
                            >
                                <CloseIcon sx={{ fontSize: '1rem' }} />
                            </TooltipButton>
                        )}
                        {showRegistryYear && (
                            <Box
                                component="select"
                                aria-label="Year"
                                value={filters.year}
                                onChange={(event: React.ChangeEvent<HTMLSelectElement>) =>
                                    setFilters({ ...filters, year: Number(event.target.value) })
                                }
                                sx={{
                                    font: 'inherit',
                                    fontSize: '0.75rem',
                                    color: 'text.secondary',
                                    bgcolor: 'background.paper',
                                    border: 0,
                                    borderRadius: 1,
                                    maxWidth: { xs: 77, sm: 'none' },
                                }}
                            >
                                <option value={0}>Throughout</option>
                                {Array.from(
                                    {
                                        length:
                                            Math.max(registryMaxYear, filters.year) -
                                            Math.min(2026, filters.year || 2026) +
                                            1,
                                    },
                                    (_, index) => Math.max(registryMaxYear, filters.year) - index,
                                ).map((year) => (
                                    <option key={year} value={year}>
                                        {year}
                                    </option>
                                ))}
                            </Box>
                        )}
                        {orderToggle && (
                            <TooltipButton
                                label={orderDisabled ? 'Sort' : orderLabel}
                                aria-label={orderDisabled ? 'Sort' : orderLabel}
                                disabled={orderDisabled}
                                color="inherit"
                                size="small"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => setFilters({ ...filters, order: oldestFirst ? 'NEWEST' : 'OLDEST' })}
                                sx={{ p: 0.75 }}
                            >
                                {!orderDisabled && oldestFirst ? (
                                    <ArrowUpwardIcon sx={{ fontSize: '1rem' }} />
                                ) : (
                                    <ArrowDownwardIcon sx={{ fontSize: '1rem' }} />
                                )}
                            </TooltipButton>
                        )}
                        {!orderToggle &&
                            filtersEnabled &&
                            (filtersPersistent ||
                                (searchEnabled && (!!query.trim() || historyOpen || filterDialogOpen))) && (
                                <TooltipButton
                                    label="Filter results"
                                    color="inherit"
                                    size="small"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => setFilterDialogOpen(true)}
                                    aria-label="Filter results"
                                    sx={{ p: 0.75 }}
                                >
                                    <TuneIcon sx={{ fontSize: '1rem' }} />
                                </TooltipButton>
                            )}
                    </InputAdornment>
                }
            />
            {searchEnabled && showHistory && (
                <SearchHistoryDropdown
                    entries={history}
                    query={query}
                    showBusy={showBusy}
                    onFill={handleFill}
                    onSearch={handleFillAndSearch}
                    onRemove={removeFromHistory}
                />
            )}
        </Search>
    );

    return (
        <AppBar
            position="fixed"
            elevation={APP_BAR_ELEVATION}
            sx={{
                top: { xs: 0, md: 'env(safe-area-inset-top, 0px)' },
                pt: { xs: 'env(safe-area-inset-top, 0px)', md: 0 },
                [theme.breakpoints.down('md')]: {
                    bgcolor: toolbarColor,
                    backgroundImage: 'none',
                },
                // Temporary drawers keep their backdrops mounted through the exit transition.
                zIndex: isDesktop ? theme.zIndex.drawer + 1 : theme.zIndex.snackbar + 3,
            }}
        >
            <Toolbar
                variant="dense"
                sx={{
                    gap: 0,
                    position: 'relative',
                    minHeight: { xs: APPBAR_HEIGHT_MOBILE, sm: APPBAR_HEIGHT },
                }}
            >
                <Box
                    sx={{
                        width: { md: 200 },
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.5,
                    }}
                >
                    <TooltipButton
                        label={`${mainMenuOpen ? 'Close' : 'Open'} menu`}
                        aria-label={`${mainMenuOpen ? 'Close' : 'Open'} menu`}
                        aria-expanded={mainMenuOpen}
                        color="inherit"
                        edge="start"
                        onClick={handleToggleMain}
                        sx={{ mr: { md: 0.5 } }}
                    >
                        <MenuIcon fontSize="inherit" />
                    </TooltipButton>
                    {isDesktop && (
                        <>
                            <Avatar src="/favicon.svg" sx={{ ...avatarSx, bgcolor: 'transparent', flexShrink: 0 }} />
                            <Box sx={{ minWidth: 0, ml: 0.5 }}>
                                <Typography variant="body1" noWrap>
                                    {shortenAppBarTitle(import.meta.env.VITE_ORG_NAME)}
                                </Typography>
                                <Typography variant="caption" component="p" noWrap sx={{ m: 0 }}>
                                    {shortenAppBarSubtitle(import.meta.env.VITE_ORG_TYPE)}
                                </Typography>
                            </Box>
                        </>
                    )}
                </Box>

                <Box sx={{ flex: 1, display: { xs: 'none', md: 'block', lg: 'none' } }} />
                <Box
                    sx={{
                        flex: { xs: 1, md: 12, lg: 'initial' },
                        minWidth: 0,
                        maxWidth: { md: 'calc(100vw - 320px)', lg: 'unset' },
                        position: { lg: 'absolute' },
                        left: { lg: '50%' },
                        transform: { lg: 'translateX(-50%)' },
                        width: { lg: 'min(720px, calc(100% - 400px))' },
                        mx: 0.5,
                    }}
                >
                    {searchInput}
                </Box>
                <Box sx={{ flex: 1, display: { xs: 'none', md: 'block' } }} />

                <Box
                    sx={{
                        width: { md: 200 },
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'flex-end',
                        gap: 0.5,
                    }}
                >
                    {isDesktop && (
                        <>
                            {user && (
                                <Box sx={{ minWidth: 0, textAlign: 'right' }}>
                                    <Typography variant="body1" noWrap>
                                        {shortenAppBarTitle(fullName)}
                                    </Typography>
                                    <Typography variant="caption" component="p" noWrap sx={{ m: 0 }}>
                                        {shortenAppBarSubtitle(user.designation)}
                                    </Typography>
                                </Box>
                            )}
                            <Box sx={{ display: 'inline-flex', mx: 0.5 }}>
                                <EmployeeAvatar
                                    employeeId={user?.id}
                                    src={avatarSrc}
                                    sx={{ ...avatarSx, flexShrink: 0 }}
                                />
                            </Box>
                        </>
                    )}
                    <TooltipButton
                        label={`${noteMenuOpen ? 'Close' : 'Open'} note`}
                        aria-label={`${noteMenuOpen ? 'Close' : 'Open'} note`}
                        aria-expanded={noteMenuOpen}
                        color="inherit"
                        edge="end"
                        onClick={handleToggleNote}
                    >
                        <MenuIcon fontSize="inherit" />
                    </TooltipButton>
                </Box>
            </Toolbar>

            {showBusy && !showHistory && (
                <LinearProgress
                    aria-label="Loading..."
                    color="inherit"
                    sx={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}
                />
            )}

            {!orderToggle && (
                <SearchFilterDialog
                    isOpen={filtersEnabled && filterDialogOpen}
                    filters={filters}
                    yearDisabled={yearDisabled}
                    orderDisabled={orderDisabled}
                    onClose={() => setFilterDialogOpen(false)}
                    onSave={setFilters}
                />
            )}
        </AppBar>
    );
}
