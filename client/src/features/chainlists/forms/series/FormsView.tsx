import DynamicFormIcon from '@mui/icons-material/DynamicFormTwoTone';
import { ContentCard, OptionMenu, useRowMenu } from 'components';
import { useBindDialogItems } from 'components/Dialog/itemBinding';
import { useOpenFormSubmit } from 'components/Dialog/FormSubmitDialog/FormSubmitProvider.context';
import { COPY_FORM_LINK_ITEM, FORM_SUBMIT_ITEM } from 'features/chainlists/shared/utility/formMenu';
import { publicFormLink } from 'features/chainlists/shared/utility/formTarget';
import { VirtualizedGrid } from 'layouts';
import { PROJECT_ITEM_GRID_MIN } from 'features/pipelines/projects/record/ProjectItemRecord.model';
import { useToastContext } from 'providers/ToastProvider';
import { copyText } from 'utils/clipboard';
import type { useFormsViewModel } from './FormsView.viewmodel';
import type { FormCard } from './FormsView.types';

const menuItems = [FORM_SUBMIT_ITEM, COPY_FORM_LINK_ITEM];

export default function FormsView({
    vm,
    pendingIds,
}: {
    vm: ReturnType<typeof useFormsViewModel>;
    pendingIds: ReadonlySet<string>;
}) {
    const { items, hasNextPage, loadMore } = vm;
    const openForm = useOpenFormSubmit();
    const { enqueue } = useToastContext();
    const { menu, openMenu, setAnchor } = useRowMenu();
    const bindItem = useBindDialogItems(items.map(({ id }) => id));
    const isPending = (item: FormCard) =>
        item.pending || pendingIds.has(item.id) || pendingIds.has(item.project_id) || pendingIds.has(item.blueprint.id);
    const menuItem = menu && items.find(({ id }) => id === menu.id);
    const menuOpen = Boolean(menuItem && !isPending(menuItem));

    return (
        <>
            <OptionMenu
                anchor={menuOpen ? (menu?.anchor ?? null) : null}
                setAnchor={setAnchor}
                items={menuItems}
                onClick={async ({ id }) => {
                    if (!menuItem || isPending(menuItem)) return;
                    setAnchor(null);
                    const { id: itemId, project_id: projectId, blueprint } = menuItem;
                    if (id === FORM_SUBMIT_ITEM.id) {
                        openForm({
                            itemBinding: bindItem(itemId),
                            projectId,
                            blueprintId: blueprint.id,
                            queueOnOffline: true,
                        });
                    } else if (id === COPY_FORM_LINK_ITEM.id) {
                        const error = await copyText(publicFormLink(projectId, blueprint.id));
                        enqueue({ message: error ?? 'Form link was copied.' });
                    }
                }}
            />
            <VirtualizedGrid
                items={items}
                minItemWidth={PROJECT_ITEM_GRID_MIN}
                hasFab={false}
                getKey={({ id }) => id}
                hasNextPage={hasNextPage}
                onLoadMore={loadMore}
                renderItem={(item, index) => (
                    <ContentCard
                        id={item.id}
                        index={index}
                        leading={{ kind: 'avatar', icon: <DynamicFormIcon fontSize="small" /> }}
                        primaryText={item.name}
                        secondaryText={item.blueprint.name}
                        isMenuOpen={menuOpen && menuItem?.id === item.id}
                        menuDisabled={isPending(item)}
                        onMenuOpen={openMenu}
                    />
                )}
            />
        </>
    );
}
