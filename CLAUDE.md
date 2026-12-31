@AGENTS.md

# Claude-specific rules

## Language

Write everything that goes into the repository in English: code comments, docs, commit messages,
PR text. The upstream maintainer (Specy) does not read Portuguese. Chat replies can follow the
user's language. Locale files (`static/locales/*.json`) are the exception: they are translations.

When you change any `static/locales/<lang>.json`, bump that language in `I18N_VERSIONS`
(`src/lib/i18n/i18nCache.ts`): devices keep each locale in their database and fetch it again only
when its version changes, so without the bump they keep showing the old strings (English for new keys).

## Subagent model policy

NEVER use the `fable` model for subagents/delegated agent work. Use `opus` instead. The only exception is when the user explicitly asks for fable in that specific request.
