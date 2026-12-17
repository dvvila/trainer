# Athletic Evaluation Engine (V3) — Performance Lab

Objective athletic performance dashboard hosted on GitHub Pages with **2-way Google Sheets sync** via Google Apps Script.

- **Live site:** https://dvvila.github.io/trainer/

## V3 Evaluation Model
- **Pillar 1 — Relative Strength (40%):** Flat Dumbbell Bench Press (`0.45 → 1.38× BW`, 10%), Strict Pull-Ups (`0.65 → 1.65× BW`, 10%), Unilateral Bulgarian Split Squats (`0.25 → 1.05× BW`, weaker-leg scoring & >10% asymmetry -5 pt penalty, 10%), and **Trap Bar Deadlift — High Handles** (`0.85 → 2.15× BW`, dead-stop, 10%). Standardized Epley e1RM (no RIR) with strict **5–10 clean rep** validity gate.
- **Pillar 2 — Conditioning (45%):** 45-min Concept2 BikeErg with 133–142 bpm HR gate & HRR normalization (`1.20 → 2.60 W/kg`, **22%**), 3×2 min AirBike with model multiplier `1.00×` / `1.11×` (`2.20 → 5.15 W/kg`, **18%**), and post-Round 3 HRR-60s with 85% `HR_max` effort gate (`12 → 48 bpm`, **5%**).
- **Pillar 3 — Body Composition (15%):** Fasted Waist-to-Height Ratio (`WHtR`, `0.560 → ≤ 0.455`). Other circumferences are trend-only and unscored.
- **Dynamic `HR_max`:** `max(round(208 - 0.7 * age), confirmed_5s_peak_hr)` (defaults: `age = 32`, `confirmed_5s_peak_hr = 191` bpm → `HR_max = 191` bpm, 85% effort gate `≥ 162` bpm).
- **7-Tier Rank Ladder + Weakest-Link Rule:** Strictly ascending (`Untrained` → `Foundation I` → `Foundation II` → `Athlete I` → `Athlete II` → `Elite I` → `Elite II`), enforcing `min(pillars) >= rank_threshold - 15` from 60.0 pts upward.

## Connect Your Google Sheet (2-way Read + Write)

1. Open your Google Sheet (or a blank sheet) → **Extensions → Apps Script**.
2. Paste [`apps-script/Code.gs`](apps-script/Code.gs) and save.
3. Select **`setupDefaults`** in the function dropdown and click **Run** (safely creates all 5 V3 tabs with headers without overwriting existing data).
4. Click **Deploy → New deployment → Web app** (or **Manage deployments → Edit → New version** if updating an existing deployment):
   - **Execute as:** Me
   - **Who has access:** Anyone
5. Paste the Web App URL in the **Lab & HUD** tab and click **Save Config & Sync**.

## Sheet Tabs & Columns (V3)

| Tab | Columns |
| :--- | :--- |
| `Config` | `Key`, `Value`, `Note` (`age`, `height_cm`, `resting_hr`, `confirmed_5s_peak_hr`, `ref_weight_kg`, `ref_weight_date`, `default_waist_target_cm`) |
| `Challenges` | `Step_ID`, `Campaign`, `Name`, `Step_Type` (`info`, `weight`, `body`, `strength`, `aerobic`, `anaerobic`, `conditioning`, `full_eval`), `Goal`, `Start`, `End`, `Status`, `Target_Weight_kg`, `Target_Waist_cm`, `Targets_JSON` |
| `Peso_Medidas` | `Date`, `Note`, `Bodyweight_kg`, `Delta`, `Pct`, `Waist_cm`, `Chest_cm`, `Arm_cm`, `Thigh_cm`, `Step_ID`, `Updated_At` |
| `Fuerza_Control` | `Date`, `Note`, `Bodyweight_kg`, `Lift`, `Load_kg`, `Clean_Reps`, `Reps_Left`, `Reps_Right`, `e1RM_kg`, `Meta_JSON`, `Step_ID`, `Updated_At` |
| `Conditioning` | `Date`, `Note`, `Protocol`, `Model`, `Watts_1`, `Watts_2`, `Watts_3`, `Avg_HR`, `HR_First_Half`, `HR_Second_Half`, `Peak_HR_R3`, `HR_After_60s`, `Step_ID`, `Bodyweight_kg`, `Updated_At` |

## Running Unit Tests

```bash
node --test tests/engine.test.mjs
```
