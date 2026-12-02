import { Contracts } from "@/components/contracts";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { CheckSection, LatestGates, LinkSection, Mine } from "@/components/home-boxes";
import { Lookup } from "@/components/lookup";

export default function Home() {
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-4 px-4 pb-16 sm:px-6">
        <div className="py-8 sm:py-12">
          <span className="label !text-sea">Holder passes on Elysium mainnet</span>
          <h1 className="mt-3 max-w-[900px] text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[48px]">
            Holders only. <span className="text-gold">Checked on-chain.</span>
          </h1>
          <p className="mt-4 max-w-[720px] text-[15px] leading-relaxed text-soft">
            Create a gate for any coin launched on Montra: hold at least this much, or lock it here for this long. Discord and Telegram bots, sites and contracts can then check who
            has a pass with one call. Holders link their accounts with a one-time code, and nobody has to trust a screenshot.
          </p>
        </div>
        <Lookup />
        <LinkSection index="02" />
        <CheckSection index="03" />
        <LatestGates index="04" />
        <Mine index="05" />
        <Contracts />
      </main>
      <Footer />
    </div>
  );
}
