import { useState, useMemo, useEffect, useRef, useCallback, startTransition } from 'react';
import type { ChangeEvent, SetStateAction } from 'react';
import { storageUploadProblem } from '@shared/storage-limits';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useIdSet } from 'hooks/useIdSet';
import { useModuleMode, useAuthContext } from 'providers/AuthProvider';
import { useAppBar, useTimeFilters } from 'providers/LayoutProvider';
import { enqueueUndoable, useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import { previewKindOf, usePreviewContext } from 'providers/PreviewProvider';
import {
    applyPageResult,
    jsonEqual,
    mergeById,
    replaceByIdStable,
    resolveAction,
    restoreById,
    settleTempItems,
} from 'utils/pagination';
import { useStoredList } from 'hooks/useStoredList';
import { usePendingChanges } from 'hooks/usePendingChanges';
import { AuthService } from 'services/AuthService';
import { failureMessage, operationQueue } from 'services/apiClient';
import { serverFieldErrorsOf, useDialog } from 'components';
import { readTabId } from 'utils/tabs';
import { StorageService } from 'features/storage/service/StorageService';
import type { StorageModifyPayload } from 'features/storage/service/StorageService';
import type { StorageFileData, StorageItemData } from 'features/storage/series/Main/StorageItem.types';
import type { ShareDialogPayload } from 'features/storage/dialog/Share';
import { STORAGE_STORE, updateStorageFiles } from './StorageLayout.cache';
import {
    TABS,
    API_TAB_KEY,
    adjustStorageSummary,
    isReceivedStorageFile,
    orderStorageFiles,
} from './StorageLayout.model';
import type { StorageTabId } from './StorageLayout.model';
import type { SearchState, StorageRenameInstance, StorageShareInstance } from './StorageLayout.types';
import { useFileDrop } from './useFileDrop';

const EMPTY: StorageItemData[] = [];

type TabRecord<T> = Record<StorageTabId, T>;
type LiveChange = { revision: number; item: StorageItemData | null };

const isOwnedFile = (item: StorageItemData | undefined): item is StorageFileData =>
    !!item && !isReceivedStorageFile(item);

export function useStorageLayoutViewModel() {
    const { enqueue } = useToastContext();
    const { open: openPreview } = usePreviewContext();
    const appBar = useAppBar('STORAGE');
    const { query, filters: searchFilters, register, setHintText, onSearch } = appBar.search;
    const filters = useTimeFilters(searchFilters);
    const reconnectTick = useSocketReconnectTick();
    const { page } = useNavigationContext();
    const { canWrite, writeLocked } = useModuleMode('STORAGE');
    const { user, updateUser } = useAuthContext();
    const employeeId = user?.id ?? null;

    const homeFiles = useStoredList<StorageItemData>(employeeId, STORAGE_STORE.HOME);
    const receivedFiles = useStoredList<StorageItemData>(employeeId, STORAGE_STORE.RECEIVED);
    const [currentPage, setCurrentPage] = useState<TabRecord<number>>({ HOME: 1, RECEIVED: 1 });
    const [hasNextPage, setHasNextPage] = useState<TabRecord<boolean>>({ HOME: false, RECEIVED: false });
    const pendingAdd = useIdSet();
    const pendingChange = useIdSet();
    const employeeIdRef = useRef(employeeId);
    const [reloadTick, setReloadTick] = useState(0);
    const setFiles = useCallback((target: StorageTabId, action: SetStateAction<StorageItemData[]>) => {
        const owner = employeeIdRef.current;
        if (!owner) return;
        void updateStorageFiles(owner, target, (current) => (typeof action === 'function' ? action(current) : action));
    }, []);

    const renameDialog = useDialog<StorageRenameInstance>();
    const shareDialog = useDialog<StorageShareInstance>();

    const scoped = useScopedStorage();
    const [tab, setTabState] = useState(() => readTabId(TABS, scoped.get(ScopedKey.tab.storage, TABS[0].id)));
    const setTab = (next: string) => {
        const id = readTabId(TABS, next);
        startTransition(() => setTabState(id));
        scoped.set(ScopedKey.tab.storage, id);
    };
    const activeTab = TABS.find(({ id }) => id === tab) ?? TABS[0];
    const fetchedRef = useRef<TabRecord<boolean>>({ HOME: false, RECEIVED: false });
    const activeFiltersRef = useRef<TabRecord<{ order: typeof filters.order } | null>>({ HOME: null, RECEIVED: null });
    const pendingTempIdsRef = useRef<string[]>([]);
    const userRef = useRef(user);
    const receivedFilesRef = useRef(receivedFiles);
    useEffect(() => {
        userRef.current = user;
        receivedFilesRef.current = receivedFiles;
    }, [user, receivedFiles]);
    const liveRevision = useRef(0);
    const liveChanges = useRef<TabRecord<Map<string, LiveChange>>>({ HOME: new Map(), RECEIVED: new Map() });
    const rememberChange = (target: StorageTabId, id: string, item: StorageItemData | null) => {
        liveChanges.current[target].set(id, { revision: ++liveRevision.current, item });
    };
    const reconcileIncoming = useCallback(
        (target: StorageTabId, items: StorageItemData[], revision: number, includeUpdates: boolean) => {
            const updated = new Map(items.map((item) => [item.id, item]));
            for (const [id, change] of liveChanges.current[target]) {
                if (change.revision <= revision) continue;
                if (change.item && includeUpdates) updated.set(id, change.item);
                else updated.delete(id);
            }
            return [...updated.values()];
        },
        [],
    );

    useEffect(() => {
        employeeIdRef.current = employeeId;
    }, [employeeId]);

    const refreshStorage = useCallback(async () => {
        const id = employeeIdRef.current;
        if (!id) return;
        const employee = await AuthService.loadEmployee(id).catch(() => null);
        if (employee?.storage) updateUser({ storage: employee.storage });
    }, [updateUser]);

    const adjustStorage = (delta: number) => {
        const storage = userRef.current?.storage;
        if (storage) updateUser({ storage: adjustStorageSummary(storage, delta) });
        void refreshStorage();
    };

    const refreshedTickRef = useRef<number | null>(null);
    useEffect(() => {
        if (page !== 'STORAGE' || !employeeId || refreshedTickRef.current === reconnectTick) return;
        refreshedTickRef.current = reconnectTick;
        void refreshStorage();
    }, [page, employeeId, reconnectTick, refreshStorage]);

    const [storedSearchResults, setSearchResults] = useState<SearchState | null>(null);
    const [submittedSearch, setSubmittedSearch] = useState<{ query: string } | null>(null);
    const searchQuery = submittedSearch?.query ?? '';
    const searchScope = useMemo(
        () => ({ submittedSearch, filters, employeeId, reconnectTick }),
        [submittedSearch, filters, employeeId, reconnectTick],
    );
    const searchScopeRef = useRef(searchScope);
    useEffect(() => {
        searchScopeRef.current = searchScope;
    }, [searchScope]);
    const searchResults = storedSearchResults?.scope === searchScope ? storedSearchResults : null;

    if (page === 'STORAGE') register({ searchEnabled: true, orderToggle: true, hint: activeTab.hint });

    useEffect(() => {
        if (page !== 'STORAGE') return;
        setHintText(activeTab.hint);
    }, [page, activeTab, setHintText]);

    onSearch((q) => setSubmittedSearch(q.trim() ? { query: q.trim() } : null));

    const searchedScopeRef = useRef<object | null>(null);
    useEffect(() => {
        if (!submittedSearch || page !== 'STORAGE') {
            searchedScopeRef.current = null;
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setSearchResults(null);
            return;
        }
        if (searchedScopeRef.current === searchScope) return;
        searchedScopeRef.current = searchScope;
        const isCurrent = () => searchedScopeRef.current === searchScope;
        const revision = liveRevision.current;
        const searchTab = (id: StorageTabId) =>
            StorageService.search({ tab: API_TAB_KEY[id], q: submittedSearch.query, page: 1, ...filters });
        Promise.all([searchTab('HOME'), searchTab('RECEIVED')])
            .then(([home, received]) => {
                if (!isCurrent()) return;
                setSearchResults({
                    scope: searchScope,
                    files: [
                        ...reconcileIncoming('HOME', home.files, revision, false),
                        ...reconcileIncoming('RECEIVED', received.files, revision, false),
                    ],
                    pages: {
                        HOME: { page: home.pagination.current_page, hasNext: home.pagination.has_next },
                        RECEIVED: { page: received.pagination.current_page, hasNext: received.pagination.has_next },
                    },
                });
            })
            .catch((error) => {
                if (!isCurrent()) return;
                searchedScopeRef.current = null;
                enqueue({ message: failureMessage(error, 'Failed to load search results') });
            });
    }, [submittedSearch, filters, page, searchScope, enqueue, reconcileIncoming]);

    useEffect(() => {
        if (!query.trim()) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setSearchResults(null);
            setSubmittedSearch(null);
        }
    }, [query]);

    const handledTicksRef = useRef({ reconnectTick, reloadTick });
    useEffect(() => {
        const handled = handledTicksRef.current;
        if (handled.reconnectTick === reconnectTick && handled.reloadTick === reloadTick) return;
        handledTicksRef.current = { reconnectTick, reloadTick };
        fetchedRef.current = { HOME: false, RECEIVED: false };
    }, [reconnectTick, reloadTick]);

    useEffect(
        () =>
            operationQueue.onReconciliation(
                () => setReloadTick((tick) => tick + 1),
                ({ endpoint }) => endpoint.startsWith('storage.'),
            ),
        [],
    );

    useEffect(() => {
        if (page !== 'STORAGE' || !employeeId) return;
        TABS.forEach(({ id }) => {
            const active = activeFiltersRef.current[id];
            const filterChanged = active !== null && active.order !== filters.order;
            if (fetchedRef.current[id] && !filterChanged) return;
            fetchedRef.current[id] = true;
            const requested = { order: filters.order };
            activeFiltersRef.current[id] = requested;
            const isCurrent = () => employeeIdRef.current === employeeId && activeFiltersRef.current[id] === requested;
            const revision = liveRevision.current;
            StorageService.getList({ tab: API_TAB_KEY[id], page: 1, ...requested })
                .then((result) => {
                    if (!isCurrent()) return;
                    const incoming = reconcileIncoming(id, result.files, revision, true);
                    setFiles(id, (prev) => [
                        ...replaceByIdStable(prev, incoming, jsonEqual),
                        ...prev.filter((item) => pendingTempIdsRef.current.includes(item.id)),
                    ]);
                    setCurrentPage((prev) => ({ ...prev, [id]: result.pagination.current_page }));
                    setHasNextPage((prev) => ({ ...prev, [id]: result.pagination.has_next }));
                })
                .catch((error) => {
                    if (!isCurrent()) return;
                    fetchedRef.current[id] = false;
                    enqueue({ message: failureMessage(error, 'Failed to load files') });
                });
        });
    }, [page, employeeId, filters, enqueue, reconnectTick, reloadTick, reconcileIncoming, setFiles]);

    const handleReachedEnd = useCallback(async () => {
        if (!hasNextPage[tab]) return;
        const requested = activeFiltersRef.current[tab];
        if (!requested || requested.order !== filters.order) return;
        const revision = liveRevision.current;
        try {
            const result = await StorageService.getList({
                tab: API_TAB_KEY[tab],
                page: currentPage[tab] + 1,
                order: filters.order,
            });
            if (activeFiltersRef.current[tab] !== requested) return;
            const incoming = reconcileIncoming(tab, result.files, revision, true);
            applyPageResult(
                (action) => setFiles(tab, action),
                (action) => setCurrentPage((prev) => ({ ...prev, [tab]: resolveAction(action, prev[tab]) })),
                (action) => setHasNextPage((prev) => ({ ...prev, [tab]: resolveAction(action, prev[tab]) })),
                incoming,
                result.pagination,
                'bootstrap',
            );
        } catch (error) {
            enqueue({ message: failureMessage(error, 'Failed to load more files') });
        }
    }, [tab, hasNextPage, currentPage, filters, enqueue, reconcileIncoming, setFiles]);

    const applyFileUpdate = (target: StorageTabId, file: StorageItemData) => {
        rememberChange(target, file.id, file);
        setFiles(target, (prev) => mergeById(prev, [file]));
        setSearchResults((prev) =>
            prev ? { ...prev, files: prev.files.map((item) => (item.id === file.id ? file : item)) } : prev,
        );
    };

    const removeFile = (target: StorageTabId, id: string) => {
        rememberChange(target, id, null);
        setFiles(target, (prev) => prev.filter((file) => file.id !== id));
        setSearchResults((prev) => (prev ? { ...prev, files: prev.files.filter((file) => file.id !== id) } : prev));
    };

    const handleEmployeeChange = (id: string) => {
        if (receivedFilesRef.current.some((file) => file.employee_id === id)) setReloadTick((tick) => tick + 1);
        if (id === userRef.current?.id) void refreshStorage();
    };

    useSocketEvents(
        {
            'storage:file:create': ({ file }) => {
                rememberChange('HOME', file.id, file);
                const pendingTempIds = pendingTempIdsRef.current;
                setFiles('HOME', (prev) => {
                    if (prev.some(({ id }) => id === file.id)) return prev;
                    const temp = prev.find(
                        (item) =>
                            pendingTempIds.includes(item.id) && item.name === file.name && item.size === file.size,
                    );
                    if (temp) return prev.map((item) => (item.id === temp.id ? file : item));
                    return [...prev, file];
                });
            },
            'storage:file:modify': ({ file }) => applyFileUpdate('HOME', file),
            'storage:file:remove': ({ id }) => removeFile('HOME', id),
            'storage:received:create': ({ file }) => applyFileUpdate('RECEIVED', file),
            'storage:received:modify': ({ file }) => applyFileUpdate('RECEIVED', file),
            'storage:received:remove': ({ id }) => removeFile('RECEIVED', id),
            'employees:modify': ({ employee }) => handleEmployeeChange(employee.id),
            'employees:deactivate': ({ id }) => handleEmployeeChange(id),
            'employees:reactivate': ({ id }) => handleEmployeeChange(id),
        },
        [],
    );

    const handleSearchLoadMore = useCallback(async () => {
        const paging = searchResults?.pages[tab];
        if (!paging?.hasNext) return;
        const searchedTab = tab;
        const ownerId = employeeIdRef.current;
        const scope = searchScopeRef.current;
        const revision = liveRevision.current;
        const result = await StorageService.search({
            tab: API_TAB_KEY[searchedTab],
            q: searchQuery,
            page: paging.page + 1,
            order: filters.order,
        });
        if (employeeIdRef.current !== ownerId || searchScopeRef.current !== scope) return;
        const incoming = reconcileIncoming(searchedTab, result.files, revision, false);
        setSearchResults((prev) =>
            prev?.scope === scope
                ? {
                      scope,
                      files: mergeById(prev.files, incoming),
                      pages: {
                          ...prev.pages,
                          [searchedTab]: { page: result.pagination.current_page, hasNext: result.pagination.has_next },
                      },
                  }
                : null,
        );
    }, [searchResults, searchQuery, tab, filters, reconcileIncoming, setSearchResults]);

    const listedFiles = useMemo(
        () => orderStorageFiles(tab === 'HOME' ? homeFiles : receivedFiles, filters),
        [tab, homeFiles, receivedFiles, filters],
    );
    const tabSearchHits = useMemo(
        () => searchResults?.files.filter((file) => isReceivedStorageFile(file) === (tab === 'RECEIVED')) ?? EMPTY,
        [searchResults, tab],
    );
    const pendingSearchHits = usePendingChanges(employeeId, STORAGE_STORE[tab], tabSearchHits);
    const tabFiles = useMemo(() => {
        if (!searchQuery) return listedFiles;
        return orderStorageFiles(pendingSearchHits, filters);
    }, [pendingSearchHits, listedFiles, searchQuery, filters]);
    const tabHasNext = searchQuery ? (searchResults?.pages[tab].hasNext ?? false) : hasNextPage[tab];

    useEffect(() => {
        if (page === 'STORAGE' && !searchQuery && tabFiles.length === 0 && hasNextPage[tab]) void handleReachedEnd();
    }, [page, searchQuery, tab, tabFiles.length, hasNextPage, handleReachedEnd]);

    const findFile = (id: string): StorageItemData | undefined => {
        const listed = tab === 'HOME' ? homeFiles : receivedFiles;
        return listed.find((file) => file.id === id) ?? searchResults?.files.find((file) => file.id === id);
    };

    const findOwnedFile = (id: string): StorageFileData | undefined => {
        const file = homeFiles.find((item) => item.id === id) ?? searchResults?.files.find((item) => item.id === id);
        return isOwnedFile(file) ? file : undefined;
    };

    const updateEverywhere = (update: (list: StorageItemData[]) => StorageItemData[]) => {
        setFiles('HOME', update);
        setSearchResults((prev) => (prev ? { ...prev, files: update(prev.files) } : prev));
    };

    const handleUpload = (files: File[]) => {
        const owner = userRef.current?.id;
        if (!owner || !canWrite || writeLocked) return;
        const problem = storageUploadProblem(files, userRef.current?.storage?.left ?? 0);
        if (problem) {
            enqueue({ message: problem, immediate: true });
            return;
        }
        const createdAt = new Date().toISOString();
        const tempIds = files.map((_, index) => `temp_${Date.now()}_${index}`);
        const optimistic: StorageFileData[] = files.map((file, index) => ({
            id: tempIds[index]!,
            employee_id: owner,
            name: file.name,
            size: file.size,
            mime: file.type,
            public: false,
            shared_ids: [],
            created_at: createdAt,
            updated_at: createdAt,
        }));
        setFiles('HOME', (prev) => (filters.order === 'NEW' ? [...optimistic, ...prev] : [...prev, ...optimistic]));
        tempIds.forEach((id) => pendingAdd.add(id));
        pendingTempIdsRef.current.push(...tempIds);
        const settle = () => {
            tempIds.forEach((id) => pendingAdd.remove(id));
            pendingTempIdsRef.current = pendingTempIdsRef.current.filter((id) => !tempIds.includes(id));
        };
        StorageService.create(files)
            .then((created) => {
                created.forEach((file) => rememberChange('HOME', file.id, file));
                setFiles('HOME', (prev) => settleTempItems(prev, tempIds, created));
                adjustStorage(created.reduce((sum, file) => sum + file.size, 0));
            })
            .catch((error) => {
                setFiles('HOME', (prev) => prev.filter((file) => !tempIds.includes(file.id)));
                enqueue({ message: failureMessage(error, 'Failed to upload files'), immediate: true });
            })
            .finally(settle);
    };

    const fileInputRef = useRef<HTMLInputElement>(null);
    const openFilePicker = () => fileInputRef.current?.click();
    const handlePick = (event: ChangeEvent<HTMLInputElement>) => {
        const picked = Array.from(event.target.files ?? []);
        event.target.value = '';
        if (picked.length) handleUpload(picked);
    };
    const { isDropping, dropHandlers } = useFileDrop(tab === 'HOME' && canWrite && !writeLocked, handleUpload);

    const commitModify = (
        id: string,
        payload: StorageModifyPayload,
        apply: (file: StorageFileData) => StorageFileData,
        messages: { message: string; failure: string },
        reopen: (error: unknown) => void,
    ) => {
        const target = findOwnedFile(id);
        if (!target) return;
        const restore = (file: StorageItemData) => (file.id === id ? target : file);
        updateEverywhere((list) => list.map((file) => (file.id === id && isOwnedFile(file) ? apply(file) : file)));
        pendingChange.add(id);
        enqueueUndoable(enqueue, {
            ...messages,
            commit: () => StorageService.modify(id, payload),
            onSuccess: (file) => {
                if (file === undefined) return;
                if (file) applyFileUpdate('HOME', file);
                else removeFile('HOME', id);
            },
            revert: () => updateEverywhere((list) => list.map(restore)),
            pending: homeFiles.some((file) => file.id === id)
                ? [{ employeeId, store: STORAGE_STORE.HOME, ids: [id] }]
                : [],
            settle: () => pendingChange.remove(id),
            reopen,
        });
    };

    const handleRename = (id: string) => {
        const target = findOwnedFile(id);
        if (target) renameDialog.open({ fileId: id, name: target.name, restored: false });
    };

    const handleRenameSave = (instance: StorageRenameInstance, name: string, close: () => void) => {
        close();
        const target = findOwnedFile(instance.fileId);
        if (!target || target.name === name) return;
        commitModify(
            instance.fileId,
            { name },
            (file) => ({ ...file, name }),
            { message: 'File will be renamed', failure: 'Failed to rename file' },
            (error) =>
                renameDialog.open({
                    fileId: instance.fileId,
                    name,
                    restored: true,
                    serverErrors: serverFieldErrorsOf(error),
                }),
        );
    };

    const handleShare = (id: string) => {
        const target = findOwnedFile(id);
        if (target) shareDialog.open({ fileId: id, file: target, draft: null });
    };

    const handleShareSave = (instance: StorageShareInstance, payload: ShareDialogPayload, close: () => void) => {
        close();
        commitModify(
            instance.fileId,
            payload,
            (file) => ({ ...file, public: payload.public, shared_ids: payload.shared_ids }),
            { message: 'File sharing will be updated', failure: 'Failed to update file sharing' },
            (error) =>
                shareDialog.open({
                    fileId: instance.fileId,
                    file: findOwnedFile(instance.fileId) ?? instance.file,
                    draft: { isPublic: payload.public, sharedIds: payload.shared_ids },
                    serverErrors: serverFieldErrorsOf(error),
                }),
        );
    };

    const handleRemove = (id: string) => {
        const target = findOwnedFile(id);
        if (!target) return;
        const listIndex = homeFiles.findIndex((file) => file.id === id);
        const searchIndex = searchResults?.files.findIndex((file) => file.id === id) ?? -1;
        const scope = searchScopeRef.current;

        updateEverywhere((list) => list.filter((file) => file.id !== id));

        enqueueUndoable(enqueue, {
            message: 'File will be removed',
            failure: 'Failed to remove file',
            commit: () => StorageService.remove(id),
            onSuccess: (removed) => {
                removeFile('HOME', id);
                if (removed !== undefined) adjustStorage(-target.size);
            },
            pending: [{ employeeId, store: STORAGE_STORE.HOME, ids: [id] }],
            revert: () => {
                if (listIndex !== -1) setFiles('HOME', (list) => restoreById(list, target, listIndex));
                if (searchIndex !== -1 && searchScopeRef.current === scope)
                    setSearchResults((prev) =>
                        prev ? { ...prev, files: restoreById(prev.files, target, searchIndex) } : prev,
                    );
            },
        });
    };

    const handleDownload = async (id: string): Promise<void> => {
        const target = findFile(id);
        if (!target) return;
        enqueue({ message: 'File will be downloaded', immediate: true });
        const blob = await StorageService.download(id);
        if (!blob) {
            enqueue({ message: 'Failed to download file', immediate: true });
            return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = target.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 0);
    };

    const handlePreview = async (id: string): Promise<void> => {
        const target = findFile(id);
        const kind = target ? previewKindOf(target.name, target.mime) : null;
        if (!target || !kind) return;
        const blob = await StorageService.download(id);
        if (!blob) {
            enqueue({ message: 'Failed to load file', immediate: true });
            return;
        }
        await openPreview({ files: [{ blob, label: target.name, type: kind }], hideOptions: true });
    };

    const renameNameOf = ({ fileId, name, restored }: StorageRenameInstance) =>
        restored ? name : (findOwnedFile(fileId)?.name ?? name);
    const shareFileOf = ({ fileId, file }: StorageShareInstance) => findOwnedFile(fileId) ?? file;

    const lockedIds = useMemo(
        () => (pendingChange.ids.size === 0 ? pendingAdd.ids : new Set([...pendingAdd.ids, ...pendingChange.ids])),
        [pendingAdd.ids, pendingChange.ids],
    );

    return {
        canWrite,
        writeLocked,
        tab,
        setTab,
        tabFiles,
        tabHasNext,
        fileInputRef,
        openFilePicker,
        handlePick,
        isDropping,
        dropHandlers,
        renameDialog,
        shareDialog,
        renameNameOf,
        shareFileOf,
        pendingAddIds: lockedIds,
        handleRename,
        handleRenameSave,
        handleShare,
        handleShareSave,
        handleRemove,
        handleDownload,
        handlePreview,
        handleReachedEnd: searchQuery ? handleSearchLoadMore : handleReachedEnd,
    };
}
