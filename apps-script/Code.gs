/**
 * Operación Invierno — Lab de Rendimiento
 * Google Apps Script 2-way Web App for "David-Laboratorio-Datos"
 *
 * Tabs used:
 *  - Peso_Medidas   : [Fecha, Nota, Peso_kg, Delta, Pct, Cintura_cm, Pecho_cm, Brazo_cm, Muslo_cm]
 *  - Cardio_Boxeo   : [Fecha, Nota, Tipo, Duracion, Watts, FC_1M, FC_2M, Deriva_pct, HRR_60s, Boxeo_Picos, Boxeo_Post60s]
 *  - Fuerza_Control : [Fecha, Nota, Peso_Corp, Ejercicio, Carga_kg, Reps_RIR1, Reps_Izq, Reps_Der, Est_1RM]
 *  - Challenges     : [Nombre, Objetivo, Inicio, Fin, Estado]
 *
 * Deployment:
 *  1. Open your Google Sheet -> Extensions -> Apps Script
 *  2. Paste this file into Code.gs and save
 *  3. Click Deploy -> New deployment -> Web app
 *     - Execute as: Me
 *     - Who has access: Anyone
 *  4. Copy the Web App URL and paste it in the website's "Lab & HUD" tab.
 */

// Optional: set a passphrase here if you want to require a token from the web app.
// Leave empty ("") for no token check.
const SECRET_TOKEN = "";

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function isAuthorized(token) {
  if (!SECRET_TOKEN) return true;
  return token === SECRET_TOKEN;
}

function getOrCreateSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    if (headers && headers.length) {
      sheet.appendRow(headers);
    }
  }
  return sheet;
}

function readTabRows(ss, name) {
  const sheet = ss.getSheetByName(name);
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];
  // Skip header row (row 1); format Dates as dd/MM/yyyy strings for clean JSON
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
 * GET: returns all 4 tabs as JSON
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
      const sheet = getOrCreateSheet(ss, "Peso_Medidas", [
        "Fecha", "Nota", "Peso_kg", "Delta", "Pct", "Cintura_cm", "Pecho_cm", "Brazo_cm", "Muslo_cm"
      ]);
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
      const sheet = getOrCreateSheet(ss, "Fuerza_Control", [
        "Fecha", "Nota", "Peso_Corp", "Ejercicio", "Carga_kg", "Reps_RIR1", "Reps_Izq", "Reps_Der", "Est_1RM"
      ]);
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
      const sheet = getOrCreateSheet(ss, "Cardio_Boxeo", [
        "Fecha", "Nota", "Tipo", "Duracion", "Watts", "FC_1M", "FC_2M", "Deriva_pct", "HRR_60s", "Boxeo_Picos", "Boxeo_Post60s"
      ]);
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
      const sheet = getOrCreateSheet(ss, "Challenges", [
        "Nombre", "Objetivo", "Inicio", "Fin", "Estado"
      ]);
      sheet.appendRow([
        d.title || "",
        d.goal || "",
        d.start || "",
        d.end || "",
        d.status || "pending"
      ]);
      return jsonResponse({ ok: true, action: action });
    }

    if (action === "updateChallengeStatus") {
      const sheet = ss.getSheetByName("Challenges");
      if (!sheet) return jsonResponse({ ok: false, error: "Challenges tab not found" });
      const lastRow = sheet.getLastRow();
      if (lastRow < 2) return jsonResponse({ ok: false, error: "No challenges in sheet" });
      const titles = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (let i = 0; i < titles.length; i++) {
        if (String(titles[i][0]).trim() === String(d.title).trim()) {
          sheet.getRange(i + 2, 5).setValue(d.status);
          return jsonResponse({ ok: true, action: action });
        }
      }
      return jsonResponse({ ok: false, error: "Challenge not found" });
    }

    return jsonResponse({ ok: false, error: "Unknown action: " + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
