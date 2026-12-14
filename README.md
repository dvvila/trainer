# Operación Invierno — Lab de Rendimiento

Static performance dashboard hosted on GitHub Pages with **2-way Google Sheets sync** via Google Apps Script.

- **Live site:** https://dvvila.github.io/trainer/

## Connect Your Google Sheet (2-way Read + Write)

Your Google Sheet (**David-Laboratorio-Datos**) can stay **private**. You can edit rows directly in Google Sheets or log new entries straight from the web app.

1. Open your Google Sheet (`David-Laboratorio-Datos`).
2. Go to **Extensions → Apps Script**.
3. Replace the default editor contents with [`apps-script/Code.gs`](apps-script/Code.gs) and save (`Ctrl+S` / `Cmd+S`).
   - *(Optional)* Set `SECRET_TOKEN = "your-passphrase"` at the top of `Code.gs` if you want to require a token.
4. Click **Deploy → New deployment**.
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Click **Deploy**, authorize the script for your spreadsheet, and copy the resulting Web App URL (`https://script.google.com/macros/s/.../exec`).
6. Open https://dvvila.github.io/trainer/ → **Lab & HUD** tab → paste the URL into **URL de Google Apps Script** and click **Guardar Config y Sincronizar**.

From then on, the site automatically syncs on load, caches the latest snapshot locally, and writes any new weight, strength, cardio/boxing, or challenge entries directly to your spreadsheet.

## Expected Tabs & Columns

| Tab | Columns (A → K) |
| :--- | :--- |
| `Peso_Medidas` | `Fecha`, `Nota`, `Peso_kg`, `Delta`, `Pct`, `Cintura_cm`, `Pecho_cm`, `Brazo_cm`, `Muslo_cm` |
| `Cardio_Boxeo` | `Fecha`, `Nota`, `Tipo`, `Duracion`, `Watts`, `FC_1M`, `FC_2M`, `Deriva_pct`, `HRR_60s`, `Boxeo_Picos`, `Boxeo_Post60s` |
| `Fuerza_Control` | `Fecha`, `Nota`, `Peso_Corp`, `Ejercicio`, `Carga_kg`, `Reps_RIR1`, `Reps_Izq`, `Reps_Der`, `Est_1RM` |
| `Challenges` | `Nombre`, `Objetivo`, `Inicio`, `Fin`, `Estado` (`pending` / `active` / `done`) |
