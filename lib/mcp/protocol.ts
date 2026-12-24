import { z } from "zod";

/*
 * Just enough of the Model Context Protocol for a tools-only server over
 * Streamable HTTP, stateless: each POST carries one JSON-RPC message (or a
 * batch) and gets its answer as plain JSON. No sessions, no server-sent
 * events, no resources or prompts: the admin's agent only needs tools.
 * https://modelcontextprotocol.io/specification
 */

/** Newest first; an initialize asking for one of these gets it back, anything else gets the newest. */
export const protocolVersions = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;

export type ToolAnnotations = {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
};

export type Tool = {
  name: string;
  title: string;
  description: string;
  input: z.ZodType;
  annotations?: ToolAnnotations;
  run: (input: never) => Promise<unknown>;
};

/** Builds a tool, typing `run`'s input from its schema. */
export function defineTool<Schema extends z.ZodType>(tool: {
  name: string;
  title: string;
  description: string;
  input: Schema;
  annotations?: ToolAnnotations;
  run: (input: z.output<Schema>) => Promise<unknown>;
}): Tool {
  return tool as Tool;
}

/** A failure the agent should read and act on ("no such subject"): returned as a tool error, not a protocol error. */
export class ToolError extends Error {}

type Id = string | number;
type Response =
  | { jsonrpc: "2.0"; id: Id | null; result: unknown }
  | { jsonrpc: "2.0"; id: Id | null; error: { code: number; message: string } };

const request = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number()]).optional(),
  method: z.string(),
  params: z.record(z.string(), z.unknown()).optional(),
});

const callParams = z.object({
  name: z.string(),
  arguments: z.record(z.string(), z.unknown()).optional(),
});

const errors = {
  parse: -32700,
  invalidRequest: -32600,
  methodNotFound: -32601,
  invalidParams: -32602,
} as const;

export type Server = {
  name: string;
  version: string;
  instructions: string;
  tools: Tool[];
  /** Called with errors a tool didn't expect (not ToolError), before the agent gets a generic message. */
  onError?: (error: unknown, tool: string) => void;
};

function fail(id: Id | null, code: number, message: string): Response {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function text(value: unknown) {
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}

function issues(error: z.ZodError) {
  return error.issues.map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`).join("; ");
}

/** Answers one JSON-RPC message; null for a notification (no id), which gets no answer. */
export async function handleMessage(server: Server, message: unknown): Promise<Response | null> {
  const parsed = request.safeParse(message);
  if (!parsed.success) {
    const id = (message as { id?: unknown } | null)?.id;
    return fail(typeof id === "string" || typeof id === "number" ? id : null, errors.invalidRequest, "Invalid request");
  }
  const { id, method, params } = parsed.data;
  if (id === undefined) return null;

  switch (method) {
    case "initialize": {
      const asked = params?.protocolVersion;
      const version = protocolVersions.find((each) => each === asked) ?? protocolVersions[0];
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: version,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: server.name, version: server.version },
          instructions: server.instructions,
        },
      };
    }
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          tools: server.tools.map((tool) => ({
            name: tool.name,
            title: tool.title,
            description: tool.description,
            inputSchema: z.toJSONSchema(tool.input, { io: "input" }),
            annotations: tool.annotations,
          })),
        },
      };
    case "tools/call": {
      const call = callParams.safeParse(params);
      if (!call.success) return fail(id, errors.invalidParams, `Invalid params: ${issues(call.error)}`);
      const tool = server.tools.find((each) => each.name === call.data.name);
      if (!tool) return fail(id, errors.invalidParams, `Unknown tool: ${call.data.name}`);
      const input = tool.input.safeParse(call.data.arguments ?? {});
      if (!input.success) {
        return {
          jsonrpc: "2.0",
          id,
          result: { isError: true, content: [{ type: "text", text: issues(input.error) }] },
        };
      }
      try {
        const value = await tool.run(input.data as never);
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: text(value) }] } };
      } catch (error) {
        if (error instanceof ToolError) {
          return { jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: error.message }] } };
        }
        server.onError?.(error, tool.name);
        return {
          jsonrpc: "2.0",
          id,
          result: { isError: true, content: [{ type: "text", text: `${tool.name} failed on the server; try again.` }] },
        };
      }
    }
    default:
      return fail(id, errors.methodNotFound, `Method not found: ${method}`);
  }
}

/**
 * Answers a POST body: one message or a batch. `null` when nothing needs an
 * answer (only notifications): the route then replies 202 with no body.
 */
export async function handleBody(server: Server, body: string): Promise<Response | Response[] | null> {
  let message: unknown;
  try {
    message = JSON.parse(body);
  } catch {
    return fail(null, errors.parse, "Parse error");
  }
  if (Array.isArray(message)) {
    if (message.length === 0) return fail(null, errors.invalidRequest, "Invalid request");
    const answers = (await Promise.all(message.map((each) => handleMessage(server, each)))).filter(
      (answer): answer is Response => answer !== null,
    );
    return answers.length ? answers : null;
  }
  return handleMessage(server, message);
}

/** Whether `authorization` is exactly `Bearer <token>`; compares in constant time. Nothing passes without a token. */
export async function bearerMatches(authorization: string | null, token: string | undefined) {
  if (!token || !authorization) return false;
  // Hashing both sides first gives equal lengths, so the comparison doesn't leak the token's length either.
  const digest = async (value: string) =>
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  const [expected, given] = await Promise.all([digest(`Bearer ${token}`), digest(authorization)]);
  let difference = 0;
  for (let index = 0; index < expected.length; index++) difference |= expected[index]! ^ given[index]!;
  return difference === 0;
}
