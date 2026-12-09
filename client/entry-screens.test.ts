import { describe, expect, it, vi } from "vitest";

vi.mock("@getpaseo/plugin/client/ui", () => ({ SidebarRow: "SidebarRow" }));
vi.mock("./accounts-surface", () => ({ AccountsSurface: "AccountsSurface" }));
vi.mock("./settings-screen", () => ({ PreferencesScreen: "PreferencesScreen" }));
vi.mock("./switch-row", () => ({ SwitchRowView: "SwitchRowView" }));
vi.mock("./commands", () => ({ contributeCommands: () => () => undefined }));
vi.mock("./composer-item", () => ({ contributeComposerItem: () => ({ added: () => false, stop: () => undefined }) }));
vi.mock("./pills", () => ({ contributePills: () => () => undefined }));
vi.mock("./store", () => ({ createZeroSubStore: () => ({ start: () => undefined, stop: () => undefined }) }));

import contribute from "../index.client";

type Element = { type: unknown; props: Record<string, unknown> };
type Registration = { id: string; Component: (props: Record<string, unknown>) => Element } & Record<string, unknown>;

function fakeClient() {
  const screens: Registration[] = [];
  const sidebar: Registration[] = [];
  const settings: Registration[] = [];
  const opened: unknown[] = [];
  const deprecated = (name: string) => () => {
    throw new Error(`${name} is deprecated (removed after 2027-03-29)`);
  };
  const client = {
    addScreen: (contribution: Registration) => (screens.push(contribution), () => undefined),
    addSidebarHeaderItem: (contribution: Registration) => (sidebar.push(contribution), () => undefined),
    addSettingsScreen: (contribution: Registration) => (settings.push(contribution), () => undefined),
    addTimelineRenderer: () => () => undefined,
    openScreen: (input: unknown) => void opened.push(input),
    addSurface: deprecated("addSurface"),
    addSidebarItem: deprecated("addSidebarItem"),
    openSurface: deprecated("openSurface"),
  };
  return { client, screens, sidebar, settings, opened };
}

describe("client entry", () => {
  it("registers the Accounts screen with addScreen and its sidebar row with addSidebarHeaderItem", () => {
    const { client, screens, sidebar } = fakeClient();
    contribute(client as never);
    expect(screens.map((screen) => [screen.id, screen.title])).toEqual([["accounts", "Accounts (ZeroSub)"]]);
    expect(sidebar.map((item) => [item.id, item.title])).toEqual([["accounts", "Accounts (ZeroSub)"]]);
  });

  it("opens the Accounts screen from its sidebar row, marked active while it's open", () => {
    const { client, sidebar } = fakeClient();
    contribute(client as never);
    const openScreen = vi.fn();
    const closed = sidebar[0]!.Component({ currentScreen: null, openScreen });
    expect(closed.type).toBe("SidebarRow");
    expect(closed.props).toMatchObject({ icon: "Users", active: false });
    (closed.props.onPress as () => void)();
    expect(openScreen).toHaveBeenCalledWith({ screenId: "accounts" });
    const open = sidebar[0]!.Component({ currentScreen: { screenId: "accounts", params: {} }, openScreen });
    expect(open.props.active).toBe(true);
  });

  it("opens the Accounts screen from the preferences page with openScreen", () => {
    const { client, settings, opened } = fakeClient();
    contribute(client as never);
    const page = settings[0]!.Component({});
    (page.props.onOpenAccounts as () => void)();
    expect(opened).toEqual([{ screenId: "accounts" }]);
  });
});
