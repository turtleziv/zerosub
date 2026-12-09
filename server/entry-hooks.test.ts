import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";

// The entry is wired to a stand-in Service: these tests are about which hooks it registers, not routing.
const calls = vi.hoisted(() => [] as string[]);
vi.mock("./service", () => ({
  describe: (error: unknown) => String(error),
  Service: class {
    constructor() {
      return new Proxy(this, {
        get: (_target, name) =>
          name === "start" ? async () => undefined : (...args: unknown[]) => {
            calls.push(String(name));
            return name === "onAgentCreate" || name === "onSessionOpen" ? Promise.resolve(args[0]) : Promise.resolve(undefined);
          },
      });
    }
  },
}));

import contribute from "../index.server";

type Handler = (payload: unknown, context: unknown) => Promise<unknown>;

function fakeServer() {
  const hooks = new Map<string, Handler>();
  const server = {
    addHook: (name: string, handler: Handler) => {
      if (hooks.has(name)) throw new Error(`${name} registered twice`);
      hooks.set(name, handler);
      return () => undefined;
    },
    on: () => {
      throw new Error("server.on is deprecated (removed after 2027-04-30)");
    },
    before: () => {
      throw new Error("server.before is deprecated (removed after 2027-04-30)");
    },
    handle: () => () => undefined,
    registerSettings: () => ({ read: async () => ({ status: "loading" }), subscribe: () => () => undefined }),
    onDispose: () => undefined,
  };
  return { server, hooks };
}

describe("server entry", () => {
  it("registers every lifecycle hook through addHook under Paseo's current names", () => {
    const { server, hooks } = fakeServer();
    contribute(server as never);
    expect([...hooks.keys()].sort()).toEqual(
      ["agent.archive.after", "agent.close.after", "agent.create.after", "agent.create.before", "agent.open.before", "agent.turn.after", "agent.turn.before"].sort(),
    );
  });

  it("passes each hook on to the service it was wired to before", async () => {
    const { server, hooks } = fakeServer();
    contribute(server as never);
    const agent = { id: "agent-1", provider: "claude" };
    const request = { agentId: "agent-1", provider: "claude", reason: "create", purpose: "interactive" };
    calls.length = 0;
    await expect(hooks.get("agent.open.before")!({ request }, {})).resolves.toBe(request);
    await expect(hooks.get("agent.create.before")!({ request }, {})).resolves.toBe(request);
    await hooks.get("agent.turn.before")!({ agent, turnId: "t" }, {});
    await hooks.get("agent.turn.after")!({ agent, turnId: "t", outcome: { kind: "completed" }, timeline: [] }, {});
    await hooks.get("agent.create.after")!({ agent }, {});
    await hooks.get("agent.archive.after")!({ agent, archivedAt: "2026-12-09T00:00:00.000Z" }, {});
    await hooks.get("agent.close.after")!({ agent }, {});
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(calls).toEqual([
      "onSessionOpen",
      "onAgentCreate",
      "onTurnStarted",
      "onTurnEnded",
      "onAgentCreated",
      "onAgentArchived",
      "onAgentClosed",
    ]);
  });
});

const ROOT = fileURLToPath(new URL("..", import.meta.url));

async function sources(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await sources(path)));
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && !entry.name.includes("test-support")) out.push(path);
  }
  return out;
}

describe("deprecated Paseo plugin APIs", () => {
  // Each is removed from Paseo after the date beside it; see the SDK's @deprecated notes.
  const DEPRECATED: [RegExp, string][] = [
    [/\baddSurface\s*\(/, "addSurface → addScreen (2027-03-29)"],
    [/\baddSidebarItem\s*\(/, "addSidebarItem → addSidebarHeaderItem (2027-03-29)"],
    [/\bopenSurface\b/, "openSurface → openScreen (2027-03-29)"],
    [/@getpaseo\/plugin\/client\/react-native/, "client/react-native → client/ui (2027-04-20)"],
    [/\bserver\.(on|before)\s*\(\s*["']agent\./, "server.on/before → server.addHook (2027-04-30)"],
  ];

  it("are not used anywhere in the plugin's own code", async () => {
    const hits: string[] = [];
    for (const file of await sources(ROOT)) {
      const text = await readFile(file, "utf8");
      text.split(/\r?\n/).forEach((line, index) => {
        for (const [pattern, why] of DEPRECATED) {
          if (pattern.test(line)) hits.push(`${relative(ROOT, file).replace(/\\/g, "/")}:${index + 1} ${why}`);
        }
      });
    }
    expect(hits).toEqual([]);
  });
});
