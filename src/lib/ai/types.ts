import type { DecisionResult } from "../decision/engine";
import type { Category, Product, Store } from "../types";

export type BoardInput = {
  store: Pick<Store, "name" | "brand_name" | "tone">;
  category?: Category;
  currentProduct?: Product;
  result: DecisionResult;
};

export type PersonaKey = "li" | "qian" | "le";

export type PersonaLine = {
  key: PersonaKey;
  name: string;
  line: string;
  basis: string;
};

export type ProviderOutput = {
  personas: PersonaLine[];
  suggestionTitle: string;
  suggestionDetail: string;
  /** 模型认为的首选商品 id；由服务端校验必须存在于规则结果中 */
  recommendedId?: string | null;
  action?: { kind: "spec_sheet" | "decision"; label: string } | null;
};

export type BoardReport = ProviderOutput & {
  provider: string;
  degraded?: boolean;
  degradedReason?: "budget" | "timeout" | "invalid" | "error";
};

export interface BoardProvider {
  readonly name: string;
  generate(input: BoardInput, signal?: AbortSignal): Promise<ProviderOutput>;
}
