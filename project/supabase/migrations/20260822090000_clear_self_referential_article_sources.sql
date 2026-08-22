-- Critical #3: the "layer-2-airdrops-2026" article's "Official Sources"
-- panel was seeded (in 20260704113000_add_article_trust_verification_tables.sql)
-- with AirdropGuard's own domain and X account as if they were the article
-- subject's official website/social presence. Self-citation defeats the
-- purpose of that trust panel, which is meant to show independent,
-- external verification sources. This clears only those two fields on the
-- existing row; officialDocsUrl (ethereum.org) is untouched, as it is a
-- genuine external source.
UPDATE public.article_verification_profiles
SET
  official_website_url = NULL,
  official_x_url = NULL
WHERE article_key = 'layer-2-airdrops-2026';
