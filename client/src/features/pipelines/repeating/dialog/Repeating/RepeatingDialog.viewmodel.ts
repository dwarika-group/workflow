import { useState, useEffect, useRef } from 'react';
import dayjs, { combineDateAndTime } from 'utils/dayjs';
import type { Dayjs } from 'dayjs';
import { getAvailableTimeOptions, getDefaultTime } from 'components';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { repeatStartOrNull } from 'utils/repeatStart';
import { RepeatingService } from 'features/pipelines/repeating/service/RepeatingService';
import type { RepeatingDialogPayload, RepeatingDialogProps } from './RepeatingDialog.types';
import { NAME_MIN_CHARS, NAME_MAX_CHARS, TIME_OPTIONS } from './RepeatingDialog.model';

interface DirtySnapshot {
    projectId: string;
    name: string;
    frequency: string;
    date: string;
    time: string;
}

export function useRepeatingDialogViewModel({
    isOpen,
    mode = 'edit',
    viewRecord,
    initialCreateData,
    projects,
    serverFieldErrors,
    onSave,
}: Pick<
    RepeatingDialogProps,
    'isOpen' | 'mode' | 'viewRecord' | 'initialCreateData' | 'projects' | 'serverFieldErrors' | 'onSave'
>) {
    const isView = mode === 'view';

    const [projectId, setProjectId] = useState('');
    const [name, setName] = useState('');
    const [frequency, setFrequency] = useState<RepeatingDialogPayload['frequency']>('DAILY');
    const [date, setDate] = useState<Dayjs | null>(() => repeatStartOrNull(dayjs()));
    const [time, setTime] = useState<string | null>(() =>
        getDefaultTime(getAvailableTimeOptions(TIME_OPTIONS, dayjs(), dayjs())),
    );

    const [projectIdError, setProjectIdError] = useState(false);
    const [nameError, setNameError] = useState(false);
    const [dateError, setDateError] = useState(false);
    const [timeError, setTimeError] = useState(false);
    const [nameServerError, setNameServerError] = useState<string | undefined>(undefined);

    const initialRef = useRef<DirtySnapshot>({
        projectId: '',
        name: '',
        frequency: 'DAILY',
        date: date ? date.toISOString() : '',
        time: time ?? '',
    });

    useEffect(() => {
        if (!isOpen) return;
        let initial: DirtySnapshot;
        if (isView && viewRecord) {
            setProjectId(viewRecord.project_id);
            setName(viewRecord.name);
            setFrequency(viewRecord.frequency);
            setDate(dayjs(viewRecord.starts_at));
            setTime(dayjs(viewRecord.starts_at).format('HH:mm'));
            initial = {
                projectId: viewRecord.project_id,
                name: viewRecord.name,
                frequency: viewRecord.frequency,
                date: dayjs(viewRecord.starts_at).toISOString(),
                time: dayjs(viewRecord.starts_at).format('HH:mm'),
            };
        } else if (initialCreateData) {
            setProjectId(initialCreateData.project_id);
            setName(initialCreateData.name);
            setFrequency(initialCreateData.frequency);
            setDate(dayjs(initialCreateData.starts_at));
            setTime(dayjs(initialCreateData.starts_at).format('HH:mm'));
            initial = {
                projectId: initialCreateData.project_id,
                name: initialCreateData.name,
                frequency: initialCreateData.frequency,
                date: dayjs(initialCreateData.starts_at).toISOString(),
                time: dayjs(initialCreateData.starts_at).format('HH:mm'),
            };
        } else {
            const defaultDate = dayjs();
            const defaultTime = getDefaultTime(getAvailableTimeOptions(TIME_OPTIONS, defaultDate, defaultDate));
            const startDate = repeatStartOrNull(defaultDate);
            setProjectId('');
            setName('');
            setFrequency('DAILY');
            setDate(startDate);
            setTime(defaultTime);
            initial = {
                projectId: '',
                name: '',
                frequency: 'DAILY',
                date: startDate ? startDate.toISOString() : '',
                time: defaultTime ?? '',
            };
        }
        setProjectIdError(false);
        setNameError(false);
        setDateError(false);
        setTimeError(false);
        setNameServerError(flattenFieldErrors(serverFieldErrors).name);
        initialRef.current = initial;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, isView, viewRecord, initialCreateData]);

    const projectOptions = projects.map((p) => ({ label: p.name, value: p.id }));

    const [limitReached, setLimitReached] = useState(false);
    const limitCheckRef = useRef(0);

    useEffect(() => {
        if (isView || !projectId || !frequency) {
            setLimitReached(false);
            return;
        }
        const requestId = ++limitCheckRef.current;
        RepeatingService.checkLimit(projectId, frequency)
            .then((limitReached) => {
                if (limitCheckRef.current !== requestId) return;
                setLimitReached(limitReached);
            })
            .catch(() => {
                if (limitCheckRef.current === requestId) setLimitReached(false);
            });
    }, [isView, projectId, frequency]);

    const dirtySnapshot: DirtySnapshot = {
        projectId,
        name,
        frequency,
        date: date ? date.toISOString() : '',
        time: time ?? '',
    };

    const handleSave = () => {
        const pErr = !projectId;
        const trimmedName = name.trim();
        const nErr = trimmedName.length < NAME_MIN_CHARS || trimmedName.length > NAME_MAX_CHARS;
        const dErr = !date;
        const tErr = !time;

        if (pErr || nErr || dErr || tErr || limitReached) {
            setProjectIdError(pErr);
            setNameError(nErr);
            setDateError(dErr);
            setTimeError(tErr);
            return;
        }

        onSave({
            project_id: projectId,
            name: trimmedName,
            frequency,
            starts_at: combineDateAndTime(date!, time!),
        });
    };

    return {
        isView,
        projectId,
        setProjectId,
        projectOptions,
        name,
        setName,
        frequency,
        setFrequency,
        date,
        setDate,
        time,
        setTime,
        projectIdError,
        setProjectIdError,
        nameError,
        setNameError,
        dateError,
        setDateError,
        timeError,
        setTimeError,
        nameServerError,
        setNameServerError,
        limitReached,
        dirtySnapshot,
        initialRef,
        handleSave,
    };
}
