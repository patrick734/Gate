import type { Metadata } from "next";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";

export const metadata: Metadata = { title: `Docs · ${SITE.brand.name}` };

function A({ address }: { address?: string }) {
  if (!address) return <span className="num text-[12px] text-dim">at launch</span>;
  return (
    <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="num break-all text-[12px] text-sea hover:underline">
      {address} ↗
    </a>
  );
}

export default function Docs() {
  const t = SITE.brand.ticker;
  const sections: DocSection[] = [
    {
      id: "what",
      title: "What Gate does",
      body: (
        <p>
          Gate lets anyone set a holder rule for any coin launched on Montra on Elysium (chain {ELYSIUM.id}), and lets bots, sites and contracts check who meets it. Each rule is a
          numbered gate; passes are read live from the chain, so they appear and disappear with the holder&apos;s tokens.
        </p>
      ),
    },
    {
      id: "kinds",
      title: "Hold and Lock gates",
      body: (
        <Bullets
          items={[
            <>
              <b>Hold</b>: a pass while the wallet holds the minimum (its balance plus anything it has locked here). Simple, but a balance can be borrowed for a moment.
            </>,
            <>
              <b>Lock</b>: a pass while the wallet has the minimum locked here, for at least the time the gate sets. Locked tokens can&apos;t be in two wallets at once, and the
              time can&apos;t be faked.
            </>,
            <>Locks are per coin and count for every Lock gate on it. Adding more moves your lock&apos;s start forward in proportion. Unlock any time; the pass goes with it.</>,
          ]}
        />
      ),
    },
    {
      id: "bots",
      title: "Building a bot",
      body: (
        <Bullets
          items={[
            <>
              Give each user a random one-time code (say <span className="num">GATE-7F3K-92QD</span>) and remember which account it&apos;s for. They paste it on this site&apos;s
              home page and confirm; on-chain that stores <span className="num">keccak256(code)</span> against their wallet.
            </>,
            <>
              Then check with one HTTPS call: <span className="num">GET {SITE.links.site}/api/pass?gate=ID&amp;code=CODE</span> (or <span className="num">&amp;wallet=0x…</span>).
              It answers <span className="num">{"{ pass, wallet, amount, lockedFor, gate }"}</span>; amounts are strings in the coin&apos;s smallest unit.
            </>,
            <>
              Or call the contract directly with <span className="num">hasPassByCode(gate, keccak256(code))</span>, <span className="num">hasPass(gate, wallet)</span>,{" "}
              <span className="num">hasPasses(gate, wallets)</span> or <span className="num">passOf(gate, wallet)</span>. Re-check on a schedule: passes change when balances do.
            </>,
          ]}
        />
      ),
    },
    {
      id: "token",
      title: `Fees and $${t}`,
      body: (
        <p>
          Creating a gate costs 0.02 HYPE at launch (never more than 1). Half goes to the coin&apos;s creator, who can claim it any time; the rest goes to the fee vault, which
          sends it only to the treasury. Locking, linking and checking are free. ${t} is Gate&apos;s token on Montra.
        </p>
      ),
    },
    {
      id: "contracts",
      title: "Contracts & addresses",
      body: (
        <div className="space-y-2">
          {[
            ["Gate", SITE.addresses.gate],
            ["Fee vault", SITE.addresses.feeVault],
            [`$${t} token`, SITE.addresses.token],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <span className="text-text">{k}</span>
              <A address={v || undefined} />
            </div>
          ))}
        </div>
      ),
    },
    {
      id: "devs",
      title: "Contract reference",
      body: (
        <p>
          <span className="num">createGate(coin, kind, minAmount, minAge, name)</span> (send <span className="num">createFee</span>; kind 0 = Hold, 1 = Lock),{" "}
          <span className="num">updateGate</span>, <span className="num">transferGate</span>, <span className="num">lock(coin, amount)</span>,{" "}
          <span className="num">unlock(coin, amount)</span>, <span className="num">link(codeHash)</span>, <span className="num">unlink</span>. Reads:{" "}
          <span className="num">gateCount</span>, <span className="num">getGate</span>, <span className="num">getGates</span>, <span className="num">gatesForCoin</span>,{" "}
          <span className="num">gatesOf</span>, <span className="num">lockOf</span>, <span className="num">walletOf(codeHash)</span>. Events:{" "}
          <span className="num">GateCreated</span>, <span className="num">Locked</span>, <span className="num">Unlocked</span>, <span className="num">Linked</span>.
        </p>
      ),
    },
  ];
  return (
    <DocLayout
      label="Docs"
      title={`How ${SITE.brand.name} works`}
      summary={<p>Holder passes for any Montra coin, checked on-chain by bots, sites and contracts.</p>}
      sections={sections}
    />
  );
}
