-- Catalog rows for five more public-domain English translations: a modern one (BSB),
-- the British edition of WEB, a Catholic one (Douay-Rheims), a Jewish one (JPS 1917)
-- and a historic Protestant one (Geneva 1599).
--
-- Their text is loaded separately with scripts/ingest-web-bible.mjs, one run per
-- translation; until then versions_with_content() keeps a row out of it. WEBBE and DRA
-- were already in the catalog without text: their name and notes are corrected to the
-- edition that is loaded. The app reads only the 66-book canon, so deuterocanonical
-- books are not loaded for any translation.
--
-- Idempotent: re-running updates the same rows by abbreviation.

INSERT INTO public.bible_versions (abbreviation, name, language, is_public_domain, license_notes)
VALUES
  ('BSB', 'Berean Standard Bible', 'en', true,
   'Public domain: dedicated to the public domain by its publisher on 30 April 2023 '
   '(berean.bible/terms.htm). Text from ebible.org (engbsb).'),
  ('WEBBE', 'World English Bible, British Edition', 'en', true,
   'Public domain: dedicated to the public domain by its translators. '
   '"World English Bible" is a trademark; the text is shown unchanged. '
   'Text from ebible.org (engwebpb); 66 books.'),
  ('DRA', 'Douay-Rheims 1899 (Catholic)', 'en', true,
   'Public domain: Challoner revision (1749-1752), American edition of 1899. '
   'Psalms follow the Vulgate numbering. Text from ebible.org (engDRA); the seven '
   'deuterocanonical books are not loaded.'),
  ('JPS', 'JPS Tanakh 1917', 'en', true,
   'Public domain: Jewish Publication Society, 1917; the last of its editors died in 1955. '
   'Hebrew Bible only (39 books); verse numbers follow the English Bibles. '
   'Text from ebible.org (engjps).'),
  ('GNV', 'Geneva Bible 1599', 'en', true,
   'Public domain (1599). Original spelling. Text from ebible.org (enggnv).')
ON CONFLICT (abbreviation) DO UPDATE SET
  name = EXCLUDED.name,
  language = EXCLUDED.language,
  is_public_domain = EXCLUDED.is_public_domain,
  license_notes = EXCLUDED.license_notes;
