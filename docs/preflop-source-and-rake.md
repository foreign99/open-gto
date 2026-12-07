# Preflop Range Source, Rake & Ante Profiles

> **Status: OPEN BLOCKER FOR PRODUCTION PREFLOP DATA**
> Production 6-max and 9-max preflop charts (both Cash and MTT) require a legally cleared source (own solves or written redistribution permission) before shipping. All JSON charts currently in `app/src/data/preflop/` are marked `"isDevPlaceholder": true` and exist solely to validate schema v2, the build gate, and UI flows.

## Planned Rake & Ante Profiles

| Game | Format | Stack | Rake Profile | Ante | Notes |
| --- | --- | --- | --- | --- | --- |
| **Cash** | 6-Max | 100bb | 5% rake, 3bb cap (online low-stakes baseline) | None | Standard online cash ring |
| **Cash** | 9-Max | 100bb | 10% rake, 3bb cap (~$5–$6 at $1/$2–$1/$3 live) | None | Post-LJ spots labeled as approximations |
| **Tournament (MTT ChipEV)** | 6-Max | 40bb, 20bb | 0% rake | 1bb Big Blind Ante | ChipEV baseline only (no ICM bubble adjustment); 20bb includes `allin` shove/reshove frequencies |
| **Tournament (MTT ChipEV)** | 9-Max | 40bb, 20bb | 0% rake | 1bb Big Blind Ante | ChipEV baseline only; 9-seat ring with early-seat tint (`UTG`, `UTG+1`, `UTG+2`) |

## 9-Max Seat Mapping Standard

Open GTO uses the full 9-seat ring for 9-Max in both Cash and Tournament modes:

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
