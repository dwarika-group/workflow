import { OptionMenu, useRowMenu } from 'components';
import { useOpenFormSubmit } from 'components/Dialog/FormSubmitDialog/FormSubmitProvider.context';
import { VirtualizedGrid } from 'layouts';
import { ProjectItem } from 'features/pipelines/projects/series';
import { PROJECT_ITEM_GRID_MIN } from 'features/pipelines/projects/record/ProjectItemRecord.model';
import { FORM_SUBMIT_ITEM } from 'features/chainlists/shared/utility/formMenu';
import type { useFormsViewModel } from './FormsView.viewmodel';

export default function FormsView({
    vm,
    pendingIds,
}: {
    vm: ReturnType<typeof useFormsViewModel>;
    pendingIds: ReadonlySet<string>;
}) {
    const { items, hasNextPage, loadMore } = vm;
    const { menu, openMenu, setAnchor } = useRowMenu();
    const openForm = useOpenFormSubmit();
    const selected = items.find(({ id }) => id === menu?.id);
    const isPending = (record: (typeof items)[number]) =>
        pendingIds.has(record.project_id) || pendingIds.has(record.blueprint.id);
    return (
        <>
            <VirtualizedGrid
                items={items}
                minItemWidth={PROJECT_ITEM_GRID_MIN}
                hasFab={false}
                getKey={({ id }) => id}
                hasNextPage={hasNextPage}
                onLoadMore={loadMore}
                renderItem={(item, index) => (
                    <ProjectItem
                        record={item}
                        index={index}
                        onMenuOpen={openMenu}
                        isMenuOpen={menu?.id === item.id && !isPending(item)}
                        menuDisabled={isPending(item)}
                    />
                )}
            />
            <OptionMenu
                anchor={selected && !isPending(selected) ? (menu?.anchor ?? null) : null}
                setAnchor={setAnchor}
                items={[FORM_SUBMIT_ITEM]}
                onClick={() => {
                    if (selected && !isPending(selected))
                        openForm({
                            projectId: selected.project_id,
                            blueprintId: selected.blueprint.id,
                            queueOnOffline: true,
                        });
                    setAnchor(null);
                }}
            />
        </>
    );
}
