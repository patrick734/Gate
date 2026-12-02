import { isAddress, zeroAddress, type Address } from "viem";
import { IS_LIVE, SITE } from "@/config/site";
import { gateAbi } from "@/lib/abis";
import { publicClient } from "@/lib/chain";
import { codeHash, toGate } from "@/lib/gates";

export const dynamic = "force-dynamic";

const headers = (cache: boolean) => ({
  "content-type": "application/json",
  "access-control-allow-origin": "*",
  "cache-control": cache ? `public, s-maxage=${SITE.apiCacheSeconds}, stale-while-revalidate=${SITE.apiCacheSeconds}` : "no-store",
});
const fail = (status: number, error: string) => new Response(JSON.stringify({ error }), { status, headers: headers(false) });

/**
 * Pass check for bots and apps that would rather not talk to the chain.
 *   GET /api/pass?gate=3&wallet=0x…    or    GET /api/pass?gate=3&code=GATE-7F3K-92QD
 * Answers { pass, wallet, amount, lockedFor, gate: {…} }; amounts are strings in the coin's smallest unit.
 */
export async function GET(req: Request) {
  if (!IS_LIVE) return fail(503, "Gate isn't deployed yet.");
  const q = new URL(req.url).searchParams;
  const gateParam = q.get("gate") ?? "";
  if (!/^\d{1,12}$/.test(gateParam)) return fail(400, "Pass ?gate=<gate number>.");
  const id = BigInt(gateParam);
  const pc = publicClient();
  const address = SITE.addresses.gate as Address;
  const count = (await pc.readContract({ address, abi: gateAbi, functionName: "gateCount" })) as bigint;
  if (id >= count) return fail(404, `There's no gate #${id}.`);

  let wallet: Address;
  let code: `0x${string}` | undefined;
  const w = q.get("wallet");
  const c = q.get("code");
  if (w) {
    if (!isAddress(w)) return fail(400, "wallet must be a 0x address.");
    wallet = w;
  } else if (c) {
    code = codeHash(c);
    wallet = (await pc.readContract({ address, abi: gateAbi, functionName: "walletOf", args: [code] })) as Address;
  } else {
    return fail(400, "Pass &wallet=0x… or &code=<link code>.");
  }

  const g = toGate(id, await pc.readContract({ address, abi: gateAbi, functionName: "getGate", args: [id] }));
  const linked = wallet !== zeroAddress;
  const [pass, amount, lockedFor] = linked
    ? ((await pc.readContract({ address, abi: gateAbi, functionName: "passOf", args: [id, wallet] })) as readonly [boolean, bigint, bigint])
    : ([false, 0n, 0n] as const);
  return new Response(
    JSON.stringify({
      pass,
      wallet: linked ? wallet : null,
      ...(code ? { code, linked } : {}),
      amount: amount.toString(),
      lockedFor: Number(lockedFor),
      gate: {
        id: Number(id),
        name: g.name,
        coin: g.coin,
        kind: g.kind === 0 ? "hold" : "lock",
        minAmount: g.minAmount.toString(),
        minAge: g.minAge,
        official: g.official,
      },
      checkedAt: Math.floor(Date.now() / 1000),
    }),
    { status: 200, headers: headers(true) },
  );
}
