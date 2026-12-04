// The token radar's value model: one sealed snapshot in, one ranked board out.
//
// The board ranks every protocol that records no token yet (no market cap, no CoinGecko id, no
// symbol). Protocols whose token already trades are never ranked: they are the peer set the model
// learns prices from, and the dashboard shows them apart, at the market's own values.
//
// Implied value follows only from the snapshot's own figures, in three parts:
//
//   1. Peer pricing. On the tokened protocols (mcap_usd and tvl_usd both recorded), fit a log-log
//      line of market cap on TVL, once for the whole market and once per category. Each line is
//      anchored at its own peers' centroid and its slope is damped halfway toward 1: raw least
//      squares on this universe fits a slope near 0.5, which read literally would price a
//      ten-billion-dollar protocol at a tenth of a small one's multiple, so the damped curve
//      keeps the fit's ordering without letting extrapolation crush the large end. A protocol's
//      category line is blended with the market line by peer count (weight n/(n+6)), so a thin
//      category shrinks toward the market instead of inventing a price. Where a category has
//      peers but too few for a line (under 3), its median mcap/TVL multiple stands in for the
//      line. A chain adjustment follows: for each chain with at least 8 tokened peers, the median
//      log residual of those peers against the market line, shrunk by n/(n+10) and clipped to
//      [0.5, 2], prices the chain's own premium or discount. The resulting multiple is clipped
//      to [0.05, 30] before it prices anything.
//   2. Momentum. The protocol's own seven-day TVL change, clamped to [-60, +120] per cent,
//      scales the price by 1 + (change/100) * 0.5, a factor in [0.7, 1.6].
//   3. Track record. A protocol DefiLlama has tracked longer has more of a record to price: the
//      maturity factor runs from 0.6 (listed today) to 1.0 at three years; an unrecorded listing
//      date is treated as one year.
//
//   implied = round(tvl_usd * fitted_multiple * chain_adjustment * momentum * maturity)
//
// No protocol name is ever special-cased: the same function scores every row, and every input a
// row's price used is written on the row itself, so the dashboard's detail view can show its work.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's version label: the dashboard names it in its About view. */
export const MODEL_VERSION = 'peerfit-2';

/** The model's constants, in one place so the dashboard can state them and a reader can audit them. */
export const MODEL = {
  /** A category line is trusted with weight n/(n + SHRINK_K) against the market line. */
  shrink_k: 6,
  /** A category needs at least this many tokened peers before its own line is fit. */
  min_line_peers: 3,
  /** Each fitted slope is damped this far toward 1 and re-anchored at its peers' centroid. */
  slope_damp: 0.5,
  /** A chain needs at least this many tokened peers before it earns an adjustment. */
  min_chain_peers: 8,
  /** A chain adjustment is trusted with weight n/(n + CHAIN_SHRINK_K), clipped to [CHAIN_MIN, CHAIN_MAX]. */
  chain_shrink_k: 10,
  chain_min: 0.5,
  chain_max: 2,
  /** The fitted multiple is clipped to this range before it prices a protocol. */
  multiple_min: 0.05,
  multiple_max: 30,
  /** Momentum: the seven-day change is clamped to [GROWTH_FLOOR, GROWTH_CAP] per cent. */
  growth_floor: -60,
  growth_cap: 120,
  growth_weight: 0.5,
  /** Maturity: from MATURITY_FLOOR at listing to MATURITY_FLOOR + MATURITY_RANGE at MATURITY_DAYS. */
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
};

/** A fitted log-log line: ln(mcap) = intercept + slope * ln(tvl), with its peer count. */
export interface LogLogFit {
  intercept: number;
  slope: number;
  peers: number;
}

/** The whole pricing model fit from one snapshot: the market line, the category lines, the chain adjustments. */
export interface PriceModel {
  market: LogLogFit;
  /** Category lines and median multiples, by category name ('' when DefiLlama names none). */
  categories: Map<string, { fit: LogLogFit | null; median_multiple: number; peers: number }>;
  /** Chain adjustments (a multiplier on price), by chain name. */
  chains: Map<string, number>;
  peer_count: number;
}

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

const DAY_MS = 86_400_000;

/** A whole day count from `listedAt` to `asOf`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all: no market cap, no CoinGecko id, no symbol. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol can price others: it trades, and both its market cap and its TVL are recorded and positive. */
function isPeer(p: SnapshotProtocol): boolean {
  return p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0;
}

/** Ordinary least squares of y on x, damped: the slope moves SLOPE_DAMP of the way toward 1 and the line is re-anchored at the points' centroid, so it still passes through the cloud's centre. Null when the points share one x. */
function ols(points: { x: number; y: number }[]): LogLogFit | null {
  const n = points.length;
  if (n === 0) return null;
  let sx = 0;
  let sy = 0;
  for (const pt of points) {
    sx += pt.x;
    sy += pt.y;
  }
  const mx = sx / n;
  const my = sy / n;
  let sxx = 0;
  let sxy = 0;
  for (const pt of points) {
    sxx += (pt.x - mx) * (pt.x - mx);
    sxy += (pt.x - mx) * (pt.y - my);
  }
  if (sxx === 0) return null;
  const rawSlope = sxy / sxx;
  const slope = rawSlope + (1 - rawSlope) * MODEL.slope_damp;
  return { intercept: my - slope * mx, slope, peers: n };
}

/** The median of a non-empty list, computed on a sorted copy so the caller's order never matters. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/**
 * Fit the pricing model from the snapshot's tokened peers. Peers are visited in slug order (the
 * snapshot's own order), so the fit is the same on every run, byte for byte.
 */
export function fitModel(snapshot: Snapshot): PriceModel {
  const peers = snapshot.protocols.filter(isPeer);
  const marketPoints = peers.map((p) => ({ x: Math.log(p.tvl_usd), y: Math.log(p.mcap_usd!) }));
  const market = ols(marketPoints) ?? { intercept: Math.log(0.25), slope: 1, peers: peers.length };

  // Per-category lines and median multiples.
  const byCategory = new Map<string, SnapshotProtocol[]>();
  for (const p of peers) {
    const key = p.category ?? '';
    const list = byCategory.get(key);
    if (list === undefined) byCategory.set(key, [p]);
    else list.push(p);
  }
  const categories = new Map<string, { fit: LogLogFit | null; median_multiple: number; peers: number }>();
  for (const key of [...byCategory.keys()].sort()) {
    const list = byCategory.get(key)!;
    const fit = list.length >= MODEL.min_line_peers ? ols(list.map((p) => ({ x: Math.log(p.tvl_usd), y: Math.log(p.mcap_usd!) }))) : null;
    categories.set(key, {
      fit,
      median_multiple: median(list.map((p) => p.mcap_usd! / p.tvl_usd)),
      peers: list.length,
    });
  }

  // Per-chain adjustments: the median log residual of the chain's tokened peers against the market
  // line, shrunk toward 1 (no adjustment) by peer count and clipped to a sane band.
  const residuals = new Map<string, number[]>();
  for (const p of peers) {
    const predicted = market.intercept + market.slope * Math.log(p.tvl_usd);
    const residual = Math.log(p.mcap_usd!) - predicted;
    for (const chain of p.chains) {
      const list = residuals.get(chain);
      if (list === undefined) residuals.set(chain, [residual]);
      else list.push(residual);
    }
  }
  const chains = new Map<string, number>();
  for (const chain of [...residuals.keys()].sort()) {
    const list = residuals.get(chain)!;
    if (list.length < MODEL.min_chain_peers) continue;
    const w = list.length / (list.length + MODEL.chain_shrink_k);
    chains.set(chain, clamp(Math.exp(median(list) * w), MODEL.chain_min, MODEL.chain_max));
  }

  return { market, categories, chains, peer_count: peers.length };
}

/** The model's price inputs for one protocol: everything the detail view shows to explain the price. */
export interface PriceInputs {
  implied: number;
  fitted_multiple: number;
  category_peers: number;
  category_weight: number;
  chain: string | null;
  chain_adjustment: number;
  growth_pct: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  age_days: number | null;
}

/** Price one pre-token protocol under the fitted model. Pure: same snapshot, same price, every run. */
export function priceProtocol(p: SnapshotProtocol, asOf: string, model: PriceModel): PriceInputs {
  const x = Math.log(Math.max(1, p.tvl_usd));
  const marketLog = model.market.intercept + model.market.slope * x;
  const cat = model.categories.get(p.category ?? '');
  let categoryLog = marketLog;
  let weight = 0;
  let categoryPeers = 0;
  if (cat !== undefined) {
    categoryPeers = cat.peers;
    categoryLog = cat.fit !== null ? cat.fit.intercept + cat.fit.slope * x : x + Math.log(cat.median_multiple);
    weight = cat.peers / (cat.peers + MODEL.shrink_k);
  }
  const blendedLog = weight * categoryLog + (1 - weight) * marketLog;

  const chain = p.chains.length > 0 ? p.chains[0]! : null;
  const chainAdjustment = chain !== null ? (model.chains.get(chain) ?? 1) : 1;

  const multiple = clamp((Math.exp(blendedLog) / Math.max(1, p.tvl_usd)) * chainAdjustment, MODEL.multiple_min, MODEL.multiple_max);

  const growthPct = clamp(finite(p.change_7d, 0), MODEL.growth_floor, MODEL.growth_cap);
  const growthMultiplier = 1 + (growthPct / 100) * MODEL.growth_weight;

  const age = ageDays(asOf, p.listed_at);
  const ageForModel = age ?? MODEL.unknown_age_days;
  const maturityMultiplier = MODEL.maturity_floor + (clamp(ageForModel, 0, MODEL.maturity_days) / MODEL.maturity_days) * MODEL.maturity_range;

  const implied = Math.max(1, Math.round(p.tvl_usd * multiple * growthMultiplier * maturityMultiplier));
  return {
    implied,
    fitted_multiple: round4(multiple),
    category_peers: categoryPeers,
    category_weight: round4(weight),
    chain,
    chain_adjustment: round4(chainAdjustment),
    growth_pct: growthPct,
    growth_multiplier: round4(growthMultiplier),
    maturity_multiplier: round4(maturityMultiplier),
    age_days: age,
  };
}
