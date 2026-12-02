/**
 * Every setting for the Gate site lives here. Until Gate's address is set, the site shows its pre-launch state.
 */

export const SITE = {
  brand: {
    name: "Gate",
    ticker: "GATE",
    tagline: "Holder passes for any Montra coin on Elysium. Create a gate, and Discord or Telegram bots, sites and contracts can check who has a pass.",
  },

  /** On-chain addresses on Elysium mainnet (chain 99901). Empty = not deployed yet. */
  addresses: {
    gate: "0x3FeF9BA3fdBE56DbF2667C17BE384aD8058A8112" as `0x${string}` | "",
    feeVault: "0xB172ff200aFc23ABbfe3472987FB7b2Ea32c3764" as `0x${string}` | "",
    /** The $GATE token, once launched on Montra. */
    token: "0x4139901d7c8de2567e69e9516689c23ff726b71f" as `0x${string}` | "",
  },
  /** Block Gate was deployed at. */
  deployBlock: 15602368,

  /** ElyNames on Elysium, for showing names next to wallets. */
  elyNames: {
    resolver: "0xa4E247B5ACE7c8dCD0215018B296e6FBE2AD0B25" as `0x${string}`,
    reverse: "0xCa82F7456C08E7412F5F861D1eBA488428D9f283" as `0x${string}`,
  },

  /** How ipfs:// links (coin metadata and images) are fetched. */
  ipfsGateway: "https://ipfs.io/ipfs/",
  /** Quick picks for a gate's minimum, as a share of the coin's supply (percent). */
  minShares: [0.01, 0.05, 0.1, 0.5],
  /** Quick picks for how long a Lock gate's lock must be held, in days. */
  minAgeDays: [0, 1, 7, 30],
  /** How many of the newest gates the home page lists. */
  gatesShown: 40,
  /** How long the pass API lets caches keep an answer, in seconds. */
  apiCacheSeconds: 15,

  links: {
    /** The site's own address: share cards, the pass API examples and links on X use it. NEXT_PUBLIC_SITE_URL overrides it. */
    site: process.env.NEXT_PUBLIC_SITE_URL || "https://gate.example",
    montraTrade: "https://montramarkets.xyz",
    x: "",
    telegram: "",
  },
} as const;

/** Elysium mainnet (Kinetiq's Hyperliquid L2). */
export const ELYSIUM = {
  id: 99901,
  name: "Elysium",
  rpc: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11" as `0x${string}`,
} as const;

/** Live once Gate's address is set. */
export const IS_LIVE = Boolean(SITE.addresses.gate);
