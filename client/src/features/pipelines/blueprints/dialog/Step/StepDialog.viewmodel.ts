import { useState, useEffect, useRef } from 'react';
import { useContentDialogRows, useDialogSourceSync } from 'components';
import type { StepFormLink } from 'features/chainlists/shared/utility/formTarget';
import { MAX_STEP_FORM_LINKS, validateStepFormLinks } from 'features/pipelines/shared/utility/stepFormLinks';
import type { Employee } from 'providers/EmployeeProvider';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { NAME_MIN_CHARS, NAME_MAX_CHARS, MAX_DOERS, toMinutes, fromMinutes } from './StepDialog.model';
import type { DurationUnit } from './StepDialog.model';
import type { StepDialogProps, BlueprintStepOption } from './StepDialog.types';
import type { PipelineStepAction, PipelineFileUpload } from 'features/pipelines/blueprints/series/BlueprintItem.types';

interface DirtySnapshot {
    doerIds: string[];
    name: string;
    color: string | null;
    duration: number | null;
    setting_async_mode: boolean;
    setting_inherit_time: boolean;
    setting_examine_timetable: boolean;
    setting_notify_doers: boolean;
    setting_choose_doer: boolean;
    setting_remarks: boolean;
    setting_form_submit: boolean;
    form_links: StepFormLink[];
    setting_file_upload: PipelineFileUpload;
    setting_record_location: boolean;
    setting_additional_duration: boolean;
    setting_utility_mode: boolean;
    setting_yes_action: PipelineStepAction;
    setting_yes_jump_step_id: string | null;
    setting_no_action: PipelineStepAction;
    setting_no_jump_step_id: string | null;
    setting_skip_action: PipelineStepAction;
    setting_skip_jump_step_id: string | null;
}

const createFormLink = (): StepFormLink => ({ label: '', form: '' });

const sortedIds = (doers: Employee[]) => [...doers].map((d) => d.id).sort();

export function useStepDialogViewModel({
    isOpen,
    mode = 'edit',
    viewRecord,
    initialData,
    isFirstStep = false,
    allSteps = [],
    currentStepId,
    serverFieldErrors,
    onSave,
}: Pick<
    StepDialogProps,
    | 'isOpen'
    | 'mode'
    | 'viewRecord'
    | 'initialData'
    | 'isFirstStep'
    | 'allSteps'
    | 'currentStepId'
    | 'serverFieldErrors'
    | 'onSave'
>) {
    const isView = mode === 'view';

    const [doers, setDoers] = useState<Employee[]>([]);
    const [viewDoerNames, setViewDoerNames] = useState<string[]>([]);
    const [name, setName] = useState('');
    const [color, setColor] = useState<string | null>(null);
    const [durationUnit, setDurationUnit] = useState<DurationUnit>('MINUTES');
    const [durationValue, setDurationValue] = useState<number | null>(null);
    const [setting_async_mode, setSettingAsyncMode] = useState(false);
    const [setting_inherit_time, setSettingInheritTime] = useState(false);
    const [setting_examine_timetable, setSettingExamineTimetable] = useState(false);
    const [setting_notify_doers, setSettingNotifyDoers] = useState(false);
    const [setting_choose_doer, setSettingChooseDoer] = useState(false);
    const [setting_remarks, setSettingRemarks] = useState(false);
    const [formSubmitEnabled, setFormSubmitEnabled] = useState(false);
    const formLinkCount = useRef(0);
    const formRows = useContentDialogRows<StepFormLink>({
        createRow: createFormLink,
        initial: [],
        canAddOnEnter: formLinkCount.current < MAX_STEP_FORM_LINKS,
        isRowValid: (row) => validateStepFormLinks([row]),
    });
    formLinkCount.current = formRows.rows.length;
    const setting_form_submit = formSubmitEnabled;
    const form_links = formSubmitEnabled
        ? formRows.rows.map(({ label, form }) => ({ label: label.trim(), form: form.trim() }))
        : [];
    const formLinksValid = validateStepFormLinks(formSubmitEnabled ? form_links : null);

    const loadFormSubmit = (enabled: boolean, links: StepFormLink[]) => {
        const rows = enabled && links.length === 0 && !isView ? [createFormLink()] : links;
        setFormSubmitEnabled(enabled);
        formRows.setRows(rows);
        formRows.setRowErrors(rows.map(() => false));
    };

    const handleFormSubmitChange = (enabled: boolean) => {
        setFormSubmitEnabled(enabled);
        if (enabled && formRows.rows.length === 0) {
            formRows.setRows([createFormLink()]);
            formRows.setRowErrors([false]);
        }
    };

    const [setting_file_upload, setSettingFileUploadRaw] = useState<PipelineFileUpload>('DISABLED');
    const [setting_record_location, setSettingRecordLocation] = useState(false);
    const [setting_additional_duration, setSettingAdditionalDuration] = useState(false);
    const [setting_utility_mode, setSettingUtilityMode] = useState(false);
    const [setting_yes_action, setSettingYesActionRaw] = useState<PipelineStepAction>('CONTINUE_NEXT');
    const [setting_yes_jump_step_id, setSettingYesJumpStepId] = useState<string | null>(null);
    const [setting_no_action, setSettingNoActionRaw] = useState<PipelineStepAction>('STOP');
    const [setting_no_jump_step_id, setSettingNoJumpStepId] = useState<string | null>(null);
    const [setting_skip_action, setSettingSkipActionRaw] = useState<PipelineStepAction>('CONTINUE_NEXT');
    const [setting_skip_jump_step_id, setSettingSkipJumpStepId] = useState<string | null>(null);
    const [viewYesStepName, setViewYesStepName] = useState<string | null>(null);
    const [viewNoStepName, setViewNoStepName] = useState<string | null>(null);
    const [viewSkipStepName, setViewSkipStepName] = useState<string | null>(null);
    const [nameError, setNameError] = useState(false);
    const [durationError, setDurationError] = useState(false);
    const [doersError, setDoersError] = useState(false);
    const [nameServerError, setNameServerError] = useState<string | undefined>(undefined);
    const initialRef = useRef<DirtySnapshot>({
        doerIds: [],
        name: '',
        color: null,
        duration: null,
        setting_async_mode: false,
        setting_inherit_time: false,
        setting_examine_timetable: false,
        setting_notify_doers: false,
        setting_choose_doer: false,
        setting_remarks: false,
        setting_form_submit: false,
        form_links: [],
        setting_file_upload: 'DISABLED',
        setting_record_location: false,
        setting_additional_duration: false,
        setting_utility_mode: false,
        setting_yes_action: 'CONTINUE_NEXT',
        setting_yes_jump_step_id: null,
        setting_no_action: 'STOP',
        setting_no_jump_step_id: null,
        setting_skip_action: 'CONTINUE_NEXT',
        setting_skip_jump_step_id: null,
    });

    const dirtyCheckRef = useRef<() => boolean>(() => false);
    const syncVersion = useDialogSourceSync({
        isOpen: isOpen && !isView,
        source: initialData ? { ...initialData, doers: sortedIds(initialData.doers) } : null,
        isDirty: () => dirtyCheckRef.current(),
    });

    useEffect(() => {
        if (!isOpen) return;
        setNameError(false);
        setDurationError(false);
        setDoersError(false);
        setNameServerError(flattenFieldErrors(serverFieldErrors).name);

        if (isView && viewRecord) {
            setViewDoerNames(viewRecord.doerNames);
            setName(viewRecord.name);
            setColor(viewRecord.color);
            const { unit, value } = fromMinutes(viewRecord.duration);
            setDurationUnit(unit);
            setDurationValue(value);
            setSettingAsyncMode(viewRecord.setting_async_mode);
            setSettingInheritTime(viewRecord.setting_inherit_time);
            setSettingExamineTimetable(viewRecord.setting_examine_timetable);
            setSettingNotifyDoers(viewRecord.setting_notify_doers);
            setSettingChooseDoer(viewRecord.setting_choose_doer);
            setSettingRemarks(viewRecord.setting_remarks);
            loadFormSubmit(viewRecord.setting_form_submit, viewRecord.form_links);
            setSettingFileUploadRaw(viewRecord.setting_file_upload);
            setSettingRecordLocation(viewRecord.setting_record_location);
            setSettingAdditionalDuration(viewRecord.setting_additional_duration);
            setSettingUtilityMode(viewRecord.setting_utility_mode);
            setSettingYesActionRaw(viewRecord.setting_yes_action);
            setViewYesStepName(viewRecord.yesStepName);
            setSettingNoActionRaw(viewRecord.setting_no_action);
            setViewNoStepName(viewRecord.noStepName);
            setSettingSkipActionRaw(viewRecord.setting_skip_action);
            setViewSkipStepName(viewRecord.skipStepName);
            return;
        }

        setDoers(initialData?.doers ?? []);
        setName(initialData?.name ?? '');
        setColor(initialData?.color ?? null);
        if (initialData) {
            const { unit, value } = fromMinutes(initialData.duration);
            setDurationUnit(unit);
            setDurationValue(value);
            setSettingAsyncMode(initialData.setting_async_mode);
            setSettingInheritTime(initialData.setting_inherit_time);
            setSettingExamineTimetable(initialData.setting_examine_timetable);
            setSettingNotifyDoers(initialData.setting_notify_doers);
            setSettingChooseDoer(initialData.setting_choose_doer);
            setSettingRemarks(initialData.setting_remarks);
            loadFormSubmit(initialData.setting_form_submit, initialData.form_links);
            setSettingFileUploadRaw(initialData.setting_file_upload);
            setSettingRecordLocation(initialData.setting_record_location);
            setSettingAdditionalDuration(initialData.setting_additional_duration);
            setSettingUtilityMode(initialData.setting_utility_mode);
            setSettingYesActionRaw(initialData.setting_yes_action);
            setSettingYesJumpStepId(initialData.setting_yes_jump_step_id);
            setSettingNoActionRaw(initialData.setting_no_action);
            setSettingNoJumpStepId(initialData.setting_no_jump_step_id);
            setSettingSkipActionRaw(initialData.setting_skip_action);
            setSettingSkipJumpStepId(initialData.setting_skip_jump_step_id);
            initialRef.current = {
                doerIds: sortedIds(initialData.doers),
                name: initialData.name,
                color: initialData.color,
                duration: initialData.duration,
                setting_async_mode: initialData.setting_async_mode,
                setting_inherit_time: initialData.setting_inherit_time,
                setting_examine_timetable: initialData.setting_examine_timetable,
                setting_notify_doers: initialData.setting_notify_doers,
                setting_choose_doer: initialData.setting_choose_doer,
                setting_remarks: initialData.setting_remarks,
                setting_form_submit: initialData.setting_form_submit,
                form_links: initialData.form_links,
                setting_file_upload: initialData.setting_file_upload,
                setting_record_location: initialData.setting_record_location,
                setting_additional_duration: initialData.setting_additional_duration,
                setting_utility_mode: initialData.setting_utility_mode,
                setting_yes_action: initialData.setting_yes_action,
                setting_yes_jump_step_id: initialData.setting_yes_jump_step_id,
                setting_no_action: initialData.setting_no_action,
                setting_no_jump_step_id: initialData.setting_no_jump_step_id,
                setting_skip_action: initialData.setting_skip_action,
                setting_skip_jump_step_id: initialData.setting_skip_jump_step_id,
            };
        } else {
            setDurationUnit('HOURS');
            setDurationValue(1);
            setColor(null);
            setSettingAsyncMode(false);
            setSettingInheritTime(false);
            setSettingExamineTimetable(false);
            setSettingNotifyDoers(false);
            setSettingChooseDoer(false);
            setSettingRemarks(false);
            loadFormSubmit(false, []);
            setSettingFileUploadRaw('DISABLED');
            setSettingRecordLocation(false);
            setSettingAdditionalDuration(false);
            setSettingUtilityMode(false);
            setSettingYesActionRaw('CONTINUE_NEXT');
            setSettingYesJumpStepId(null);
            setSettingNoActionRaw('STOP');
            setSettingNoJumpStepId(null);
            setSettingSkipActionRaw('CONTINUE_NEXT');
            setSettingSkipJumpStepId(null);
            initialRef.current = {
                doerIds: [],
                name: '',
                color: null,
                duration: toMinutes('HOURS', 1),
                setting_async_mode: false,
                setting_inherit_time: false,
                setting_examine_timetable: false,
                setting_notify_doers: false,
                setting_choose_doer: false,
                setting_remarks: false,
                setting_form_submit: false,
                form_links: [],
                setting_file_upload: 'DISABLED',
                setting_record_location: false,
                setting_additional_duration: false,
                setting_utility_mode: false,
                setting_yes_action: 'CONTINUE_NEXT',
                setting_yes_jump_step_id: null,
                setting_no_action: 'STOP',
                setting_no_jump_step_id: null,
                setting_skip_action: 'CONTINUE_NEXT',
                setting_skip_jump_step_id: null,
            };
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, isView, viewRecord, syncVersion]);

    const handleDurationUnitChange = (unit: DurationUnit) => {
        setDurationUnit(unit);
        setDurationValue(null);
    };

    const handleInheritTimeChange = (checked: boolean) => {
        if (isFirstStep) return;
        setSettingInheritTime(checked);
    };

    const handleChooseDoerChange = (checked: boolean) => {
        if (isFirstStep) return;
        setSettingChooseDoer(checked);
    };

    const handleUtilityModeChange = (checked: boolean) => {
        setSettingUtilityMode(checked);
        if (!checked) {
            setSettingAsyncMode(false);
            if (!durationValue) {
                setDurationUnit('HOURS');
                setDurationValue(1);
            }
            return;
        }
        setSettingAsyncMode(true);
        setSettingInheritTime(false);
        setSettingExamineTimetable(false);
        setSettingNotifyDoers(false);
        setSettingChooseDoer(false);
        setSettingRecordLocation(false);
        setSettingAdditionalDuration(false);
        setSettingYesActionRaw('CONTINUE_NEXT');
        setSettingYesJumpStepId(null);
        setSettingNoActionRaw('STOP');
        setSettingNoJumpStepId(null);
        setSettingSkipActionRaw('CONTINUE_NEXT');
        setSettingSkipJumpStepId(null);
        if (setting_file_upload !== 'DISABLED') setSettingFileUploadRaw('OPTIONAL');
        else setSettingRemarks(true);
    };

    const setSettingFileUpload = (checked: boolean) => {
        setSettingFileUploadRaw(checked ? 'OPTIONAL' : 'DISABLED');
    };

    const handleFileUploadTypeChange = (value: PipelineFileUpload) => {
        if (setting_file_upload === 'DISABLED') return;
        setSettingFileUploadRaw(value);
    };

    const setSettingYesAction = (action: PipelineStepAction) => {
        setSettingYesActionRaw(action);
        if (action !== 'CONTINUE_JUMP') setSettingYesJumpStepId(null);
    };

    const setSettingNoAction = (action: PipelineStepAction) => {
        setSettingNoActionRaw(action);
        if (action !== 'CONTINUE_JUMP') setSettingNoJumpStepId(null);
    };

    const setSettingSkipAction = (action: PipelineStepAction) => {
        setSettingSkipActionRaw(action);
        if (action !== 'CONTINUE_JUMP') setSettingSkipJumpStepId(null);
    };

    const ownPosition = currentStepId
        ? (allSteps.find((s) => s.id === currentStepId)?.position ?? allSteps.length)
        : allSteps.length;
    const laterSteps = allSteps.filter((s) => s.position > ownPosition).sort((a, b) => a.position - b.position);
    const nextStepId = laterSteps[0]?.id;
    const takenJumpStepIds = new Set(
        allSteps
            .filter((s) => s.id !== currentStepId)
            .flatMap((s) => [s.yesJumpStepId, s.noJumpStepId, s.skipJumpStepId])
            .filter((id): id is string => !!id),
    );
    const jumpStepOptions: BlueprintStepOption[] = laterSteps.filter(
        (s) => s.id !== nextStepId && !takenJumpStepIds.has(s.id),
    );
    const canJump = jumpStepOptions.length > 0;

    const hasUtilityOutput =
        !setting_utility_mode || setting_remarks || setting_form_submit || setting_file_upload !== 'DISABLED';

    const handleSave = () => {
        const trimmedName = name.trim();

        const nErr = trimmedName.length < NAME_MIN_CHARS || trimmedName.length > NAME_MAX_CHARS;
        const dErr = !setting_utility_mode && durationValue === null;
        const doErr = doers.length === 0 || doers.length > MAX_DOERS;

        if (nErr || dErr || doErr || !hasUtilityOutput || !formLinksValid) {
            setNameError(nErr);
            setDurationError(dErr);
            setDoersError(doErr);
            return;
        }

        const chooseDoer = !isFirstStep && setting_choose_doer;
        onSave({
            doers,
            name: trimmedName,
            color,
            duration: setting_utility_mode ? 0 : toMinutes(durationUnit, durationValue!),
            setting_async_mode,
            setting_inherit_time: isFirstStep ? false : setting_inherit_time,
            setting_examine_timetable,
            setting_notify_doers,
            setting_choose_doer: chooseDoer,
            setting_remarks,
            setting_form_submit,
            form_links,
            setting_file_upload,
            setting_record_location,
            setting_additional_duration,
            setting_utility_mode,
            setting_yes_action,
            setting_yes_jump_step_id: setting_yes_action === 'CONTINUE_JUMP' ? setting_yes_jump_step_id : null,
            setting_no_action,
            setting_no_jump_step_id: setting_no_action === 'CONTINUE_JUMP' ? setting_no_jump_step_id : null,
            setting_skip_action: chooseDoer ? setting_skip_action : 'CONTINUE_NEXT',
            setting_skip_jump_step_id:
                chooseDoer && setting_skip_action === 'CONTINUE_JUMP' ? setting_skip_jump_step_id : null,
        });
    };

    const dirtySnapshot: DirtySnapshot = {
        doerIds: sortedIds(doers),
        name,
        color,
        duration: setting_utility_mode ? 0 : durationValue !== null ? toMinutes(durationUnit, durationValue) : null,
        setting_async_mode,
        setting_inherit_time,
        setting_examine_timetable,
        setting_notify_doers,
        setting_choose_doer,
        setting_remarks,
        setting_form_submit,
        form_links,
        setting_file_upload,
        setting_record_location,
        setting_additional_duration,
        setting_utility_mode,
        setting_yes_action,
        setting_yes_jump_step_id,
        setting_no_action,
        setting_no_jump_step_id,
        setting_skip_action,
        setting_skip_jump_step_id,
    };
    dirtyCheckRef.current = () => JSON.stringify(dirtySnapshot) !== JSON.stringify(initialRef.current);

    return {
        isView,
        doers,
        setDoers,
        viewDoerNames,
        name,
        setName,
        color,
        setColor,
        durationUnit,
        handleDurationUnitChange,
        durationValue,
        setDurationValue,
        setting_async_mode,
        setSettingAsyncMode,
        setting_inherit_time,
        handleInheritTimeChange,
        setting_examine_timetable,
        setSettingExamineTimetable,
        setting_notify_doers,
        setSettingNotifyDoers,
        setting_choose_doer,
        handleChooseDoerChange,
        setting_file_upload,
        setSettingFileUpload,
        handleFileUploadTypeChange,
        setting_remarks,
        setSettingRemarks,
        formSubmitEnabled,
        handleFormSubmitChange,
        formRows,
        formLinksValid,
        setting_record_location,
        setSettingRecordLocation,
        setting_additional_duration,
        setSettingAdditionalDuration,
        setting_utility_mode,
        handleUtilityModeChange,
        hasUtilityOutput,
        setting_yes_action,
        setSettingYesAction,
        setting_yes_jump_step_id,
        setSettingYesJumpStepId,
        setting_no_action,
        setSettingNoAction,
        setting_no_jump_step_id,
        setSettingNoJumpStepId,
        setting_skip_action,
        setSettingSkipAction,
        setting_skip_jump_step_id,
        setSettingSkipJumpStepId,
        jumpStepOptions,
        canJump,
        viewYesStepName,
        viewNoStepName,
        viewSkipStepName,
        nameError,
        setNameError,
        durationError,
        setDurationError,
        doersError,
        setDoersError,
        nameServerError,
        setNameServerError,
        dirtySnapshot,
        initialRef,
        handleSave,
    };
}
