import { isHex, keccak256, toBytes, type Address } from "viem";

/** Matches the contract's Kind enum. */
export const KIND = { Hold: 0, Lock: 1 } as const;

export type GateInfo = {
  id: bigint;
  coin: Address;
  owner: Address;
  kind: number;
  official: boolean;
  createdAt: number;
  minAge: number;
  minAmount: bigint;
  name: string;
};

export const toGate = (id: bigint, x: unknown): GateInfo => {
  const g = x as Record<string, unknown>;
  return {
    id,
    coin: g.coin as Address,
    owner: g.owner as Address,
    kind: Number(g.kind),
    official: Boolean(g.official),
    createdAt: Number(g.createdAt),
    minAge: Number(g.minAge),
    minAmount: g.minAmount as bigint,
    name: String(g.name ?? ""),
  };
};

/**
 * The on-chain form of a link code. Bots hand users a short text code; what goes on-chain is keccak256 of it, so
 * the text never appears there. A code that is already 32 bytes of hex is used as-is.
 */
export function codeHash(code: string): `0x${string}` {
  const c = code.trim();
  return isHex(c) && c.length === 66 ? (c.toLowerCase() as `0x${string}`) : keccak256(toBytes(c));
}

/** "3d 4h", "5h 10m", "12m", "0m". */
export function age(seconds: number) {
  const s = Math.max(0, seconds);
  if (s >= 86_400) return `${Math.floor(s / 86_400)}d ${Math.floor((s % 86_400) / 3600)}h`;
  if (s >= 3600) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return `${Math.floor(s / 60)}m`;
}

export const days = (seconds: number) => (seconds % 86_400 === 0 ? `${seconds / 86_400}d` : age(seconds));
