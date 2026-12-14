/**
 * Operación Invierno — Lab de Rendimiento
 * Google Apps Script 2-way Web App for "David-Laboratorio-Datos"
 *
 * Tabs managed:
 *  - Config         : [Key, Value, Nota]
 *  - Challenges     : [Campaña, Nombre, Objetivo, Inicio, Fin, Estado, Meta_Peso_kg, Meta_Cintura_cm]
 *  - Peso_Medidas   : [Fecha, Nota, Peso_kg, Delta, Pct, Cintura_cm, Pecho_cm, Brazo_cm, Muslo_cm]
 *  - Cardio_Boxeo   : [Fecha, Nota, Tipo, Duracion, Watts, FC_1M, FC_2M, Deriva_pct, HRR_60s, Boxeo_Picos, Boxeo_Post60s]
 *  - Fuerza_Control : [Fecha, Nota, Peso_Corp, Ejercicio, Carga_kg, Reps_RIR1, Reps_Izq, Reps_Der, Est_1RM]
 *
 * Setup:
 *  1. Open your Google Sheet -> Extensions -> Apps Script
 *  2. Paste this file into Code.gs and save
 *  3. Select "setupDefaults" in the function dropdown and click Run (creates any missing tabs & headers safely)
 *  4. Click Deploy -> New deployment -> Web app
 *     - Execute as: Me
 *     - Who has access: Anyone
 *  5. Copy the Web App URL and paste it in the website's "Lab & HUD" tab.
 */

// Optional: set a passphrase here if you want to require a token from the web app.
// Leave empty ("") for no token check.
const SECRET_TOKEN = "";

const SCHEMAS = {
  Config: {
    headers: ["Key", "Value", "Nota"],
    seedRows: [
      ["max_hr_bpm", 190, "FC máxima estimada para índice de boxeo"],
      ["ref_weight_kg", 79.8, "Peso de referencia para delta KPI (vacío = primer registro)"],
      ["ref_weight_date", "27/11", "Etiqueta fecha del peso de referencia"],
      ["default_waist_target_cm", 90, "Meta de cintura por defecto (cm)"]
    ]
  },
  Challenges: {
    headers: ["Campaña", "Nombre", "Objetivo", "Inicio", "Fin", "Estado", "Meta_Peso_kg", "Meta_Cintura_cm"],
    seedRows: [
      ["CH-01 Operación Invierno", "Checkpoint 1: Línea Base Completa", "Peso + Perímetros + Polar + Fuerza", "14/12/2026", "16/12/2026", "active", "", ""],
      ["CH-01 Operación Invierno", "Tramo 2: Navidades en España", "3 sesiones fuerza/sem, 10k pasos y plato limpio", "18/12/2026", "10/01/2027", "pending", 80.0, ""],
      ["CH-01 Operación Invierno", "Checkpoint 3: Evaluación Final", "Batir marcas de diciembre en todas las pruebas", "15/01/2027", "20/01/2027", "pending", 77.0, 90]
    ]
  },
  Peso_Medidas: {
    headers: ["Fecha", "Nota", "Peso_kg", "Delta", "Pct", "Cintura_cm", "Pecho_cm", "Brazo_cm", "Muslo_cm"],
    seedRows: [
      ["06/11/2026", "Inicio", 81.8, "", "", "", "", "", ""],
      ["27/11/2026", "Bloque", 79.8, "", "", "", "", "", ""],
      ["14/12/2026", "Línea Base", 82.5, "", "", 95.0, 101.0, 37.0, 56.0]
    ]
  },
  Cardio_Boxeo: {
    headers: ["Fecha", "Nota", "Tipo", "Duracion", "Watts", "FC_1M", "FC_2M", "Deriva_pct", "HRR_60s", "Boxeo_Picos", "Boxeo_Post60s"],
    seedRows: []
  },
  Fuerza_Control: {
    headers: ["Fecha", "Nota", "Peso_Corp", "Ejercicio", "Carga_kg", "Reps_RIR1", "Reps_Izq", "Reps_Der", "Est_1RM"],
    seedRows: []
  }
};

/**
 * Run once from Apps Script editor to create all 5 tabs with headers and initial rows.
 * Safe to re-run: never overwrites existing data in any tab.
 */
function setupDefaults() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SCHEMAS).forEach(tabName => {
    const def = SCHEMAS[tabName];
    let sheet = ss.getSheetByName(tabName);
    if (!sheet) {
      sheet = ss.insertSheet(tabName);
    }
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(def.headers);
      sheet.getRange(1, 1, 1, def.headers.length).setFontWeight("bold");
      sheet.setFrozenRows(1);
    }
    if (sheet.getLastRow() === 1 && def.seedRows.length) {
      sheet.getRange(2, 1, def.seedRows.length, def.headers.length).setValues(def.seedRows);
    }
  });
  return "setupDefaults completed for: " + Object.keys(SCHEMAS).join(", ");
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function isAuthorized(token) {
  if (!SECRET_TOKEN) return true;
  return token === SECRET_TOKEN;
}

function getOrCreateSheet(ss, name) {
  let sheet = ss.getSheetByName(name);
  const def = SCHEMAS[name];
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0 && def && def.headers.length) {
    sheet.appendRow(def.headers);
    sheet.getRange(1, 1, 1, def.headers.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readTabRows(ss, name) {
  const sheet = ss.getSheetByName(name);
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  return values.map(row =>
    row.map(cell => {
      if (cell instanceof Date) {
        return Utilities.formatDate(cell, ss.getSpreadsheetTimeZone(), "dd/MM/yyyy");
      }
      return cell === "" ? null : cell;
    })
  );
}

/**
 * GET: returns all 5 tabs as JSON
 */
function doGet(e) {
  try {
    const token = (e && e.parameter && e.parameter.token) ? e.parameter.token : "";
    if (!isAuthorized(token)) {
      return jsonResponse({ ok: false, error: "Unauthorized: invalid token" });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    return jsonResponse({
      ok: true,
      updatedAt: new Date().toISOString(),
      tabs: {
        Config: readTabRows(ss, "Config"),
        Peso_Medidas: readTabRows(ss, "Peso_Medidas"),
        Cardio_Boxeo: readTabRows(ss, "Cardio_Boxeo"),
        Fuerza_Control: readTabRows(ss, "Fuerza_Control"),
        Challenges: readTabRows(ss, "Challenges")
      }
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

/**
 * POST: appends or updates rows in the spreadsheet.
 * Expects text/plain JSON body: { action, data, token? }
 */
function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    const body = JSON.parse(raw);

    if (!isAuthorized(body.token || "")) {
      return jsonResponse({ ok: false, error: "Unauthorized: invalid token" });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const action = body.action;
    const d = body.data || {};
    const today = d.date || Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), "dd/MM/yyyy");

    if (action === "addWeight") {
      const sheet = getOrCreateSheet(ss, "Peso_Medidas");
      sheet.appendRow([
        today,
        d.note || "Registro Web",
        d.weight !== null && d.weight !== undefined ? Number(d.weight) : "",
        "",
        "",
        d.waist ? Number(d.waist) : "",
        d.chest ? Number(d.chest) : "",
        d.arm ? Number(d.arm) : "",
        d.thigh ? Number(d.thigh) : ""
      ]);
      return jsonResponse({ ok: true, action: action });
    }

    if (action === "addStrength") {
      const sheet = getOrCreateSheet(ss, "Fuerza_Control");
      const kg = Number(d.kg);
      const reps = Number(d.reps);
      const est1RM = d.est1RM ? Number(d.est1RM) : Number((kg * (1 + (reps + 1) / 30)).toFixed(1));
      sheet.appendRow([
        today,
        d.note || "Control Web",
        d.bodyweight ? Number(d.bodyweight) : "",
        d.exercise || "",
        kg,
        reps,
        d.leftReps ? Number(d.leftReps) : "",
        d.rightReps ? Number(d.rightReps) : "",
        est1RM
      ]);
      return jsonResponse({ ok: true, action: action, est1RM: est1RM });
    }

    if (action === "addCardio") {
      const sheet = getOrCreateSheet(ss, "Cardio_Boxeo");
      if (d.type === "boxeo") {
        const peaksStr = d.peaksStr || `--/--/${d.boxPeak}`;
        const postStr = d.postStr || `--/--/${d.boxPost}`;
        sheet.appendRow([
          today,
          d.note || "Control Web",
          "Boxeo 3x2 min",
          "3x2 min",
          "",
          "",
          "",
          "",
          "",
          peaksStr,
          postStr
        ]);
      } else {
        sheet.appendRow([
          today,
          d.note || "Control Web",
          "Cardio 45 min Polar",
          "45 min",
          d.watts ? Number(d.watts) : "",
          "",
          "",
          d.driftPct !== null && d.driftPct !== undefined ? Number(d.driftPct) : "",
          d.hrr60s !== null && d.hrr60s !== undefined ? Number(d.hrr60s) : "",
          "",
          ""
        ]);
      }
      return jsonResponse({ ok: true, action: action });
    }

    if (action === "addChallenge") {
      const sheet = getOrCreateSheet(ss, "Challenges");
      sheet.appendRow([
        d.campaign || "Campaña General",
        d.title || "",
        d.goal || "",
        d.start || "",
        d.end || "",
        d.status || "pending",
        d.targetWeight !== null && d.targetWeight !== undefined && d.targetWeight !== "" ? Number(d.targetWeight) : "",
        d.targetWaist !== null && d.targetWaist !== undefined && d.targetWaist !== "" ? Number(d.targetWaist) : ""
      ]);
      return jsonResponse({ ok: true, action: action });
    }

    if (action === "updateChallengeStatus") {
      const sheet = ss.getSheetByName("Challenges");
      if (!sheet) return jsonResponse({ ok: false, error: "Challenges tab not found" });
      const lastRow = sheet.getLastRow();
      if (lastRow < 2) return jsonResponse({ ok: false, error: "No challenges in sheet" });

      // Support both 8-col schema (Col B=Nombre, Col F=Estado) and legacy 5-col schema (Col A=Nombre, Col E=Estado)
      const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).toLowerCase());
      const titleCol = headers.indexOf("nombre") >= 0 ? headers.indexOf("nombre") + 1 : 2;
      const statusCol = headers.indexOf("estado") >= 0 ? headers.indexOf("estado") + 1 : 6;

      const titles = sheet.getRange(2, titleCol, lastRow - 1, 1).getValues();
      for (let i = 0; i < titles.length; i++) {
        if (String(titles[i][0]).trim() === String(d.title).trim()) {
          sheet.getRange(i + 2, statusCol).setValue(d.status);
          return jsonResponse({ ok: true, action: action });
        }
      }
      return jsonResponse({ ok: false, error: "Challenge not found" });
    }

    if (action === "updateConfig") {
      const sheet = getOrCreateSheet(ss, "Config");
      const lastRow = sheet.getLastRow();
      if (lastRow >= 2) {
        const keys = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
        for (let i = 0; i < keys.length; i++) {
          if (String(keys[i][0]).trim() === String(d.key).trim()) {
            sheet.getRange(i + 2, 2).setValue(d.value);
            return jsonResponse({ ok: true, action: action });
          }
        }
      }
      sheet.appendRow([d.key, d.value, d.note || ""]);
      return jsonResponse({ ok: true, action: action });
    }

    return jsonResponse({ ok: false, error: "Unknown action: " + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
