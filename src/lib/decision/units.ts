export type UnitDim = "length" | "mass" | "volume" | "power";

type UnitDef = { dim: UnitDim; factor: number };

/** 所有换算都以基准单位计算：长度=米，质量=克，体积=升，功率=瓦 */
const UNITS: Record<string, UnitDef> = {
  // 长度
  mm: { dim: "length", factor: 0.001 },
  毫米: { dim: "length", factor: 0.001 },
  cm: { dim: "length", factor: 0.01 },
  厘米: { dim: "length", factor: 0.01 },
  m: { dim: "length", factor: 1 },
  米: { dim: "length", factor: 1 },
  km: { dim: "length", factor: 1000 },
  in: { dim: "length", factor: 0.0254 },
  inch: { dim: "length", factor: 0.0254 },
  英寸: { dim: "length", factor: 0.0254 },
  // 质量
  mg: { dim: "mass", factor: 0.001 },
  g: { dim: "mass", factor: 1 },
  克: { dim: "mass", factor: 1 },
  kg: { dim: "mass", factor: 1000 },
  千克: { dim: "mass", factor: 1000 },
  公斤: { dim: "mass", factor: 1000 },
  // 体积
  ml: { dim: "volume", factor: 0.001 },
  毫升: { dim: "volume", factor: 0.001 },
  l: { dim: "volume", factor: 1 },
  升: { dim: "volume", factor: 1 },
  // 功率
  w: { dim: "power", factor: 1 },
  瓦: { dim: "power", factor: 1 },
};

export function normalizeUnit(unit?: string | null): string {
  return (unit ?? "").trim().toLowerCase();
}

export function isKnownUnit(unit?: string | null): boolean {
  return normalizeUnit(unit) in UNITS;
}

/**
 * 把 value 从 fromUnit 换算到 toUnit。
 * 单位未知或量纲不一致时返回 null —— 调用方不得比较。
 */
export function convert(value: number, fromUnit: string | undefined | null, toUnit: string | undefined | null): number | null {
  const f = UNITS[normalizeUnit(fromUnit)];
  const t = UNITS[normalizeUnit(toUnit)];
  if (!f || !t) return null;
  if (f.dim !== t.dim) return null;
  return (value * f.factor) / t.factor;
}

/** 判断 value 是否 ≥ required（按需求单位）。返回 null 表示单位不一致/未知，无法比较。 */
export function compareAtLeast(value: number, valueUnit: string | undefined, required: number, requiredUnit: string | undefined): boolean | null {
  const hasValueUnit = !!normalizeUnit(valueUnit);
  const hasReqUnit = !!normalizeUnit(requiredUnit);
  if (hasValueUnit && hasReqUnit) {
    const converted = convert(value, valueUnit, requiredUnit);
    if (converted === null) return null;
    return converted >= required - 1e-9;
  }
  if (hasValueUnit !== hasReqUnit) return null;
  return value >= required - 1e-9;
}
