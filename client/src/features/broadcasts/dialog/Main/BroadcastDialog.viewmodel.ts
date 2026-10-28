import { useState, useEffect } from 'react';
import dayjs from 'utils/dayjs';
import type { Dayjs } from 'dayjs';
import { getAvailableTimeOptions, getDefaultTime, FREQUENCY_OPTIONS } from 'components';
import type { Employee } from 'providers/EmployeeProvider';
import type { Frequency } from 'components';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { MIN_CHARS, MAX_CHARS, TIME_OPTIONS } from './BroadcastDialog.model';
import type { BroadcastDialogProps } from './BroadcastDialog.types';

const DEFAULT_FREQUENCY: Frequency = FREQUENCY_OPTIONS[0].value;

export function useBroadcastDialogViewModel({
    isOpen,
    mode = 'compose',
    viewRecord,
    initialData,
    serverFieldErrors,
    onSend,
}: Pick<BroadcastDialogProps, 'isOpen' | 'mode' | 'viewRecord' | 'initialData' | 'serverFieldErrors' | 'onSend'>) {
    const isView = mode === 'view';

    const [recipients, setRecipients] = useState<Employee[]>([]);
    const [viewRecipients, setViewRecipients] = useState<string[]>([]);
    const [sendToEveryone, setSendToEveryone] = useState(false);
    const [includeFamily, setIncludeFamily] = useState(false);
    const [content, setContent] = useState('');
    const [repeat, setRepeat] = useState(false);
    const [frequency, setFrequency] = useState<Frequency>(DEFAULT_FREQUENCY);
    const [scheduleForLater, setScheduleForLater] = useState(false);
    const [scheduleDate, setScheduleDate] = useState<Dayjs | null>(() => dayjs());
    const [scheduleTime, setScheduleTime] = useState<string | null>(() =>
        getDefaultTime(getAvailableTimeOptions(TIME_OPTIONS, dayjs(), dayjs())),
    );
    const [recipientsError, setRecipientsError] = useState(false);
    const [contentError, setContentError] = useState(false);
    const [scheduleDateError, setScheduleDateError] = useState(false);
    const [scheduleTimeError, setScheduleTimeError] = useState(false);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

    const clearFieldError = (field: string) =>
        setFieldErrors((prev) => {
            if (!(field in prev)) return prev;
            const next = { ...prev };
            delete next[field];
            return next;
        });

    useEffect(() => {
        if (!isOpen) return;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setRecipientsError(false);
        setContentError(false);
        setScheduleDateError(false);
        setScheduleTimeError(false);
        setFieldErrors(flattenFieldErrors(serverFieldErrors));

        const defaultDate = dayjs();
        const defaultTime = getDefaultTime(getAvailableTimeOptions(TIME_OPTIONS, defaultDate, defaultDate));

        if (isView && viewRecord) {
            setViewRecipients(viewRecord.recipients);
            setSendToEveryone(viewRecord.recipients.length === 0);
            setContent(viewRecord.message);
            setIncludeFamily(viewRecord.cc_family);
            setRepeat(!!viewRecord.frequency);
            setFrequency(viewRecord.frequency ?? DEFAULT_FREQUENCY);
            if (viewRecord.scheduled_at) {
                setScheduleForLater(true);
                setScheduleDate(dayjs(viewRecord.scheduled_at));
                setScheduleTime(dayjs(viewRecord.scheduled_at).format('HH:mm'));
            } else {
                setScheduleForLater(false);
                setScheduleDate(defaultDate);
                setScheduleTime(defaultTime);
            }
        } else if (initialData) {
            setRecipients(initialData.recipients);
            setSendToEveryone(initialData.recipients.length === 0);
            setIncludeFamily(initialData.cc_family);
            setContent(initialData.content);
            setRepeat(!!initialData.frequency);
            setFrequency(initialData.frequency ?? DEFAULT_FREQUENCY);
            if (initialData.scheduled_at) {
                setScheduleForLater(true);
                setScheduleDate(dayjs(initialData.scheduled_at.date));
                setScheduleTime(initialData.scheduled_at.time);
            } else {
                setScheduleForLater(false);
                setScheduleDate(defaultDate);
                setScheduleTime(defaultTime);
            }
        } else {
            setRecipients([]);
            setSendToEveryone(false);
            setIncludeFamily(false);
            setContent('');
            setRepeat(false);
            setFrequency(DEFAULT_FREQUENCY);
            setScheduleForLater(false);
            setScheduleDate(defaultDate);
            setScheduleTime(defaultTime);
        }
    }, [isOpen, viewRecord, isView, initialData, serverFieldErrors]);

    const handleSend = () => {
        const rErr = !sendToEveryone && recipients.length === 0;
        const cErr = content.trim().length < MIN_CHARS || content.length > MAX_CHARS;
        const dErr = scheduleForLater && !scheduleDate;
        const tErr = scheduleForLater && !scheduleTime;
        if (rErr || cErr || dErr || tErr) {
            setRecipientsError(rErr);
            setContentError(cErr);
            setScheduleDateError(dErr);
            setScheduleTimeError(tErr);
            return;
        }
        onSend({
            recipients: sendToEveryone ? [] : recipients,
            cc_family: includeFamily,
            content,
            scheduled_at:
                scheduleForLater && scheduleDate && scheduleTime
                    ? { date: scheduleDate.format('YYYY-MM-DD'), time: scheduleTime }
                    : undefined,
            frequency: repeat ? frequency : undefined,
        });
    };

    return {
        isView,
        recipients,
        setRecipients,
        viewRecipients,
        sendToEveryone,
        setSendToEveryone,
        includeFamily,
        setIncludeFamily,
        content,
        setContent,
        repeat,
        setRepeat,
        frequency,
        setFrequency,
        scheduleForLater,
        setScheduleForLater,
        scheduleDate,
        setScheduleDate,
        scheduleTime,
        setScheduleTime,
        recipientsError,
        setRecipientsError,
        contentError,
        setContentError,
        scheduleDateError,
        setScheduleDateError,
        scheduleTimeError,
        setScheduleTimeError,
        fieldErrors,
        clearFieldError,
        handleSend,
    };
}
