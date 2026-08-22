// Single source of truth for the 4 published articles' SEO metadata
// (title/description/canonical), consumed by their page components today
// and intended for a future build-time prerender step (Critical #5,
// Finding 1, Phase 2) without duplicating these values a second time.
//
// This is deliberately NOT merged into articleTrust.ts: articleTrust.ts is
// a trust/verification record (reviewer, dates, official source links) for
// the admin editorial workflow, not a general SEO database. Keeping this
// separate preserves that distinction.
//
// `title` is intentionally omitted for 'layer-2-airdrops-2026': that
// article's title is sourced from articleTrust.ts's DB-backed
// ArticleTrustProfile.title (admin-editable via AdminPage), which is
// already its authoritative owner. Duplicating it here as a static string
// would create a second copy that could silently drift from an admin edit.

export type ArticleSeoKey =
  | 'verify-crypto-airdrops-safely-2026'
  | 'best-ai-airdrop-scanner-tools'
  | 'crypto-airdrop-scam-detection-guide'
  | 'layer-2-airdrops-2026';

export type ArticleSeoRecord = {
  articleKey: ArticleSeoKey;
  title?: string;
  description: string;
  canonical: string;
};

export const ARTICLE_SEO: Record<ArticleSeoKey, ArticleSeoRecord> = {
  'verify-crypto-airdrops-safely-2026': {
    articleKey: 'verify-crypto-airdrops-safely-2026',
    title: 'How to Verify Crypto Airdrops Safely in 2026 | AirdropGuard',
    description:
      'Learn how to verify crypto airdrops safely in 2026 with a practical checklist, wallet safety rules, scam checks, and trusted research steps.',
    canonical: 'https://airdropguard.com/articles/how-to-verify-crypto-airdrops-safely-2026',
  },
  'best-ai-airdrop-scanner-tools': {
    articleKey: 'best-ai-airdrop-scanner-tools',
    title: 'Best AI Airdrop Scanner Tools | AirdropGuard',
    description:
      'Discover how to evaluate the best AI airdrop scanner tools with practical criteria for signal quality, scam detection, and wallet safety.',
    canonical: 'https://airdropguard.com/articles/best-ai-airdrop-scanner-tools',
  },
  'crypto-airdrop-scam-detection-guide': {
    articleKey: 'crypto-airdrop-scam-detection-guide',
    title: 'Crypto Airdrop Scam Detection Guide | AirdropGuard',
    description:
      'Learn how to detect crypto airdrop scams with practical checks, wallet safety warnings, and a beginner-friendly risk workflow.',
    canonical: 'https://airdropguard.com/articles/crypto-airdrop-scam-detection-guide',
  },
  'layer-2-airdrops-2026': {
    articleKey: 'layer-2-airdrops-2026',
    description:
      'Security-first strategy guide for Ethereum Layer 2 airdrops in 2026, with transparent verification and review provenance.',
    canonical: 'https://airdropguard.com/articles/layer-2-airdrops-2026',
  },
};

export function getArticleSeo(articleKey: ArticleSeoKey): ArticleSeoRecord {
  return ARTICLE_SEO[articleKey];
}
