# Preflop Range Source & Rake Profiles (Phase 1 Status)

> **Status: OPEN BLOCKER FOR PRODUCTION PREFLOP DATA**
> Production 6-max and 9-max preflop charts require a legally cleared source (own solves or written redistribution permission) before shipping. All JSON charts currently in `app/src/data/preflop/` are marked `"isDevPlaceholder": true` and exist solely to validate the schema, build pipeline, and UI.

## Planned Rake Profiles

| Format | Environment | Rake Profile (Target) | Notes |
| --- | --- | --- | --- |
| 6-Max (100bb) | Online low-stakes cash | 5% rake, 3bb cap (e.g., NL50–NL100 online baseline) | State exact assumption in app header/method page once final ranges are cleared |
| 9-Max (100bb) | Live low-stakes cash | 10% rake, $5–$6 cap (~2.5bb–3bb at $1/$2 or $1/$3) | Reused post-LJ spots labeled as approximations due to early-seat card removal |

## 9-Max Seat Mapping Standard

Open GTO uses the full 9-seat ring for 9-Max:

1. `UTG` (early — distinct tint)
2. `UTG+1` (early — distinct tint)
3. `UTG+2` (early — distinct tint)
4. `LJ` — labeled **`LJ (UTG in 6-max)`**
5. `HJ`
6. `CO`
7. `BTN`
8. `SB`
9. `BB`

One-line table note shown in UI: **"6-max UTG = 9-max LJ"**
