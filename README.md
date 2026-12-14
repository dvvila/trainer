# Operación Invierno — Lab de Rendimiento

Static performance dashboard hosted on GitHub Pages with **2-way Google Sheets sync** via Google Apps Script.

- **Live site:** https://dvvila.github.io/trainer/

## Connect Your Google Sheet (2-way Read + Write)

Your Google Sheet can stay **private**. You can edit rows directly in Google Sheets or log new entries straight from the web app.

1. Open your Google Sheet (`David-Laboratorio-Datos` or a brand-new blank sheet).
2. Go to **Extensions → Apps Script**.
3. Replace the default editor contents with [`apps-script/Code.gs`](apps-script/Code.gs) and save (`Ctrl+S` / `Cmd+S`).
   - *(Optional)* Set `SECRET_TOKEN = "your-passphrase"` at the top of `Code.gs` if you want to require a token.
4. Select **`setupDefaults`** in the function dropdown and click **Run**.
   - This safely creates all 5 tabs (`Config`, `Challenges`, `Peso_Medidas`, `Cardio_Boxeo`, `Fuerza_Control`) with headers and default seed rows if empty—never overwriting existing data.
5. Click **Deploy → New deployment**:
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
6. Copy the Web App URL (`https://script.google.com/macros/s/.../exec`).
7. Open https://dvvila.github.io/trainer/ → **Lab & HUD** tab → paste the URL into **URL de Google Apps Script** and click **Guardar Config y Sincronizar**.

> If you already deployed an earlier version of `Code.gs`, go to **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy** so the updated script goes live on the same URL.

## Sheet Tabs & Columns (auto-created by `setupDefaults`)

| Tab | Columns | Purpose |
| :--- | :--- | :--- |
| `Config` | `Key`, `Value`, `Nota` | Global settings: `max_hr_bpm`, `ref_weight_kg`, `ref_weight_date`, `default_waist_target_cm` |
| `Challenges` | `Campaña`, `Nombre`, `Objetivo`, `Inicio`, `Fin`, `Estado`, `Meta_Peso_kg`, `Meta_Cintura_cm` | Drives active campaign title, KPI targets, waist goal, and the weight chart's dashed target milestones |
| `Peso_Medidas` | `Fecha`, `Nota`, `Peso_kg`, `Delta`, `Pct`, `Cintura_cm`, `Pecho_cm`, `Brazo_cm`, `Muslo_cm` | Body weight history & circumference measurements |
| `Cardio_Boxeo` | `Fecha`, `Nota`, `Tipo`, `Duracion`, `Watts`, `FC_1M`, `FC_2M`, `Deriva_pct`, `HRR_60s`, `Boxeo_Picos`, `Boxeo_Post60s` | 45-min Polar drift/HRR & Boxing 3×2 min HR recovery |
| `Fuerza_Control` | `Fecha`, `Nota`, `Peso_Corp`, `Ejercicio`, `Carga_kg`, `Reps_RIR1`, `Reps_Izq`, `Reps_Der`, `Est_1RM` | Control lifts & estimated 1RM (RIR 1) |
