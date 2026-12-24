import { describe, expect, test } from "bun:test";
import { z } from "zod";

import {
  bearerMatches,
  defineTool,
  handleBody,
  handleMessage,
  protocolVersions,
  ToolError,
  type Server,
} from "./protocol";

const failures: string[] = [];
const server: Server = {
  name: "test",
  version: "1.0.0",
  instructions: "Use the tools.",
  tools: [
    defineTool({
      name: "echo",
      title: "Echo",
      description: "Says it back",
      input: z.object({ words: z.string().min(1), times: z.number().int().default(1) }),
      annotations: { readOnlyHint: true },
      run: async ({ words, times }) => ({ said: words.repeat(times) }),
    }),
    defineTool({
      name: "refuse",
      title: "Refuse",
      description: "Always says no",
      input: z.object({}),
      run: async () => {
        throw new ToolError("No such subject.");
      },
    }),
    defineTool({
      name: "crash",
      title: "Crash",
      description: "Breaks",
      input: z.object({}),
      run: async () => {
        throw new Error("connection reset with secret details");
      },
    }),
  ],
  onError: (_error, tool) => failures.push(tool),
};

const call = (name: string, args?: unknown) =>
  handleMessage(server, { jsonrpc: "2.0", id: 7, method: "tools/call", params: { name, arguments: args } });

describe("MCP protocol", () => {
  test("initialize answers the client's version when known, else the newest", async () => {
    const known = await handleMessage(server, {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "c", version: "1" } },
    });
    expect(known).toMatchObject({
      id: 1,
      result: {
        protocolVersion: "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "test", version: "1.0.0" },
        instructions: "Use the tools.",
      },
    });
    const unknown = await handleMessage(server, {
      jsonrpc: "2.0",
      id: 2,
      method: "initialize",
      params: { protocolVersion: "1999-01-01" },
    });
    expect(unknown).toMatchObject({ result: { protocolVersion: protocolVersions[0] } });
  });

  test("notifications get no answer; ping gets an empty result", async () => {
    expect(await handleMessage(server, { jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
    expect(await handleMessage(server, { jsonrpc: "2.0", id: "p", method: "ping" })).toEqual({
      jsonrpc: "2.0",
      id: "p",
      result: {},
    });
  });

  test("tools/list gives each tool's JSON schema of its input", async () => {
    const answer = (await handleMessage(server, { jsonrpc: "2.0", id: 3, method: "tools/list" })) as {
      result: { tools: { name: string; inputSchema: { type: string; required?: string[] }; annotations?: unknown }[] };
    };
    const echo = answer.result.tools.find((tool) => tool.name === "echo")!;
    expect(answer.result.tools.map((tool) => tool.name)).toEqual(["echo", "refuse", "crash"]);
    expect(echo.inputSchema.type).toBe("object");
    // A field with a default is optional for the caller.
    expect(echo.inputSchema.required).toEqual(["words"]);
    expect(echo.annotations).toEqual({ readOnlyHint: true });
  });

  test("tools/call runs the tool with its parsed input", async () => {
    expect(await call("echo", { words: "ab", times: 2 })).toEqual({
      jsonrpc: "2.0",
      id: 7,
      result: { content: [{ type: "text", text: JSON.stringify({ said: "abab" }, null, 2) }] },
    });
  });

  test("bad input and a ToolError come back as tool errors the agent can read", async () => {
    expect(await call("echo", { words: "" })).toMatchObject({
      result: { isError: true, content: [{ type: "text", text: expect.stringContaining("words") }] },
    });
    expect(await call("refuse", {})).toMatchObject({
      result: { isError: true, content: [{ text: "No such subject." }] },
    });
  });

  test("an unexpected error is reported, and the agent gets a message without its details", async () => {
    const answer = await call("crash", {});
    expect(answer).toMatchObject({
      result: { isError: true, content: [{ text: "crash failed on the server; try again." }] },
    });
    expect(JSON.stringify(answer)).not.toContain("secret");
    expect(failures).toContain("crash");
  });

  test("unknown tools, unknown methods and broken messages are protocol errors", async () => {
    expect(await call("nope", {})).toMatchObject({ error: { code: -32602 } });
    expect(await handleMessage(server, { jsonrpc: "2.0", id: 4, method: "resources/list" })).toMatchObject({
      id: 4,
      error: { code: -32601 },
    });
    expect(await handleMessage(server, { id: 5, method: "ping" })).toMatchObject({ id: 5, error: { code: -32600 } });
    expect(await handleBody(server, "{not json")).toMatchObject({ id: null, error: { code: -32700 } });
    expect(await handleBody(server, "[]")).toMatchObject({ error: { code: -32600 } });
  });

  test("a batch answers its requests and skips its notifications", async () => {
    const answers = await handleBody(
      server,
      JSON.stringify([
        { jsonrpc: "2.0", method: "notifications/initialized" },
        { jsonrpc: "2.0", id: 1, method: "ping" },
      ]),
    );
    expect(answers).toEqual([{ jsonrpc: "2.0", id: 1, result: {} }]);
    expect(
      await handleBody(server, JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })),
    ).toBeNull();
  });
});

describe("bearerMatches", () => {
  const token = "a".repeat(40);
  test("only the exact bearer token passes", async () => {
    expect(await bearerMatches(`Bearer ${token}`, token)).toBe(true);
    expect(await bearerMatches(`Bearer ${token}x`, token)).toBe(false);
    expect(await bearerMatches(`bearer ${token}`, token)).toBe(false);
    expect(await bearerMatches(token, token)).toBe(false);
    expect(await bearerMatches(null, token)).toBe(false);
  });
  test("nothing passes without a configured token", async () => {
    expect(await bearerMatches("Bearer ", undefined)).toBe(false);
    expect(await bearerMatches("Bearer ", "")).toBe(false);
  });
});
