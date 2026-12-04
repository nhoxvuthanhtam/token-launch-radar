// Farm plans: six concrete steps per protocol, generated from the protocol's own record — its
// category, its chains, its TVL and its age — never from a hand-written list of names.
//
// Every step names the action, what it costs and how long it takes, because a plan without a
// price is a slogan. Wording varies deterministically by protocol (a hash of the slug picks the
// phrasing), so two protocols in one category do not read as photocopies, yet the same snapshot
// always produces the same plan, byte for byte.

import type { SnapshotProtocol } from './model.ts';

/** A small stable string hash (FNV-1a): the same slug always picks the same phrasing. */
function hashSlug(slug: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Pick one of `options` by the protocol's hash, offset per step so steps do not all pick alike. */
function pick<T>(p: SnapshotProtocol, salt: number, options: readonly T[]): T {
  return options[(hashSlug(p.slug) + salt * 7) % options.length]!;
}

/** The chain the plan works on first: the protocol's first listed chain, or a neutral phrase. */
function mainChain(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** A second chain the protocol runs on, when it has one. */
function secondChain(p: SnapshotProtocol): string | null {
  return p.chains.length > 1 ? p.chains[1]! : null;
}

/** Capital for one farm position, scaled to the protocol's size: bigger pools absorb more. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 500;
  if (p.tvl_usd >= 1_000_000_000) return 250;
  if (p.tvl_usd >= 250_000_000) return 150;
  if (p.tvl_usd >= 50_000_000) return 100;
  return 50;
}

/** Gas for one round of transactions on the protocol's main chain: L1s cost more than L2s and sidechains. */
function gasFor(p: SnapshotProtocol): number {
  const chain = mainChain(p);
  if (chain === 'Ethereum') return 25;
  if (chain === 'Bitcoin') return 6;
  return 3;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(ageDays: number | null): number {
  if (ageDays === null) return 45;
  if (ageDays < 180) return 60;
  if (ageDays < 365) return 45;
  return 30;
}

/** The category's core product action: what using the protocol actually means. */
function coreAction(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const n = p.name;
  if (c.includes('cex')) return `Deposit $${capital} on ${n} after completing KYC and make spot trades across at least three pairs, so the account shows real trading, not a parked balance`;
  if (c.includes('lending') && !c.includes('uncollateralized')) return `Supply $${capital} of USDC or USDT as collateral on ${n} (${chain}) and borrow about 40% against it, then repay and re-borrow once so both sides of the market record your wallet`;
  if (c.includes('uncollateralized')) return `Lend $${capital} into an open ${n} pool on ${chain} and leave the loan outstanding through one full repayment cycle`;
  if (c.includes('cdp')) return `Lock $${capital} of collateral in a ${n} vault on ${chain} and mint its stablecoin at a conservative ratio, keeping the vault's health factor above 2`;
  if (c.includes('dex')) return `Add $${capital} split across the two sides of ${n}'s busiest stable or blue-chip pool on ${chain}, then route a few swaps through the same pool each week`;
  if (c.includes('derivative') || c.includes('perpetual') || c.includes('interest rate')) return `Deposit $${capital} of margin on ${n} and hold one small hedged position (long spot, short perp, or the protocol's own LP vault share) so volume and open interest both record your wallet`;
  if (c.includes('prediction')) return `Fund $${capital} on ${n} and take small positions in at least five different markets, letting two of them settle so the account shows completed trades`;
  if (c.includes('bridge')) return `Bridge $${capital} of a stablecoin to ${chain} through ${n}, use the funds in a ${chain} app for a day, then bridge a smaller amount back so both directions are recorded`;
  if (c.includes('liquid staking') || c.includes('staking pool')) return `Stake $${capital} of the chain's native asset through ${n} on ${chain} and hold the liquid receipt token in the same wallet, unstaking nothing during the hold`;
  if (c.includes('restak')) return `Restake $${capital} of a liquid staking token through ${n} on ${chain} and keep the restaked position (and its points balance, if it shows one) untouched for the hold`;
  if (c.includes('anchor btc') || c.includes('decentralized btc') || c.includes('restaked btc')) return `Deposit $${capital} of BTC or wrapped BTC through ${n} on ${chain} and hold the issued position, making one small top-up deposit in the second month`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('liquidity manager')) return `Deposit $${capital} into a curated ${n} vault on ${chain} (pick the vault with the most depositors, not the highest APY) and hold the vault shares for the full hold`;
  if (c.includes('yield')) return `Deposit $${capital} into ${n}'s main vault on ${chain} and leave auto-compounding on, claiming nothing until the end of the hold`;
  if (c.includes('rwa')) return `Subscribe $${capital} to ${n}'s tokenised treasury or credit product on ${chain} after its onboarding check, and hold the position tokens through two distribution dates`;
  if (c.includes('basis')) return `Deposit $${capital} into ${n}'s basis-trade vault on ${chain} and hold the shares while the funding position runs, checking the reported funding rate weekly`;
  if (c.includes('stablecoin') || c.includes('dual-token')) return `Mint or swap into $${capital} of ${n}'s stable asset on ${chain} and provide it as liquidity against USDC or USDT in the deepest available pool`;
  if (c.includes('cedefi')) return `Deposit $${capital} through the ${n} app on ${chain}, choose the flexible earn tier, and keep the balance above its activity threshold for the hold`;
  if (c.includes('leveraged farm') || c.includes('farm')) return `Open a small leveraged farm position on ${n} (${chain}) with $${capital} of collateral at no more than 2x leverage, and rebalance it whenever its health warning shows`;
  if (c.includes('chain')) return `Bridge $${capital} to ${n} and transact there weekly: swap on its main DEX, supply to its main lending market, and keep a native-token balance for gas`;
  return `Deposit $${capital} into ${n} on ${chain} through its main product flow and complete one full use cycle (deposit, one action, one report or claim check) without withdrawing`;
}

/** The category's second, different action: breadth across the product, not one repeated click. */
function secondAction(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const n = p.name;
  const second = secondChain(p);
  if (second !== null && (c.includes('bridge') || c.includes('dex') || c.includes('yield') || c.includes('lending') || c.includes('curator') || c.includes('allocator'))) {
    return `Repeat a smaller $${Math.max(25, Math.floor(capital / 2))} position on ${second}, the protocol's second chain, so the wallet is active in more than one of its markets`;
  }
  if (c.includes('lending') || c.includes('cdp')) return `Also supply a second asset (ETH or the chain's native token) as collateral, so the wallet shows more than stablecoin-only activity`;
  if (c.includes('dex')) return `Also make five swaps of $20-$50 through ${n}'s own interface (not an aggregator), spread across different days, so the wallet's volume is organic`;
  if (c.includes('staking') || c.includes('restak')) return `Also use the receipt token once: supply it as collateral or liquidity in a partner market that ${n} links to, keeping the round trip traceable`;
  if (c.includes('cex')) return `Also turn on every account tier available without a fee (API key, sub-account, earn product with $25), since launch distributions on exchanges favour accounts with product breadth`;
  if (c.includes('derivative') || c.includes('perpetual')) return `Also deposit into ${n}'s house vault or liquidity pool if it offers one, since vault depositors are the group perps venues most often reward`;
  return `Also complete one governance or community action ${n} offers (a vote, a forum proposal reply, or its official quest page task), with the same wallet`;
}

/** The recurring weekly action: small, regular, and priced. */
function weeklyAction(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  const n = p.name;
  if (c.includes('lending') || c.includes('cdp')) return `Once a week, adjust the position once (a small top-up, a partial repay or a collateral swap) rather than letting it sit untouched`;
  if (c.includes('dex')) return `Once a week, add or remove about 5% of the liquidity position and make one swap, so every weekly snapshot of the pool includes your wallet`;
  if (c.includes('derivative') || c.includes('perpetual') || c.includes('prediction')) return `Once a week, place one small trade (about $25 of size) so the wallet's activity streak never breaks`;
  if (c.includes('bridge')) return `Once a week, bridge one small amount ($20-$30) in either direction, alternating chains, so the wallet appears in every weekly window`;
  if (c.includes('cex')) return `Once a week, make one spot trade of about $25 and leave the proceeds on the exchange, building an unbroken activity streak`;
  return `Once a week, make one small qualifying transaction on ${n} (a deposit top-up, a claim, or a product action of about $20) so no weekly snapshot misses the wallet`;
}

/** A step as one string: the action, then its cost and its time, within the gate's 20..600 characters. */
function step(action: string, cost: string, time: string): string {
  let s = `${action}. Cost: ${cost}. Time: ${time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  return s;
}

/**
 * One protocol's farm plan: six steps — set up, the core action, a second action, the weekly
 * cadence, the hold, and the claim discipline. Every figure in it comes from the protocol's own
 * record: capital from its TVL band, gas from its main chain, the hold from its age.
 */
export function farmSteps(p: SnapshotProtocol, ageDays: number | null): string[] {
  const chain = mainChain(p);
  const capital = capitalFor(p);
  const gas = gasFor(p);
  const hold = holdDaysFor(ageDays);
  const setup = pick(p, 1, [
    `Set up a fresh wallet for ${p.name} alone, fund it with $${capital + 50} of stablecoins plus gas money on ${chain}, and keep its seed phrase offline`,
    `Create a dedicated wallet for this farm, move $${capital + 50} of stablecoins and a little ${chain} gas money into it, and label it with the protocol's name and start date`,
    `Use one wallet only for ${p.name}: fund it on ${chain} with about $${capital + 50} of working capital so every later step is attributable to a single address`,
  ]);
  const claim = pick(p, 5, [
    `When a launch or points conversion is announced, claim only through the link on ${p.name}'s official page or account; never pay a fee to claim and never sign a permit you cannot read`,
    `Track ${p.name}'s official announcements weekly; if a claim opens, use only the link the protocol itself publishes and expect gas only, never a claim fee`,
  ]);
  return [
    step(setup, `about $${gas} of gas to fund and approve`, '15 minutes, once'),
    step(coreAction(p, capital, chain), `$${capital} of capital plus about $${gas} of gas`, '20 minutes to set up'),
    step(secondAction(p, capital, chain), `about $${Math.max(2, Math.floor(gas / 2))} of gas, capital already counted`, '15 minutes'),
    step(weeklyAction(p), `about $${Math.max(1, Math.floor(gas / 3))} of gas a week`, '10 minutes a week'),
    step(
      `Hold the position for at least ${hold} days without a full withdrawal, so the activity spans more than one snapshot or points window`,
      `the $${capital} stays committed; the risk is the protocol's, so size it as money you can leave`,
      `${hold} days`,
    ),
    step(claim, 'no fee to check; gas only if you claim', '10 minutes a week to check'),
  ];
}
