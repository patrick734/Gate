"use client";

import Link from "next/link";
import type { Address } from "viem";
import { useAccount, useReadContract, useReadContracts } from "wagmi";
import { IS_LIVE, SITE } from "@/config/site";
import { gate, lastIds, useTickers } from "@/lib/coins";
import { amount as fmt, short } from "@/lib/format";
import { useNow } from "@/lib/hooks";
import { age } from "@/lib/gates";
import { ClaimBox } from "./claim-box";
import { CheckBox, GateList, LinkBox, useGates } from "./gate-boxes";
import { Section } from "./ui";

export function LinkSection({ index }: { index: string }) {
  return (
    <Section id="link" index={index} title="Link your account">
      <LinkBox />
    </Section>
  );
}

export function CheckSection({ index }: { index: string }) {
  return (
    <Section id="check" index={index} title="Check a pass">
      <CheckBox />
      <p className="mt-2 text-[12px] text-muted">
        Bots and apps can ask the same thing over HTTPS: <span className="num text-soft">{SITE.links.site}/api/pass?gate=3&amp;wallet=0x…</span> (or{" "}
        <span className="num">&amp;code=…</span>). See the docs.
      </p>
    </Section>
  );
}

/** The newest gates, across every coin. */
export function LatestGates({ index }: { index: string }) {
  const count = useReadContract({ ...gate, functionName: "gateCount", query: { enabled: IS_LIVE, refetchInterval: 15_000 } }).data as bigint | undefined;
  const { gates, isLoading } = useGates(lastIds(count, SITE.gatesShown));
  return (
    <Section id="gates" index={index} title="Latest gates" right={<span className="num text-[11.5px] text-muted">{String(count ?? 0n)} in all</span>}>
      <GateList gates={gates} showCoin empty={!IS_LIVE ? "Gates appear here once Gate is live." : isLoading ? "Loading…" : "No gates yet. Open a coin to create the first one."} />
    </Section>
  );
}

/** The connected wallet's locks, the gates it runs, and its creator earnings. */
export function Mine({ index }: { index: string }) {
  const { address } = useAccount();
  const now = useNow();
  const q = { enabled: IS_LIVE && !!address, refetchInterval: 15_000 };
  const coins = (useReadContract({ ...gate, functionName: "lockedCoinsOf", args: [address!], query: q }).data as readonly Address[] | undefined) ?? [];
  const locks = useReadContracts({
    allowFailure: true,
    contracts: coins.map((c) => ({ ...gate, functionName: "lockOf" as const, args: [c, address!] })),
    query: { enabled: IS_LIVE && !!address && coins.length > 0, refetchInterval: 15_000 },
  });
  const tickers = useTickers(coins);
  const ids = (useReadContract({ ...gate, functionName: "gatesOf", args: [address!], query: q }).data as readonly bigint[] | undefined) ?? [];
  const { gates } = useGates([...new Set(ids.map(String))].map(BigInt).reverse());
  const owned = gates.filter((g) => address && g.owner.toLowerCase() === address.toLowerCase());
  return (
    <Section id="mine" index={index} title="Mine">
      {!address ? (
        <p className="text-[13px] text-muted">Connect your wallet to see your locks and gates.</p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <div className="space-y-5">
            <div>
              <span className="label">My locks</span>
              <div className="mt-2 divide-y divide-line border-y border-line">
                {coins.length === 0 && <p className="py-3 text-[13px] text-muted">Nothing locked. Lock a coin from its page to get Lock-gate passes.</p>}
                {coins.map((c, i) => {
                  const l = locks.data?.[i]?.result as { amount: bigint; since: number } | undefined;
                  return (
                    <Link key={c} href={`/coin/${c}`} className="num flex justify-between py-2.5 text-[12.5px] hover:bg-panel-2 sm:px-2">
                      <span className="text-soft">{tickers(c) ?? short(c)}</span>
                      <span className="text-muted">{l ? (l.amount > 0n ? `${fmt(l.amount)} locked for ${age(now - Number(l.since))}` : "unlocked") : "…"}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
            <div>
              <span className="label">Gates I run</span>
              <div className="mt-2">
                <GateList gates={owned} showCoin empty="You haven't created a gate yet." />
              </div>
            </div>
          </div>
          <div>
            <span className="label">If you launched a coin: your half of gate fees on it</span>
            <div className="mt-3">
              <ClaimBox creator={address} mine />
            </div>
          </div>
        </div>
      )}
    </Section>
  );
}
