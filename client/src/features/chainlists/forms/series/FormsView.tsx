import DynamicFormIcon from '@mui/icons-material/DynamicFormTwoTone';
import OpenIcon from '@mui/icons-material/OpenInNewTwoTone';
import { ContentCard, TooltipButton } from 'components';
import { useBindDialogItems } from 'components/Dialog/itemBinding';
import { useOpenFormSubmit } from 'components/Dialog/FormSubmitDialog/FormSubmitProvider.context';
import { VirtualizedGrid } from 'layouts';
import { PROJECT_ITEM_GRID_MIN } from 'features/pipelines/projects/record/ProjectItemRecord.model';
import type { useFormsViewModel } from './FormsView.viewmodel';

export default function FormsView({
    vm,
    pendingIds,
}: {
    vm: ReturnType<typeof useFormsViewModel>;
    pendingIds: ReadonlySet<string>;
}) {
    const { items, hasNextPage, loadMore } = vm;
    const openForm = useOpenFormSubmit();
    const bindItem = useBindDialogItems(items.map(({ id }) => id));
    return (
        <VirtualizedGrid
            items={items}
            minItemWidth={PROJECT_ITEM_GRID_MIN}
            hasFab={false}
            getKey={({ id }) => id}
            hasNextPage={hasNextPage}
            onLoadMore={loadMore}
            renderItem={(item, index) => (
                <ContentCard
                    index={index}
                    leading={{ kind: 'avatar', icon: <DynamicFormIcon fontSize="small" /> }}
                    primaryText={item.name}
                    secondaryText={item.blueprint.name}
                    headerAction={
                        <TooltipButton
                            label="Open"
                            wrapperStyle={{ alignSelf: 'flex-start' }}
                            disabled={
                                item.pending ||
                                pendingIds.has(item.id) ||
                                pendingIds.has(item.project_id) ||
                                pendingIds.has(item.blueprint.id)
                            }
                            onClick={() =>
                                openForm({
                                    itemBinding: bindItem(item.id),
                                    projectId: item.project_id,
                                    blueprintId: item.blueprint.id,
                                    queueOnOffline: true,
                                })
                            }
                        >
                            <OpenIcon fontSize="inherit" />
                        </TooltipButton>
                    }
                />
            )}
        />
    );
}
