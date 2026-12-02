"use client";

import { SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";
import { Section } from "./ui";

/** What the contracts guarantee, and every address worth checking. */
export function Contracts() {
  const a = SITE.addresses;
  const rows: [string, string][] = [
    ["Gate", a.gate],
    ["Fee vault", a.feeVault],
    ["$" + SITE.brand.ticker + " token", a.token],
  ];
  const rules = [
    "Passes are read live from the chain: a Hold gate checks the wallet's balance (plus anything it has locked), a Lock gate checks what it has locked here and for how long. Nobody can grant or revoke a pass by hand.",
    "Locked tokens stay in the Gate contract until their owner unlocks them, any time, in full or in part. Nobody else can move them.",
    "Adding to a lock moves its start time forward in proportion, so a small early lock can't lend its age to a big late one.",
    "Link codes are stored only as fingerprints, can be claimed by one wallet only, and only that wallet can release them.",
    "Creating a gate costs a small HYPE fee (0.02 at launch, never more than 1): half to the coin's creator, the rest to the fee vault. Locking, linking and checking are free. The team can change only the fee and that split.",
  ];
  return (
    <Section id="contracts" index="05" title="Contracts & guarantees">
      <div className="grid gap-5 lg:grid-cols-2">
        <ul className="space-y-2 text-[13.5px] leading-relaxed text-soft">
          {rules.map((r) => (
            <li key={r} className="flex gap-2.5">
              <span className="num text-gold">›</span>
              {r}
            </li>
          ))}
        </ul>
        <div className="divide-y divide-line self-start border border-line">
          {rows.map(([label, addr]) => (
            <div key={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5">
              <span className="text-[13px] text-soft">{label}</span>
              {addr ? (
                <a href={explorerAddress(addr)} target="_blank" rel="noreferrer" className="num break-all text-[11.5px] text-sea hover:underline">
                  {addr} ↗
                </a>
              ) : (
                <span className="num text-[11.5px] text-dim">at launch</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
