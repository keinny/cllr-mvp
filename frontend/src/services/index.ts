import type { CouncilApi } from "./api";
import { HttpApi, probeApi } from "./httpApi";
import { MockApi } from "./mockApi";

export { ApiError, MAX_UPLOAD_MB } from "./api";
export type { AccountsApi, ApiMode, CouncilApi } from "./api";

const MODE = (import.meta.env.VITE_API_MODE ?? "auto") as "auto" | "api" | "mock";
const BASE = (import.meta.env.VITE_API_BASE_URL ?? "/api/v1").replace(/\/$/, "");

/**
 * Pick the data source once at start-up:
 * - "api": always the FastAPI backend
 * - "mock": always the in-browser demo store
 * - "auto" (default): the backend if it answers /health, otherwise demo mode,
 *   so a stand-alone copy of the site still works end to end.
 */
export async function createApi(): Promise<CouncilApi> {
  if (MODE === "mock") return new MockApi();
  if (MODE === "api") return new HttpApi(BASE);
  return (await probeApi(BASE)) ? new HttpApi(BASE) : new MockApi();
}
