# Step records

Moves `PipelineBlueprintStep.formula_data` and `PipelineBlueprintStep.setting_form_submit` JSON into the `PipelineBlueprintStepRecord` table, then drops both columns.

| Old JSON              | Step type | `type`      | `name`    | `data`        |
| --------------------- | --------- | ----------- | --------- | ------------- |
| `formula_data`        | `LINK`    | `FORMULA`   | The label | The formula   |
| `setting_form_submit` | `STEP`    | `FORM_LINK` | The label | The form link |

The on and off switches become step setting rows, added by `20261217020000_step_record_settings`:

| Setting            | Turned on when                                               |
| ------------------ | ------------------------------------------------------------ |
| `COMPUTED_COLUMNS` | A link step with Independent Form had a `formula_data` array |
| `FORM_SUBMIT`      | A step had at least one form link                            |

Records keep their order through `created_at`. Entries on the wrong step type, and entries missing a label or value, are not carried over.
