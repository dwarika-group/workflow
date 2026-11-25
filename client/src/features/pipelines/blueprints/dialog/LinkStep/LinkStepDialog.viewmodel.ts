import { useState, useEffect, useRef } from 'react';
import { useContentDialogRows, useDialogSourceSync } from 'components';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import { validateFormula, extractLinkSteps } from 'utils/formula';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { NAME_MIN_CHARS, NAME_MAX_CHARS, MAX_FORMULA_FIELDS } from './LinkStepDialog.model';
import type { LinkStepDialogProps, FormulaField } from './LinkStepDialog.types';
import type {
    FormFieldConfig,
    PipelineBlueprintData,
    PipelineStep,
} from 'features/pipelines/blueprints/series/BlueprintItem.types';

const formFieldType = (form: FormFieldConfig[] | undefined, label: string): 'number' | 'text' | undefined => {
    const field = form?.find((f) => f.label === label);
    return field ? (field.type === 'number' ? 'number' : 'text') : undefined;
};

const stepForm = (
    allBlueprints: PipelineBlueprintData[] | undefined,
    hostBlueprint: PipelineBlueprintData | undefined,
    independentForm: boolean,
    linkedBlueprintId: string | undefined,
): FormFieldConfig[] | undefined =>
    independentForm ? allBlueprints?.find((b) => b.id === linkedBlueprintId)?.form : hostBlueprint?.form;

interface DirtySnapshot {
    name: string;
    color: string | null;
    linkBlueprintId: string;
    setting_async_mode: boolean;
    setting_independent_form: boolean;
    setting_forward_uploads: boolean;
    settingCustomColumns: boolean;
    formula_data: FormulaField[];
}

const EMPTY_SNAPSHOT: DirtySnapshot = {
    name: '',
    color: null,
    linkBlueprintId: '',
    setting_async_mode: false,
    setting_independent_form: false,
    setting_forward_uploads: false,
    settingCustomColumns: false,
    formula_data: [],
};

const createFormulaRow = (): FormulaField => ({ label: '', formula: '' });

export function useLinkStepDialogViewModel({
    isOpen,
    mode = 'edit',
    viewRecord,
    initialData,
    hostBlueprintId,
    allBlueprints,
    serverFieldErrors,
    onSave,
}: Pick<
    LinkStepDialogProps,
    | 'isOpen'
    | 'mode'
    | 'viewRecord'
    | 'initialData'
    | 'hostBlueprintId'
    | 'allBlueprints'
    | 'serverFieldErrors'
    | 'onSave'
>) {
    const isView = mode === 'view';

    const [name, setName] = useState('');
    const [color, setColor] = useState<string | null>(null);
    const [linkBlueprintId, setLinkBlueprintId] = useState('');
    const [setting_async_mode, setSettingAsyncMode] = useState(false);
    const [setting_independent_form, setSettingIndependentFormRaw] = useState(false);
    const [setting_forward_uploads, setSettingForwardUploads] = useState(false);
    const [settingCustomColumns, setSettingCustomColumnsRaw] = useState(false);
    const [nameError, setNameError] = useState(false);
    const [linkBlueprintIdError, setLinkBlueprintIdError] = useState(false);
    const [nameServerError, setNameServerError] = useState<string | undefined>(undefined);
    const [linkBlueprintIdServerError, setLinkBlueprintIdServerError] = useState<string | undefined>(undefined);
    const initialRef = useRef<DirtySnapshot>(EMPTY_SNAPSHOT);

    const formulaCountRef = useRef(0);
    const formulaRowsApi = useContentDialogRows<FormulaField>({
        createRow: createFormulaRow,
        initial: [],
        isRowValid: (row) => row.label.trim().length > 0 && row.formula.trim().length > 0,
        canAddOnEnter: formulaCountRef.current < MAX_FORMULA_FIELDS,
    });
    formulaCountRef.current = formulaRowsApi.rows.length;

    const setSettingCustomColumns = (checked: boolean) => {
        setSettingCustomColumnsRaw(checked);
        if (checked && formulaRowsApi.rows.length === 0) formulaRowsApi.setRows([createFormulaRow()]);
    };

    const setSettingIndependentForm = (checked: boolean) => {
        setSettingIndependentFormRaw(checked);
        if (checked) {
            setSettingAsyncMode(true);
            setSettingForwardUploads(false);
        } else setSettingCustomColumns(false);
    };

    const dirtyCheckRef = useRef<() => boolean>(() => false);
    const syncVersion = useDialogSourceSync({
        isOpen: isOpen && !isView,
        source: initialData ?? null,
        isDirty: () => dirtyCheckRef.current(),
    });

    useEffect(() => {
        if (!isOpen) return;
        setNameError(false);
        setLinkBlueprintIdError(false);
        const flat = flattenFieldErrors(serverFieldErrors);
        setNameServerError(flat.name);
        setLinkBlueprintIdServerError(flat.link_blueprint_id);

        if (isView && viewRecord) {
            setName(viewRecord.name);
            setColor(viewRecord.color);
            setLinkBlueprintId(viewRecord.linkBlueprintId);
            setSettingAsyncMode(viewRecord.setting_async_mode);
            setSettingIndependentFormRaw(viewRecord.setting_independent_form);
            setSettingForwardUploads(!viewRecord.setting_independent_form && viewRecord.setting_forward_uploads);
            setSettingCustomColumnsRaw(viewRecord.setting_independent_form && viewRecord.formula_data != null);
            formulaRowsApi.setRows(
                viewRecord.formula_data && viewRecord.formula_data.length > 0 ? viewRecord.formula_data : [],
            );
            return;
        }

        const initial = {
            name: initialData?.name ?? '',
            color: initialData?.color ?? null,
            linkBlueprintId: initialData?.linkBlueprintId ?? '',
            setting_async_mode: initialData?.setting_async_mode ?? false,
            setting_independent_form: initialData?.setting_independent_form ?? false,
            setting_forward_uploads:
                !initialData?.setting_independent_form && (initialData?.setting_forward_uploads ?? false),
            settingCustomColumns: !!initialData?.setting_independent_form && initialData?.formula_data != null,
            formula_data: initialData?.formula_data ?? [],
        };
        initialRef.current = initial;
        setName(initial.name);
        setColor(initial.color);
        setLinkBlueprintId(initial.linkBlueprintId);
        setSettingAsyncMode(initial.setting_async_mode);
        setSettingIndependentFormRaw(initial.setting_independent_form);
        setSettingForwardUploads(initial.setting_forward_uploads);
        setSettingCustomColumnsRaw(initial.settingCustomColumns);
        formulaRowsApi.setRows(initial.formula_data.length > 0 ? initial.formula_data : []);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, isView, viewRecord, syncVersion]);

    const formulaRows = formulaRowsApi.rows;
    const trimmedFormulaRows = formulaRows.map((row) => ({ label: row.label.trim(), formula: row.formula.trim() }));

    const hostBlueprint = allBlueprints?.find((b) => b.id === hostBlueprintId);
    const resolveHeadType = (label: string) => formFieldType(hostBlueprint?.form, label);
    const resolveLinkType = (label: string, step?: number): 'number' | 'text' | undefined => {
        if (step === undefined) {
            const form = linkBlueprintId
                ? stepForm(allBlueprints, hostBlueprint, setting_independent_form, linkBlueprintId)
                : undefined;
            return formFieldType(form, label);
        }
        const otherStep: PipelineStep | undefined = hostBlueprint?.steps.find((s) => s.position === step - 1);
        if (!otherStep || otherStep.type !== 'LINK' || !otherStep.link_blueprint) return undefined;
        const form = stepForm(
            allBlueprints,
            hostBlueprint,
            otherStep.setting_independent_form,
            otherStep.link_blueprint.id,
        );
        return formFieldType(form, label);
    };

    const targetFormLabels = new Set(
        (linkBlueprintId ? allBlueprints?.find((b) => b.id === linkBlueprintId)?.form : undefined)?.map(
            (f) => f.label,
        ) ?? [],
    );

    const liveLabelMessages = settingCustomColumns
        ? formulaRows.map((row, index) => {
              const label = row.label.trim();
              if (label === '') return row.formula.trim() !== '' ? 'This field is required.' : null;
              const isDuplicate = trimmedFormulaRows.some((r, i) => i !== index && r.label !== '' && r.label === label);
              if (isDuplicate) return 'A column with this label already exists.';
              if (targetFormLabels.has(label)) return "This label is already used by the linked blueprint's form.";
              return null;
          })
        : formulaRows.map(() => null);

    const liveLabelErrors = liveLabelMessages.map((m) => m !== null);

    const liveFormulaMessages = settingCustomColumns
        ? formulaRows.map((row, index) => {
              if (row.formula.trim() === '') return row.label.trim() !== '' ? 'This field is required.' : null;
              if (row.label.trim() === '') return null;
              const def = trimmedFormulaRows[index]!;
              for (const step of extractLinkSteps(def.formula)) {
                  const otherStep = hostBlueprint?.steps.find((s) => s.position === step - 1);
                  if (!otherStep || otherStep.type !== 'LINK') return `Step ${step} is not a link step.`;
              }
              return validateFormula(
                  def,
                  trimmedFormulaRows.filter((_, i) => i !== index),
                  resolveHeadType,
                  resolveLinkType,
              );
          })
        : formulaRows.map(() => null);

    const liveFormulaErrors = liveFormulaMessages.map((m) => m !== null);
    const liveHasInvalidFormulaRow =
        settingCustomColumns && (liveLabelErrors.some(Boolean) || liveFormulaErrors.some(Boolean));

    const { labelErrors, labelMessages, formulaMessages, formulaErrors, hasInvalidFormulaRow } = useFrozenWhileOpen(
        {
            labelErrors: liveLabelErrors,
            labelMessages: liveLabelMessages,
            formulaMessages: liveFormulaMessages,
            formulaErrors: liveFormulaErrors,
            hasInvalidFormulaRow: liveHasInvalidFormulaRow,
        },
        isOpen,
    );

    const handleSave = () => {
        const trimmedName = name.trim();
        const nErr = trimmedName.length < NAME_MIN_CHARS || trimmedName.length > NAME_MAX_CHARS;
        const bErr = !linkBlueprintId;

        if (nErr || bErr || hasInvalidFormulaRow) {
            setNameError(nErr);
            setLinkBlueprintIdError(bErr);
            return;
        }

        const formula_data = settingCustomColumns
            ? trimmedFormulaRows.filter((row) => row.label !== '' && row.formula !== '')
            : null;

        onSave({
            name: trimmedName,
            color,
            linkBlueprintId,
            setting_async_mode,
            setting_independent_form,
            setting_forward_uploads,
            formula_data,
        });
    };

    const dirtySnapshot: DirtySnapshot = {
        name,
        color,
        linkBlueprintId,
        setting_async_mode,
        setting_independent_form,
        setting_forward_uploads,
        settingCustomColumns,
        formula_data: formulaRows,
    };
    dirtyCheckRef.current = () => JSON.stringify(dirtySnapshot) !== JSON.stringify(initialRef.current);

    return {
        isView,
        name,
        setName,
        color,
        setColor,
        linkBlueprintId,
        setLinkBlueprintId,
        setting_async_mode,
        setSettingAsyncMode,
        setting_independent_form,
        setSettingIndependentForm,
        setting_forward_uploads,
        setSettingForwardUploads,
        settingCustomColumns,
        setSettingCustomColumns,
        nameError,
        setNameError,
        linkBlueprintIdError,
        setLinkBlueprintIdError,
        nameServerError,
        setNameServerError,
        linkBlueprintIdServerError,
        setLinkBlueprintIdServerError,
        formulaRowsApi,
        labelErrors,
        labelMessages,
        formulaErrors,
        formulaMessages,
        hasInvalidFormulaRow,
        dirtySnapshot,
        initialRef,
        handleSave,
    };
}
