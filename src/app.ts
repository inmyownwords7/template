import { headersFromApi } from "./solution";

// Expose for Apps Script (and for our vm sandbox)
(globalThis as any).headersFromApi = headersFromApi;