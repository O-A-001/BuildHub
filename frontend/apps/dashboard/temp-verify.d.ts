// TEMP-VERIFY (removed before delivery)
import type { ConstructionApi } from "../../packages/api-client/src/construction";
declare module "@buildhub/api-client" {
  interface ApiClient {
    readonly construction: ConstructionApi;
  }
}
