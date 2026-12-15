/**
 * Athletic Evaluation Engine (V2) — Performance Lab
 * Google Apps Script 2-way Web App
 *
 * Tabs managed:
 *  - Config          : [Key, Value, Note]
 *  - Challenges      : [Campaign, Name, Goal, Start, End, Status, Target_Weight_kg, Target_Waist_cm]
 *  - Peso_Medidas    : [Date, Note, Bodyweight_kg, Delta, Pct, Waist_cm, Chest_cm, Arm_cm, Thigh_cm]
 *  - Fuerza_Control  : [Date, Note, Bodyweight_kg, Lift, Load_kg, Clean_Reps, Reps_Left, Reps_Right, e1RM_kg, Meta_JSON]
 *  - Conditioning    : [Date, Note, Protocol, Model, Watts_1, Watts_2, Watts_3, Avg_HR, HR_First_Half, HR_Second_Half, Peak_HR_R3, HR_After_60s]
 *
 * Setup:
 *  1. Open your Google Sheet -> Extensions -> Apps Script
 *  2. Paste this file into Code.gs and save
 *  3. Select "setupDefaults" in the function dropdown and click Run
 *  4. Click Deploy -> New deployment -> Web app (Execute as: Me, Access: Anyone)
 *  5. Copy the Web App URL and paste it in the website's "Lab & HUD" tab.
 */

const SECRET_TOKEN = "";

const SCHEMAS = {
  Config: {
    headers: ["Key", "Value", "Note"],
    seedRows: [
      ["age", 32, "Athlete age (years) for Tanaka HR_max"],
      ["height_cm", 174, "Height in cm for Waist-to-Height Ratio (WHtR)"],
      ["resting_hr", 58, "Resting heart rate (bpm) for HRR normalization"],
      ["sustained_5s_peak_hr", "", "Optional Polar H10 peak HR sustained >= 5s (overrides Tanaka if higher)"],
      ["ref_weight_kg", 79.8, "Reference bodyweight for KPI delta (blank = first entry)"],
      ["ref_weight_date", "27/11", "Reference weight date label"],
      ["default_waist_target_cm", 87, "Default waist target (cm) if not overridden by active challenge"]
    ]
  },
  Challenges: {
    headers: ["Campaign", "Name", "Goal", "Start", "End", "Status", "Target_Weight_kg", "Target_Waist_cm"],
    seedRows: [
      ["CH-01 Winter Block", "Checkpoint 1: V2 Baseline", "Fasted weight/waist + Strength 5–10 rep test + BikeErg/AirBike", "14/12/2026", "16/12/2026", "active", "", ""],
      ["CH-01 Winter Block", "Phase 2: Holiday Maintenance", "3 strength sessions/wk + aerobic maintenance", "18/12/2026", "10/01/2027", "pending", 80.0, ""],
      ["CH-01 Winter Block", "Checkpoint 3: Block Re-Test", "Improve W/kg, e1RM/BW, and WHtR across all 3 pillars", "15/01/2027", "20/01/2027", "pending", 77.0, 87]
    ]
  },
  Peso_Medidas: {
    headers: ["Date", "Note", "Bodyweight_kg", "Delta", "Pct", "Waist_cm", "Chest_cm", "Arm_cm", "Thigh_cm"],
    seedRows: [
      ["06/11/2026", "Start", 81.8, "", "", "", "", "", ""],
      ["27/11/2026", "Block", 79.8, "", "", "", "", "", ""],
      ["14/12/2026", "Fasted Baseline", 82.5, "", "", 95.0, 101.0, 37.0, 56.0]
    ]
  },
  Fuerza_Control: {
    headers: ["Date", "Note", "Bodyweight_kg", "Lift", "Load_kg", "Clean_Reps", "Reps_Left", "Reps_Right", "e1RM_kg", "Meta_JSON"],
    seedRows: []
  },
  Conditioning: {
    headers: ["Date", "Note", "Protocol", "Model", "Watts_1", "Watts_2", "Watts_3", "Avg_HR", "HR_First_Half", "HR_Second_Half", "Peak_HR_R3", "HR_After_60s"],
    seedRows: []
  }
};

/**
 * Run once from Apps Script editor to create all 5 tabs with headers and default rows.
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
 * GET: returns all 5 V2 tabs as JSON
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
        Fuerza_Control: readTabRows(ss, "Fuerza_Control"),
        Conditioning: readTabRows(ss, "Conditioning"),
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
        d.note || "Fasted Entry",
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
      sheet.appendRow([
        today,
        d.note || "V2 Strength Test",
        d.bodyweight ? Number(d.bodyweight) : "",
        d.lift || "",
        d.totalLoadKg !== null && d.totalLoadKg !== undefined ? Number(d.totalLoadKg) : "",
        d.cleanReps !== null && d.cleanReps !== undefined ? Number(d.cleanReps) : "",
        d.repsLeft !== null && d.repsLeft !== undefined ? Number(d.repsLeft) : "",
        d.repsRight !== null && d.repsRight !== undefined ? Number(d.repsRight) : "",
        d.e1RM !== null && d.e1RM !== undefined ? Number(d.e1RM) : "",
        d.meta ? JSON.stringify(d.meta) : ""
      ]);
      return jsonResponse({ ok: true, action: action });
    }

    if (action === "addConditioning") {
      const sheet = getOrCreateSheet(ss, "Conditioning");
      sheet.appendRow([
        today,
        d.note || "V2 Conditioning Test",
        d.protocol || "",
        d.model || "",
        d.watts1 !== null && d.watts1 !== undefined ? Number(d.watts1) : "",
        d.watts2 !== null && d.watts2 !== undefined ? Number(d.watts2) : "",
        d.watts3 !== null && d.watts3 !== undefined ? Number(d.watts3) : "",
        d.avgHr !== null && d.avgHr !== undefined ? Number(d.avgHr) : "",
        d.hrFirstHalf !== null && d.hrFirstHalf !== undefined ? Number(d.hrFirstHalf) : "",
        d.hrSecondHalf !== null && d.hrSecondHalf !== undefined ? Number(d.hrSecondHalf) : "",
        d.peakHrR3 !== null && d.peakHrR3 !== undefined ? Number(d.peakHrR3) : "",
        d.hrAfter60s !== null && d.hrAfter60s !== undefined ? Number(d.hrAfter60s) : ""
      ]);
      return jsonResponse({ ok: true, action: action });
    }

    if (action === "addChallenge") {
      const sheet = getOrCreateSheet(ss, "Challenges");
      sheet.appendRow([
        d.campaign || "General",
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

      const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).toLowerCase());
      const titleCol = headers.indexOf("name") >= 0 ? headers.indexOf("name") + 1
        : (headers.indexOf("nombre") >= 0 ? headers.indexOf("nombre") + 1 : 2);
      const statusCol = headers.indexOf("status") >= 0 ? headers.indexOf("status") + 1
        : (headers.indexOf("estado") >= 0 ? headers.indexOf("estado") + 1 : 6);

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
      const updates = Array.isArray(d.entries) ? d.entries : [{ key: d.key, value: d.value, note: d.note }];
      updates.forEach(item => {
        if (!item || !item.key) return;
        const lastRow = sheet.getLastRow();
        let updated = false;
        if (lastRow >= 2) {
          const keys = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
          for (let i = 0; i < keys.length; i++) {
            if (String(keys[i][0]).trim().toLowerCase() === String(item.key).trim().toLowerCase()) {
              sheet.getRange(i + 2, 2).setValue(item.value === null || item.value === undefined ? "" : item.value);
              updated = true;
              break;
            }
          }
        }
        if (!updated) {
          sheet.appendRow([item.key, item.value === null || item.value === undefined ? "" : item.value, item.note || ""]);
        }
      });
      return jsonResponse({ ok: true, action: action });
    }

    return jsonResponse({ ok: false, error: "Unknown action: " + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
