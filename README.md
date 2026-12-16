# Athletic Evaluation Engine (V2) — Performance Lab

Objective athletic performance dashboard hosted on GitHub Pages with **2-way Google Sheets sync** via Google Apps Script.

- **Live site:** https://dvvila.github.io/trainer/

## V2 Evaluation Model
- **Pillar 1 — Relative Strength (40%):** Flat Dumbbell Bench Press (10%), Strict Pull-Ups (10%), Unilateral Bulgarian Split Squats with weaker-leg scoring & >10% asymmetry penalty (10%), and Bilateral RDL Dumbbell/Trap Bar (10%). Standardized Epley e1RM (no RIR) with strict **5–10 clean rep** validity gate.
- **Pillar 2 — Conditioning (45%):** 45-min Concept2 BikeErg with 133–142 bpm HR gate & HRR normalization (20%), 3×2 min AirBike with model multiplier `1.00×` / `1.11×` (15%), and post-Round 3 HRR-60s with 85% `HR_max` effort gate (10%).
- **Pillar 3 — Body Composition (15%):** Fasted Waist-to-Height Ratio (`WHtR`, 0.560 → ≤ 0.455). Other circumferences are trend-only and unscored.
- **7-Tier Rank Ladder + Weakest-Link Rule:** `Untrained` → `Foundation I` → `Foundation II` → `Athlete I` → `Athlete II` → `Elite I` → `Elite II`, enforcing `min(pillars) >= rank_threshold - 15` from 60.0 pts upward.

## Connect Your Google Sheet (2-way Read + Write)

1. Open your Google Sheet (or a blank sheet) → **Extensions → Apps Script**.
2. Paste [`apps-script/Code.gs`](apps-script/Code.gs) and save.
3. Select **`setupDefaults`** in the function dropdown and click **Run** (safely creates all 5 V2 tabs with headers without overwriting existing data).
4. Click **Deploy → New deployment → Web app** (or **Manage deployments → Edit → New version** if updating an existing deployment):
   - **Execute as:** Me
   - **Who has access:** Anyone
5. Paste the Web App URL in the **Lab & HUD** tab and click **Save Config & Sync**.

## Sheet Tabs & Columns (V2)

| Tab | Columns |
| :--- | :--- |
| `Config` | `Key`, `Value`, `Note` (`age`, `height_cm`, `resting_hr`, `sustained_5s_peak_hr`, `ref_weight_kg`, `ref_weight_date`, `default_waist_target_cm`) |
| `Challenges` | `Step_ID`, `Campaign`, `Name`, `Step_Type` (`info`, `weight`, `body`, `strength`, `aerobic`, `anaerobic`, `conditioning`, `full_eval`), `Goal`, `Start`, `End`, `Status`, `Target_Weight_kg`, `Target_Waist_cm`, `Targets_JSON` |
| `Peso_Medidas` | `Date`, `Note`, `Bodyweight_kg`, `Delta`, `Pct`, `Waist_cm`, `Chest_cm`, `Arm_cm`, `Thigh_cm`, `Step_ID`, `Updated_At` |
| `Fuerza_Control` | `Date`, `Note`, `Bodyweight_kg`, `Lift`, `Load_kg`, `Clean_Reps`, `Reps_Left`, `Reps_Right`, `e1RM_kg`, `Meta_JSON`, `Step_ID`, `Updated_At` |
| `Conditioning` | `Date`, `Note`, `Protocol`, `Model`, `Watts_1`, `Watts_2`, `Watts_3`, `Avg_HR`, `HR_First_Half`, `HR_Second_Half`, `Peak_HR_R3`, `HR_After_60s`, `Step_ID`, `Bodyweight_kg`, `Updated_At` |
