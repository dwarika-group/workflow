import {
    AppBar,
    Avatar,
    Box,
    IconButton,
    InputAdornment,
    InputBase,
    LinearProgress,
    Toolbar,
    Typography,
} from '@mui/material';
import { useTheme, styled } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import MenuIcon from '@mui/icons-material/MenuTwoTone';
import SearchIcon from '@mui/icons-material/SearchTwoTone';
import CloseIcon from '@mui/icons-material/CloseTwoTone';
import TuneIcon from '@mui/icons-material/TuneTwoTone';
import { EmployeeAvatar, TooltipButton } from 'components';
import { SearchFilterDialog } from './SearchFilterDialog';
import { SearchHistoryDropdown } from './SearchHistoryDropdown';
import { avatarSx, shortenAppBarTitle, shortenAppBarSubtitle } from './LayoutProvider.model';
import { useAppBarLayoutViewModel } from './AppBarLayout.viewmodel';
import type { AppBarLayoutProps } from './AppBarLayout.types';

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
    '& .MuiInputBase-input': {
        padding: theme.spacing(1, 1, 1, 0),
        paddingLeft: `calc(1em + ${theme.spacing(4)})`,
        width: '100%',
    },
}));

export default function AppBarLayout({ onAvatarClick }: AppBarLayoutProps) {
    const theme = useTheme();
    const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
    const {
        mainMenuOpen,
        noteMenuOpen,
        query,
        hint,
        searchEnabled,
        filtersEnabled,
        filtersPersistent,
        yearDisabled,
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

    const searchInput = (
        <Search>
            <SearchIconWrapper>
                <SearchIcon sx={{ fontSize: '1.1rem' }} />
            </SearchIconWrapper>
            <StyledInputBase
                inputRef={inputRef}
                placeholder={hint}
                value={query}
                onChange={(e) => {
                    setQuery(e.target.value.slice(0, 50));
                    setHistoryOpen(true);
                }}
                inputProps={{ 'aria-label': 'search' }}
                onFocus={() => setHistoryOpen(true)}
                onBlur={() => setHistoryOpen(false)}
                onKeyDown={(e) => {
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
                        {query && (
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
                        {filtersEnabled && (filtersPersistent || !!query.trim() || historyOpen || filterDialogOpen) && (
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
            {showHistory && (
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

    const appIdentity = (
        <>
            <Typography variant="body1" noWrap>
                {shortenAppBarTitle(import.meta.env.VITE_APP_NAME)}
            </Typography>
            <Typography variant="caption" component="p" noWrap sx={{ m: 0 }}>
                {shortenAppBarSubtitle(import.meta.env.VITE_ORG_TYPE)}
            </Typography>
        </>
    );

    const userIdentity = user && (
        <>
            <Typography variant="body1" noWrap>
                {shortenAppBarTitle(fullName)}
            </Typography>
            <Typography variant="caption" component="p" noWrap sx={{ m: 0 }}>
                {shortenAppBarSubtitle(user.designation)}
            </Typography>
        </>
    );

    return (
        <AppBar
            position="fixed"
            elevation={2}
            sx={{
                zIndex: isDesktop
                    ? theme.zIndex.drawer + 1
                    : mainMenuOpen || noteMenuOpen
                      ? theme.zIndex.snackbar + 3
                      : theme.zIndex.snackbar,
            }}
        >
            <Toolbar sx={{ gap: 0, position: 'relative' }}>
                {isDesktop ? (
                    <>
                        <Box sx={{ width: 200, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <TooltipButton
                                label={`${mainMenuOpen ? 'Close' : 'Open'} menu`}
                                color="inherit"
                                edge="start"
                                onClick={handleToggleMain}
                                sx={{ mr: 0.5 }}
                            >
                                <MenuIcon fontSize="inherit" />
                            </TooltipButton>
                            <Avatar src="/favicon.svg" sx={{ ...avatarSx, bgcolor: 'transparent', flexShrink: 0 }} />
                            <Box sx={{ minWidth: 0, ml: 0.5 }}>{appIdentity}</Box>
                        </Box>

                        {searchEnabled && <Box sx={{ flex: 1, display: { lg: 'none' } }} />}
                        {searchEnabled && (
                            <Box
                                sx={{
                                    flex: { xs: 12, lg: 'initial' },
                                    minWidth: 0,
                                    maxWidth: { xs: 'calc(100vw - 320px)', lg: 'unset' },
                                    position: { lg: 'absolute' },
                                    left: { lg: '50%' },
                                    transform: { lg: 'translateX(-50%)' },
                                    width: { lg: 'min(720px, calc(100% - 400px))' },
                                    mx: 0.5,
                                }}
                            >
                                {searchInput}
                            </Box>
                        )}

                        <Box sx={{ flex: 1 }} />

                        <Box
                            sx={{
                                width: 200,
                                flexShrink: 0,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'flex-end',
                                gap: 0.5,
                            }}
                        >
                            {userIdentity && <Box sx={{ minWidth: 0, textAlign: 'right' }}>{userIdentity}</Box>}
                            <IconButton
                                aria-label="Account"
                                onClick={(e) => onAvatarClick(e.currentTarget)}
                                sx={{ p: 0, ml: 0.5, mr: 0.5 }}
                            >
                                <EmployeeAvatar
                                    employeeId={user?.id}
                                    src={avatarSrc}
                                    sx={{ ...avatarSx, flexShrink: 0 }}
                                />
                            </IconButton>
                            <TooltipButton
                                label={`${noteMenuOpen ? 'Close' : 'Open'} note`}
                                color="inherit"
                                edge="end"
                                onClick={handleToggleNote}
                            >
                                <MenuIcon fontSize="inherit" />
                            </TooltipButton>
                        </Box>
                    </>
                ) : (
                    <>
                        <TooltipButton
                            label={`${mainMenuOpen ? 'Close' : 'Open'} menu`}
                            onClick={handleToggleMain}
                            sx={{ p: 0, ml: -0.5, mr: 1 }}
                        >
                            <Avatar src="/favicon.svg" sx={{ ...avatarSx, bgcolor: 'transparent', flexShrink: 0 }} />
                        </TooltipButton>

                        {searchEnabled ? (
                            <Box sx={{ flex: 1, minWidth: 0, mx: 0.5 }}>{searchInput}</Box>
                        ) : (
                            <>
                                <Box sx={{ minWidth: 0 }}>{appIdentity}</Box>
                                <Box sx={{ flex: 1 }} />
                                {userIdentity && (
                                    <Box sx={{ minWidth: 0, ml: 1, textAlign: 'right' }}>{userIdentity}</Box>
                                )}
                            </>
                        )}

                        <IconButton
                            aria-label="Account"
                            onClick={(e) => onAvatarClick(e.currentTarget)}
                            sx={{ p: 0, ml: 1, mr: -0.5 }}
                        >
                            <EmployeeAvatar employeeId={user?.id} src={avatarSrc} sx={{ ...avatarSx, flexShrink: 0 }} />
                        </IconButton>
                    </>
                )}
            </Toolbar>

            {showBusy && !showHistory && (
                <LinearProgress
                    aria-label="Loading..."
                    color="inherit"
                    sx={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}
                />
            )}

            <SearchFilterDialog
                isOpen={filterDialogOpen}
                filters={filters}
                yearDisabled={yearDisabled}
                onClose={() => setFilterDialogOpen(false)}
                onSave={setFilters}
            />
        </AppBar>
    );
}
