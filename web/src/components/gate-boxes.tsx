"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { formatUnits, parseUnits, type Address } from "viem";
import { useAccount, usePublicClient, useReadContract, useReadContracts, useWriteContract } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { erc20Abi } from "@/lib/abis";
import { gate, useNames, useTickers } from "@/lib/coins";
import { explorerTx } from "@/lib/chain";
import { amount as fmt, short } from "@/lib/format";
import { confirmed, explain, useNow, useReadyWallet } from "@/lib/hooks";
import { KIND, age, codeHash, days, toGate, type GateInfo } from "@/lib/gates";

type Msg = { text: string; tx?: string } | null;
const chip = (on: boolean) => `chip ${on ? "border-gold/60 text-gold" : "text-muted"}`;

/** Runs a write: wallet checks, confirmation, a message, and a refresh. */
export function useSend() {
  const qc = useQueryClient();
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const { ensure } = useReadyWallet();
  const { writeContractAsync } = useWriteContract();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const run = async (steps: (w: typeof writeContractAsync, wait: (h: `0x${string}`) => Promise<unknown>, step: (s: string) => void) => Promise<`0x${string}`>, done: string) => {
    setMsg(null);
    try {
      setBusy("Preparing…");
      await ensure();
      setBusy("Confirm in your wallet…");
      const hash = await steps(writeContractAsync, (h) => confirmed(pc!, h), setBusy);
      setBusy("Confirming…");
      await confirmed(pc!, hash);
      setMsg({ text: done, tx: hash });
      await qc.invalidateQueries();
      return true;
    } catch (e) {
      setMsg({ text: explain(e) });
      return false;
    } finally {
      setBusy(null);
    }
  };
  return { busy, msg, setMsg, run };
}

export function Note({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <p className="num text-[12px] text-soft">
      {msg.text}{" "}
      {msg.tx && (
        <a href={explorerTx(msg.tx)} target="_blank" rel="noreferrer" className="text-sea hover:underline">
          tx ↗
        </a>
      )}
    </p>
  );
}

const parse = (v: string, decimals: number) => {
  try {
    return v ? parseUnits(v, decimals) : 0n;
  } catch {
    return 0n;
  }
};

/** Reads gates by id. */
export function useGates(ids: readonly bigint[]) {
  const q = useReadContract({ ...gate, functionName: "getGates", args: [ids as bigint[]], query: { enabled: IS_LIVE && ids.length > 0, refetchInterval: 15_000 } });
  return { gates: ((q.data as unknown[] | undefined) ?? []).map((x, i) => toGate(ids[i], x)), refetch: q.refetch, isLoading: q.isLoading && ids.length > 0 };
}

/** Create a gate on a coin: Hold or Lock, a minimum (picked as a share of supply), a lock age, and a name. */
export function CreateGate({ coin, symbol, decimals = 18, onDone }: { coin: Address; symbol?: string; decimals?: number; onDone?: () => unknown }) {
  const [kind, setKind] = useState<number>(KIND.Hold);
  const [min, setMin] = useState("");
  const [d, setD] = useState<number>(SITE.minAgeDays[2]);
  const [name, setName] = useState("");
  const { busy, msg, run } = useSend();
  const fee = useReadContract({ ...gate, functionName: "createFee", query: { enabled: IS_LIVE } }).data as bigint | undefined;
  const supply = useReadContract({ address: coin, abi: erc20Abi, functionName: "totalSupply", chainId: ELYSIUM.id }).data as bigint | undefined;
  const minWei = parse(min, decimals);
  const sym = symbol ? `$${symbol}` : "tokens";
  const minAge = kind === KIND.Lock ? d * 86_400 : 0;
  // Rounded to the nearest 0.0001% (a coin's supply is often a hair under a round number).
  const share = supply && minWei ? (Number((minWei * 2_000_000n + supply) / (2n * supply)) / 10_000).toFixed(4).replace(/0+$/, "").replace(/\.$/, "") : null;
  return (
    <div className="space-y-3">
      <span className="label">Create a gate</span>
      <div className="grid grid-cols-2 gap-1.5">
        {[
          [KIND.Hold, "Hold"],
          [KIND.Lock, "Lock"],
        ].map(([k, l]) => (
          <button key={l} onClick={() => setKind(k as number)} className={`btn h-10 ${kind === k ? "btn-gold" : ""}`}>
            {l}
          </button>
        ))}
      </div>
      <p className="text-[12px] leading-relaxed text-muted">
        {kind === KIND.Hold
          ? "A pass while the wallet holds the minimum. Simple, but a balance can be borrowed for a moment."
          : "A pass while the wallet has the minimum locked here, for at least the time you set. Can't be borrowed or faked."}
      </p>
      <div>
        <div className="flex items-center justify-between">
          <span className="label">Minimum ({sym})</span>
          <span className="num text-[11px] text-muted">{share ? `${share}% of supply` : ""}</span>
        </div>
        <input
          value={min}
          onChange={(e) => setMin(e.target.value.replace(/[^0-9.]/g, ""))}
          inputMode="decimal"
          aria-label="minimum"
          placeholder="0"
          className="num mt-2 h-11 w-full border border-line bg-panel-2 px-3 text-[15px] outline-none focus:border-gold/60"
        />
        {supply != null && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SITE.minShares.map((p) => {
              const v = formatUnits((supply * BigInt(Math.round(p * 100))) / 10_000n, decimals);
              return (
                <button key={p} onClick={() => setMin(v)} className={chip(min === v)}>
                  {p}%
                </button>
              );
            })}
          </div>
        )}
      </div>
      {kind === KIND.Lock && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="label">Locked for</span>
          {SITE.minAgeDays.map((x) => (
            <button key={x} onClick={() => setD(x)} className={chip(d === x)}>
              {x ? `${x}d` : "any time"}
            </button>
          ))}
        </div>
      )}
      <input
        value={name}
        onChange={(e) => setName(e.target.value.slice(0, 48))}
        aria-label="gate name"
        placeholder="Name, e.g. Holders chat"
        className="h-10 w-full border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60"
      />
      <button
        onClick={() =>
          void run(
            (w) => w({ ...gate, functionName: "createGate", args: [coin, kind, minWei, minAge, name.trim()], value: fee ?? 0n }),
            "Gate created. Its number is in the list; give it to your bot.",
          ).then((ok) => ok && (setMin(""), setName(""), onDone?.()))
        }
        disabled={!IS_LIVE || !!busy || minWei === 0n || fee == null}
        className="btn btn-gold h-12 w-full"
      >
        {busy ?? (!IS_LIVE ? "Opens at launch" : `Create gate${fee ? ` · ${fmt(fee)} HYPE` : ""}`)}
      </button>
      <Note msg={msg} />
    </div>
  );
}

/** Gates, with the connected wallet's standing in each and the link apps use to check passes. */
export function GateList({
  gates,
  showCoin = false,
  decimals = 18,
  symbol,
  empty,
}: {
  gates: readonly GateInfo[];
  showCoin?: boolean;
  decimals?: number;
  symbol?: string;
  empty: string;
}) {
  const { address } = useAccount();
  const tickers = useTickers(showCoin ? gates.map((g) => g.coin) : []);
  const names = useNames(gates.map((g) => g.owner));
  const mine = useReadContracts({
    allowFailure: true,
    contracts: gates.map((g) => ({ ...gate, functionName: "passOf" as const, args: [g.id, address!] })),
    query: { enabled: IS_LIVE && !!address && gates.length > 0, refetchInterval: 10_000 },
  });
  const [copied, setCopied] = useState<string | null>(null);
  if (!gates.length) return <p className="text-[13px] text-muted">{empty}</p>;
  return (
    <div className="divide-y divide-line border-y border-line">
      {gates.map((g, i) => {
        const id = String(g.id);
        const p = mine.data?.[i]?.result as readonly [boolean, bigint, bigint] | undefined;
        const tick = (showCoin ? tickers(g.coin) : symbol ? `$${symbol}` : undefined) ?? "tokens";
        const api = `${SITE.links.site}/api/pass?gate=${id}&wallet=`;
        return (
          <div key={id} data-gate={id} className="num grid gap-2 py-3 text-[12.5px] sm:grid-cols-[1.3fr_1.4fr_1fr_auto] sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-gold">Gate #{id}</span>
                {g.official && <span className="chip border-sea/50 text-sea">official</span>}
              </div>
              <div className="text-[11.5px] text-muted">
                {g.name || "unnamed"}
                {showCoin && (
                  <>
                    {" · "}
                    <Link href={`/coin/${g.coin}`} className="text-soft hover:text-sea">
                      {tickers(g.coin) ?? short(g.coin)}
                    </Link>
                  </>
                )}
                {" · by "}
                {names(g.owner) ?? short(g.owner)}
              </div>
            </div>
            <div className="text-soft">
              {g.kind === KIND.Hold ? "Hold" : "Lock"} {fmt(g.minAmount, decimals)} {tick}
              {g.kind === KIND.Lock && g.minAge > 0 ? ` for ${days(g.minAge)}` : ""}
            </div>
            <div className="text-[11.5px]">
              {!address ? (
                <span className="text-muted">connect to check yours</span>
              ) : p ? (
                <span className={p[0] ? "text-gold" : "text-muted"}>
                  {p[0] ? "You have a pass" : "No pass"} · {fmt(p[1], decimals)}
                  {g.kind === KIND.Lock && p[2] > 0n ? ` locked ${age(Number(p[2]))}` : ""}
                </span>
              ) : (
                <span className="text-muted">…</span>
              )}
            </div>
            <div className="sm:text-right">
              <button
                onClick={() => {
                  void navigator.clipboard?.writeText(api);
                  setCopied(id);
                }}
                className="btn h-8 px-3 text-[10.5px]"
                title={api}
              >
                {copied === id ? "Copied" : "Copy check link"}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Lock and unlock a coin for Lock gates. */
export function LockBox({ coin, symbol, decimals = 18 }: { coin: Address; symbol?: string; decimals?: number }) {
  const { address } = useAccount();
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const now = useNow();
  const [v, setV] = useState("");
  const { busy, msg, run } = useSend();
  const q = { enabled: IS_LIVE && !!address, refetchInterval: 10_000 };
  const lock = useReadContract({ ...gate, functionName: "lockOf", args: [coin, address!], query: q }).data as { amount: bigint; since: number } | undefined;
  const held = useReadContract({ address: coin, abi: erc20Abi, functionName: "balanceOf", args: [address!], chainId: ELYSIUM.id, query: q }).data as bigint | undefined;
  const total = useReadContract({ ...gate, functionName: "totalLocked", args: [coin], query: { enabled: IS_LIVE, refetchInterval: 15_000 } }).data as bigint | undefined;
  const lockers = useReadContract({ ...gate, functionName: "lockers", args: [coin], query: { enabled: IS_LIVE, refetchInterval: 15_000 } }).data as bigint | undefined;
  const amount = parse(v, decimals);
  const locked = lock?.amount ?? 0n;
  const sym = symbol ? `$${symbol}` : "tokens";
  return (
    <div className="space-y-2.5">
      <span className="label">Lock {sym} for Lock gates</span>
      <div className="num grid grid-cols-2 gap-2 text-[12.5px]">
        <div className="border border-line bg-panel-2 px-3 py-2">
          <div className="text-muted">You have locked</div>
          <div className="text-[15px] text-gold">{fmt(locked, decimals)}</div>
          <div className="text-[11px] text-dim">{locked > 0n && lock ? `for ${age(now - Number(lock.since))}` : "nothing yet"}</div>
        </div>
        <div className="border border-line bg-panel-2 px-3 py-2">
          <div className="text-muted">Locked by everyone</div>
          <div className="text-[15px] text-soft">{fmt(total ?? 0n, decimals)}</div>
          <div className="text-[11px] text-dim">{String(lockers ?? 0n)} wallets</div>
        </div>
      </div>
      <div className="flex gap-2">
        <input
          value={v}
          onChange={(e) => setV(e.target.value.replace(/[^0-9.]/g, ""))}
          inputMode="decimal"
          aria-label="lock amount"
          placeholder={held != null ? `you hold ${fmt(held, decimals)}` : "amount"}
          className="num h-10 min-w-0 flex-1 border border-line bg-panel-2 px-3 text-[14px] outline-none focus:border-gold/60"
        />
        <button onClick={() => setV(held != null ? formatUnits(held, decimals) : "")} className="btn h-10 px-3 text-[10.5px]">
          All
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          onClick={() =>
            void run(async (w, wait, step) => {
              const allowed = (await pc!.readContract({ address: coin, abi: erc20Abi, functionName: "allowance", args: [address!, gate.address] })) as bigint;
              if (allowed < amount) {
                step(`Approve ${sym} in your wallet…`);
                await wait(await w({ address: coin, abi: erc20Abi, functionName: "approve", args: [gate.address, amount], chainId: ELYSIUM.id }));
                step("Lock: confirm in your wallet…");
              }
              return w({ ...gate, functionName: "lock", args: [coin, amount] });
            }, `Locked ${fmt(amount, decimals)} ${sym}.`).then((ok) => ok && setV(""))
          }
          disabled={!IS_LIVE || !!busy || amount === 0n || (held != null && amount > held)}
          className="btn btn-gold h-10"
        >
          {busy ?? "Lock"}
        </button>
        <button
          onClick={() => void run((w) => w({ ...gate, functionName: "unlock", args: [coin, amount] }), `Unlocked ${fmt(amount, decimals)} ${sym}.`).then((ok) => ok && setV(""))}
          disabled={!IS_LIVE || !!busy || amount === 0n || amount > locked}
          className="btn h-10"
        >
          Unlock
        </button>
      </div>
      <Note msg={msg} />
      <p className="text-[11px] leading-relaxed text-dim">
        Locked tokens count for every Lock gate on this coin. Unlock any time; adding more moves your lock&apos;s start time forward in proportion, so top-ups don&apos;t inherit
        the old lock&apos;s age.
      </p>
    </div>
  );
}

/** Paste a code from a Discord or Telegram bot to link that account to the connected wallet. */
export function LinkBox() {
  const [code, setCode] = useState("");
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const { busy, msg, setMsg, run } = useSend();
  return (
    <div className="space-y-2.5">
      <p className="text-[13px] leading-relaxed text-soft">
        A server&apos;s Gate bot gives you a one-time code. Paste it here and confirm: that links your account there to this wallet, and the bot can see your passes. Only the
        code&apos;s fingerprint goes on-chain, never the code or your account name.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          aria-label="link code"
          placeholder="Code from the bot, e.g. GATE-7F3K-92QD"
          spellCheck={false}
          className="num h-11 min-w-0 flex-1 border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60"
        />
        <button
          onClick={async () => {
            // Say so plainly if the code is already claimed, rather than leaving it to the wallet's error.
            const taken = (await pc!.readContract({ ...gate, functionName: "walletOf", args: [codeHash(code)] })) as Address;
            if (taken !== "0x0000000000000000000000000000000000000000") {
              setMsg({ text: "That code has already been linked. Ask the bot for a new one." });
              return;
            }
            void run((w) => w({ ...gate, functionName: "link", args: [codeHash(code)] }), "Linked. Tell the bot you're done; it can now see your passes.").then(
              (ok) => ok && setCode(""),
            );
          }}
          disabled={!IS_LIVE || !!busy || code.trim().length < 6}
          className="btn btn-gold h-11 sm:w-44"
        >
          {busy ?? "Link my wallet"}
        </button>
      </div>
      <Note msg={msg} />
    </div>
  );
}

/** Anyone: check whether a wallet (or a linked code) has a pass for a gate. */
export function CheckBox() {
  const [id, setId] = useState("");
  const [who, setWho] = useState("");
  const [res, setRes] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const check = async () => {
    setBusy(true);
    setRes(null);
    try {
      const key = /^0x[0-9a-fA-F]{40}$/.test(who.trim()) ? "wallet" : "code";
      const r = await fetch(`/api/pass?gate=${encodeURIComponent(id.trim())}&${key}=${encodeURIComponent(who.trim())}`);
      const j = await r.json();
      if (!r.ok) setRes(j.error ?? "Couldn't check.");
      else if (key === "code" && !j.linked) setRes(`Nobody has linked that code yet.`);
      else
        setRes(
          `${j.pass ? "Has a pass" : "No pass"} for gate #${j.gate.id}${j.gate.name ? ` (${j.gate.name})` : ""}: ${short(j.wallet)} counts ${fmt(BigInt(j.amount))}${j.lockedFor ? `, locked ${age(j.lockedFor)}` : ""}.`,
        );
    } catch {
      setRes("Couldn't check right now. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2.5">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={id}
          onChange={(e) => setId(e.target.value.replace(/\D/g, ""))}
          aria-label="gate number"
          placeholder="Gate #"
          className="num h-11 border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60 sm:w-28"
        />
        <input
          value={who}
          onChange={(e) => setWho(e.target.value)}
          aria-label="wallet or code"
          placeholder="0x… wallet, or a link code"
          spellCheck={false}
          className="num h-11 min-w-0 flex-1 border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60"
        />
        <button onClick={() => void check()} disabled={!IS_LIVE || busy || !id || !who.trim()} className="btn h-11 sm:w-36">
          {busy ? "Checking…" : "Check"}
        </button>
      </div>
      {res && (
        <p className="num text-[12.5px] text-soft" data-testid="check-result">
          {res}
        </p>
      )}
    </div>
  );
}
