export type ToolResponse<T> =
  | { ok: true; ms: number; result: T }
  | { ok: false; ms?: number; error: { code: string; message: string } };

/** Browser-side call into the same tool catalogue the MCP server exposes. */
export async function callTool<T>(name: string, args: unknown, signal?: AbortSignal): Promise<ToolResponse<T>> {
  try {
    const res = await fetch(`/api/tools/${name}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(args),
      signal,
    });
    return (await res.json()) as ToolResponse<T>;
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    return { ok: false, error: { code: "NETWORK", message: "Couldn't reach the server." } };
  }
}
