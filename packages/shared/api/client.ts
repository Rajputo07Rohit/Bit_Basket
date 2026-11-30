import { mockApi } from "./mockApi";
import { httpApi } from "./httpApi";
export { setAuthToken, setOnUnauthorized } from "./httpApi";

export const USE_MOCK = import.meta.env.VITE_USE_MOCK === "true";
export const api = USE_MOCK ? mockApi : httpApi;
export type { Api } from "./mockApi";
