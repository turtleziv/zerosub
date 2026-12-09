import type { PluginClientContext } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { AccountsSurface } from "./client/accounts-surface";
import { contributeCommands } from "./client/commands";
import { contributeComposerItem } from "./client/composer-item";
import { contributePills } from "./client/pills";
import { PreferencesScreen } from "./client/settings-screen";
import { createZeroSubStore } from "./client/store";
import { SwitchRowView } from "./client/switch-row";
import { SWITCH_ROW_KIND, SWITCH_ROW_VERSION, SwitchRowSchema } from "./shared/timeline";

/** The Accounts screen's ID: the sidebar row, the preferences page, commands and menus open it. */
const ACCOUNTS = "accounts";

export default function contribute(client: PluginClientContext) {
  const store = createZeroSubStore(client);
  store.start();

  client.addScreen({ id: ACCOUNTS, title: "Accounts (ZeroSub)", Component: (props) => <AccountsSurface {...props} store={store} /> });
  client.addSidebarHeaderItem({
    id: ACCOUNTS,
    title: "Accounts (ZeroSub)",
    Component: ({ currentScreen, openScreen }) => (
      <SidebarRow icon="Users" active={currentScreen?.screenId === ACCOUNTS} onPress={() => openScreen({ screenId: ACCOUNTS })} />
    ),
  });
  client.addSettingsScreen({
    id: "preferences",
    title: "ZeroSub preferences",
    icon: "SlidersHorizontal",
    Component: (props) => (
      <PreferencesScreen {...props} onOpenAccounts={() => client.openScreen({ screenId: ACCOUNTS })} />
    ),
  });
  client.addTimelineRenderer({
    kind: SWITCH_ROW_KIND,
    version: SWITCH_ROW_VERSION,
    schema: SwitchRowSchema,
    Component: SwitchRowView,
  });

  const stopCommands = contributeCommands(client, store);
  const control = contributeComposerItem(client, store);
  const stopPills = contributePills(client, store, control.added);

  return () => {
    stopPills();
    control.stop();
    stopCommands();
    store.stop();
  };
}
