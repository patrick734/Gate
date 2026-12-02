"use client";

import type { Address } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { IS_LIVE } from "@/config/site";
import { gate, useCoin, useNames } from "@/lib/coins";
import { explorerAddress } from "@/lib/chain";
import { amount as fmt, short } from "@/lib/format";
import { ClaimBox } from "./claim-box";
import { CoinArt } from "./coin-art";
import { CreateGate, GateList, LockBox, useGates } from "./gate-boxes";
import { Stat } from "./ui";

/** A coin's page: its gates and your passes, create a gate, lock the coin. */
export function CoinView({ coin }: { coin: Address }) {
  const { address } = useAccount();
  const c = useCoin(coin);
  const ids = useReadContract({ ...gate, functionName: "gatesForCoin", args: [coin], query: { enabled: IS_LIVE, refetchInterval: 15_000 } }).data as readonly bigint[] | undefined;
  const { gates, refetch } = useGates([...(ids ?? [])].reverse());
  const total = useReadContract({ ...gate, functionName: "totalLocked", args: [coin], query: { enabled: IS_LIVE, refetchInterval: 15_000 } }).data as bigint | undefined;
  const lockers = useReadContract({ ...gate, functionName: "lockers", args: [coin], query: { enabled: IS_LIVE, refetchInterval: 15_000 } }).data as bigint | undefined;
  const creatorName = useNames(c.creator ? [c.creator] : [])(c.creator ?? "");
  const mine = !!address && !!c.creator && address.toLowerCase() === c.creator.toLowerCase();
  const official = gates.filter((g) => g.official).length;
  return (
    <div className="space-y-4">
      <div className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-4">
          <CoinArt src={c.image} symbol={c.symbol} size={72} />
          <div className="min-w-0 flex-1">
            <span className="label">Gates</span>
            <h1 className="mt-1 break-words text-[24px] font-semibold tracking-tight sm:text-[32px]">
              {c.name ?? "…"} <span className="text-gold">{c.symbol ? `$${c.symbol}` : ""}</span>
            </h1>
            {c.description && <p className="mt-1 line-clamp-2 text-[13.5px] leading-relaxed text-soft">{c.description}</p>}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Stat label="Gates" accent="gold" value={String(ids?.length ?? 0)} sub={`${official} official`} />
          <Stat label="Locked here" value={fmt(total ?? 0n, c.decimals ?? 18)} sub={`${String(lockers ?? 0n)} wallets`} />
          <Stat
            label="Creator"
            value={c.creator ? (creatorName ?? short(c.creator)) : c.loading ? "…" : "none"}
            sub={c.creator ? "earns half of each gate fee" : "this coin names no creator"}
          />
          <Stat
            label="Coin"
            accent="sea"
            value={short(coin)}
            sub={
              <a href={explorerAddress(coin)} target="_blank" rel="noreferrer" className="hover:text-sea">
                explorer ↗
              </a>
            }
          />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
        <div className="space-y-4">
          <div className="panel p-4 sm:p-5">
            <span className="label">Gates on {c.symbol ? `$${c.symbol}` : "this coin"}</span>
            <div className="mt-3">
              <GateList gates={gates} symbol={c.symbol} decimals={c.decimals ?? 18} empty="No gates on this coin yet. Create the first one." />
            </div>
          </div>
          <div className="panel p-4 sm:p-5">
            <LockBox coin={coin} symbol={c.symbol} decimals={c.decimals ?? 18} />
          </div>
        </div>
        <div className="space-y-4">
          <div className="panel p-4 sm:p-5">
            <CreateGate coin={coin} symbol={c.symbol} decimals={c.decimals ?? 18} onDone={refetch} />
          </div>
          {c.creator && (
            <div className="panel p-4 sm:p-5">
              <span className="label">{mine ? "Your half of gate fees on this coin" : "The creator's earnings"}</span>
              <div className="mt-3">
                <ClaimBox creator={c.creator} mine={mine} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
