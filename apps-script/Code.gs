/**
 * Athletic Evaluation Engine (V3) — Performance Lab
 * Google Apps Script 2-way Web App
 *
 * Tabs managed:
 *  - Config          : [Key, Value, Note]
 *  - Challenges      : [Step_ID, Campaign, Name, Step_Type, Goal, Start, End, Status, Target_Weight_kg, Target_Waist_cm, Targets_JSON]
 *  - Peso_Medidas    : [Date, Note, Bodyweight_kg, Delta, Pct, Waist_cm, Chest_cm, Arm_cm, Thigh_cm, Step_ID, Updated_At]
 *  - Fuerza_Control  : [Date, Note, Bodyweight_kg, Lift, Load_kg, Clean_Reps, Reps_Left, Reps_Right, e1RM_kg, Meta_JSON, Step_ID, Updated_At]
 *  - Conditioning    : [Date, Note, Protocol, Model, Watts_1, Watts_2, Watts_3, Avg_HR, HR_First_Half, HR_Second_Half, Peak_HR_R3, HR_After_60s, Step_ID, Bodyweight_kg, Updated_At]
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
    headers: ["Key", "Value", "Note"]
  },
  Challenges: {
    headers: ["Step_ID", "Campaign", "Name", "Step_Type", "Goal", "Start", "End", "Status", "Target_Weight_kg", "Target_Waist_cm", "Targets_JSON"]
  },
  Peso_Medidas: {
    headers: ["Date", "Note", "Bodyweight_kg", "Delta", "Pct", "Waist_cm", "Chest_cm", "Arm_cm", "Thigh_cm", "Step_ID", "Updated_At"]
  },
  Fuerza_Control: {
    headers: ["Date", "Note", "Bodyweight_kg", "Lift", "Load_kg", "Clean_Reps", "Reps_Left", "Reps_Right", "e1RM_kg", "Meta_JSON", "Step_ID", "Updated_At"]
  },
  Conditioning: {
    headers: ["Date", "Note", "Protocol", "Model", "Watts_1", "Watts_2", "Watts_3", "Avg_HR", "HR_First_Half", "HR_Second_Half", "Peak_HR_R3", "HR_After_60s", "Step_ID", "Bodyweight_kg", "Updated_At"]
  }
};

function ensureMissingHeaders(sheet, requiredHeaders) {
  if (!requiredHeaders || !requiredHeaders.length) return;
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(requiredHeaders);
    sheet.getRange(1, 1, 1, requiredHeaders.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
    return;
  }
  const lastCol = sheet.getLastColumn();
  const existing = lastCol > 0
    ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim().toLowerCase())
    : [];
  const missing = requiredHeaders.filter(h => existing.indexOf(String(h).trim().toLowerCase()) === -1);
  if (missing.length) {
    const startCol = lastCol + 1;
    sheet.getRange(1, startCol, 1, missing.length).setValues([missing]).setFontWeight("bold");
  }
}

function getHeaderMap(sheet) {
  const lastCol = sheet.getLastColumn();
  if (lastCol < 1 || sheet.getLastRow() < 1) return { headers: [], map: {} };
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());
  const map = {};
  headers.forEach((h, idx) => { map[h.toLowerCase()] = idx; });
  return { headers, map };
}

function appendByHeaders(sheet, valuesByHeader) {
  const { headers } = getHeaderMap(sheet);
  const row = headers.map(h => {
    const key = h.toLowerCase();
    return Object.prototype.hasOwnProperty.call(valuesByHeader, key) ? valuesByHeader[key] : "";
  });
  sheet.appendRow(row);
}

function upsertByHeaders(sheet, valuesByHeader, matchKeys) {
  const { headers, map } = getHeaderMap(sheet);
  const row = headers.map(h => {
    const key = h.toLowerCase();
    return Object.prototype.hasOwnProperty.call(valuesByHeader, key) ? valuesByHeader[key] : "";
  });
  const keys = (matchKeys || []).map(k => String(k).toLowerCase()).filter(k => map[k] !== undefined && valuesByHeader[k]);
  const lastRow = sheet.getLastRow();
  if (keys.length && lastRow >= 2) {
    const data = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    for (let i = data.length - 1; i >= 0; i--) {
      const matched = keys.every(k => String(data[i][map[k]]).trim().toLowerCase() === String(valuesByHeader[k]).trim().toLowerCase());
      if (matched) {
        sheet.getRange(i + 2, 1, 1, headers.length).setValues([row]);
        return;
      }
    }
  }
  sheet.appendRow(row);
}

function deleteRowsByStepIds(ss, stepIds) {
  const idSet = {};
  (stepIds || []).forEach(id => {
    const clean = String(id || "").trim().toLowerCase();
    if (clean) idSet[clean] = true;
  });
  if (!Object.keys(idSet).length) return;

  ["Peso_Medidas", "Fuerza_Control", "Conditioning"].forEach(tabName => {
    const sheet = ss.getSheetByName(tabName);
    if (!sheet) return;
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return;
    const { map } = getHeaderMap(sheet);
    const idCol = map["step_id"] !== undefined ? map["step_id"] + 1 : -1;
    if (idCol <= 0) return;

    const vals = sheet.getRange(2, idCol, lastRow - 1, 1).getValues();
    for (let i = vals.length - 1; i >= 0; i--) {
      const cellId = String(vals[i][0] || "").trim().toLowerCase();
      if (cellId && idSet[cellId]) {
        sheet.deleteRow(i + 2);
      }
    }
  });
}

/**
 * Run once from Apps Script editor to create all 5 tabs with headers only (no seed data).
 * Safe to re-run: never overwrites existing data, and appends any newly added columns.
 */
function setupDefaults() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SCHEMAS).forEach(tabName => {
    const def = SCHEMAS[tabName];
    let sheet = ss.getSheetByName(tabName);
    if (!sheet) {
      sheet = ss.insertSheet(tabName);
    }
    ensureMissingHeaders(sheet, def.headers);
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
  if (def && def.headers.length) {
    ensureMissingHeaders(sheet, def.headers);
  }
  return sheet;
}

function readTabHeaders(ss, name) {
  const sheet = ss.getSheetByName(name);
  if (!sheet || sheet.getLastRow() < 1 || sheet.getLastColumn() < 1) return [];
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).trim());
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
 * GET: returns all 5 V3 tabs (rows + headers) as JSON
 */
function doGet(e) {
  try {
    const token = (e && e.parameter && e.parameter.token) ? e.parameter.token : "";
    if (!isAuthorized(token)) {
      return jsonResponse({ ok: false, error: "Unauthorized: invalid token" });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const tabNames = ["Config", "Peso_Medidas", "Fuerza_Control", "Conditioning", "Challenges"];
    const tabs = {};
    const headers = {};
    tabNames.forEach(name => {
      tabs[name] = readTabRows(ss, name);
      headers[name] = readTabHeaders(ss, name);
    });
    return jsonResponse({
      ok: true,
      updatedAt: new Date().toISOString(),
      headers: headers,
      tabs: tabs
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
    const nowIso = d.updatedAt || new Date().toISOString();

    if (action === "addWeight") {
      const sheet = getOrCreateSheet(ss, "Peso_Medidas");
      const stepId = d.stepId ? String(d.stepId).trim() : "";
      upsertByHeaders(sheet, {
        date: today,
        note: d.note || "Fasted Entry",
        bodyweight_kg: d.weight !== null && d.weight !== undefined ? Number(d.weight) : "",
        delta: "",
        pct: "",
        waist_cm: d.waist ? Number(d.waist) : "",
        chest_cm: d.chest ? Number(d.chest) : "",
        arm_cm: d.arm ? Number(d.arm) : "",
        thigh_cm: d.thigh ? Number(d.thigh) : "",
        step_id: stepId,
        updated_at: nowIso
      }, stepId ? ["step_id"] : []);
      return jsonResponse({ ok: true, action: action, updatedAt: nowIso });
    }

    if (action === "addStrength") {
      const sheet = getOrCreateSheet(ss, "Fuerza_Control");
      const stepId = d.stepId ? String(d.stepId).trim() : "";
      upsertByHeaders(sheet, {
        date: today,
        note: d.note || "V3 Strength Test",
        bodyweight_kg: d.bodyweight ? Number(d.bodyweight) : "",
        lift: d.lift || "",
        load_kg: d.totalLoadKg !== null && d.totalLoadKg !== undefined ? Number(d.totalLoadKg) : "",
        clean_reps: d.cleanReps !== null && d.cleanReps !== undefined ? Number(d.cleanReps) : "",
        reps_left: d.repsLeft !== null && d.repsLeft !== undefined ? Number(d.repsLeft) : "",
        reps_right: d.repsRight !== null && d.repsRight !== undefined ? Number(d.repsRight) : "",
        e1rm_kg: d.e1RM !== null && d.e1RM !== undefined ? Number(d.e1RM) : "",
        meta_json: d.meta ? JSON.stringify(d.meta) : "",
        step_id: stepId,
        updated_at: nowIso
      }, stepId ? ["step_id", "lift"] : []);
      return jsonResponse({ ok: true, action: action, updatedAt: nowIso });
    }

    if (action === "addConditioning") {
      const sheet = getOrCreateSheet(ss, "Conditioning");
      const stepId = d.stepId ? String(d.stepId).trim() : "";
      upsertByHeaders(sheet, {
        date: today,
        note: d.note || "V3 Conditioning Test",
        protocol: d.protocol || "",
        model: d.model || "",
        watts_1: d.watts1 !== null && d.watts1 !== undefined ? Number(d.watts1) : "",
        watts_2: d.watts2 !== null && d.watts2 !== undefined ? Number(d.watts2) : "",
        watts_3: d.watts3 !== null && d.watts3 !== undefined ? Number(d.watts3) : "",
        avg_hr: d.avgHr !== null && d.avgHr !== undefined ? Number(d.avgHr) : "",
        hr_first_half: d.hrFirstHalf !== null && d.hrFirstHalf !== undefined ? Number(d.hrFirstHalf) : "",
        hr_second_half: d.hrSecondHalf !== null && d.hrSecondHalf !== undefined ? Number(d.hrSecondHalf) : "",
        peak_hr_r3: d.peakHrR3 !== null && d.peakHrR3 !== undefined ? Number(d.peakHrR3) : "",
        hr_after_60s: d.hrAfter60s !== null && d.hrAfter60s !== undefined ? Number(d.hrAfter60s) : "",
        step_id: stepId,
        bodyweight_kg: d.bodyweight ? Number(d.bodyweight) : "",
        updated_at: nowIso
      }, stepId ? ["step_id", "protocol"] : []);
      return jsonResponse({ ok: true, action: action, updatedAt: nowIso });
    }

    if (action === "addChallenge") {
      const sheet = getOrCreateSheet(ss, "Challenges");
      appendByHeaders(sheet, {
        step_id: d.stepId ? String(d.stepId).trim() : "",
        campaign: d.campaign || "General",
        name: d.title || "",
        step_type: d.stepType || "info",
        goal: d.goal || "",
        start: d.start || "",
        end: d.end || "",
        status: d.status || "pending",
        target_weight_kg: d.targetWeight !== null && d.targetWeight !== undefined && d.targetWeight !== "" ? Number(d.targetWeight) : "",
        target_waist_cm: d.targetWaist !== null && d.targetWaist !== undefined && d.targetWaist !== "" ? Number(d.targetWaist) : "",
        targets_json: d.targets && Object.keys(d.targets).length ? JSON.stringify(d.targets) : ""
      });
      return jsonResponse({ ok: true, action: action });
    }

    if (action === "updateChallengeStatus") {
      const sheet = ss.getSheetByName("Challenges");
      if (!sheet) return jsonResponse({ ok: false, error: "Challenges tab not found" });
      const lastRow = sheet.getLastRow();
      if (lastRow < 2) return jsonResponse({ ok: false, error: "No challenges in sheet" });

      const { map } = getHeaderMap(sheet);
      const idCol = map["step_id"] !== undefined ? map["step_id"] + 1 : -1;
      const titleCol = map["name"] !== undefined ? map["name"] + 1
        : (map["nombre"] !== undefined ? map["nombre"] + 1 : 2);
      const statusCol = map["status"] !== undefined ? map["status"] + 1
        : (map["estado"] !== undefined ? map["estado"] + 1 : 6);

      if (d.stepId && idCol > 0) {
        const ids = sheet.getRange(2, idCol, lastRow - 1, 1).getValues();
        for (let i = 0; i < ids.length; i++) {
          if (String(ids[i][0]).trim() === String(d.stepId).trim()) {
            sheet.getRange(i + 2, statusCol).setValue(d.status);
            return jsonResponse({ ok: true, action: action });
          }
        }
      }

      const titles = sheet.getRange(2, titleCol, lastRow - 1, 1).getValues();
      for (let i = 0; i < titles.length; i++) {
        if (String(titles[i][0]).trim() === String(d.title).trim()) {
          sheet.getRange(i + 2, statusCol).setValue(d.status);
          return jsonResponse({ ok: true, action: action });
        }
      }
      return jsonResponse({ ok: false, error: "Challenge step not found" });
    }

    if (action === "updateChallengeStep") {
      const sheet = ss.getSheetByName("Challenges");
      if (!sheet) return jsonResponse({ ok: false, error: "Challenges tab not found" });
      const lastRow = sheet.getLastRow();
      if (lastRow < 2) return jsonResponse({ ok: false, error: "No challenges in sheet" });

      const { map } = getHeaderMap(sheet);
      const idCol = map["step_id"] !== undefined ? map["step_id"] + 1 : -1;
      const titleCol = map["name"] !== undefined ? map["name"] + 1
        : (map["nombre"] !== undefined ? map["nombre"] + 1 : 2);

      let targetRow = -1;
      if (d.stepId && idCol > 0) {
        const ids = sheet.getRange(2, idCol, lastRow - 1, 1).getValues();
        for (let i = 0; i < ids.length; i++) {
          if (String(ids[i][0]).trim() === String(d.stepId).trim()) {
            targetRow = i + 2;
            break;
          }
        }
      }
      if (targetRow < 0 && d.oldTitle) {
        const titles = sheet.getRange(2, titleCol, lastRow - 1, 1).getValues();
        for (let i = 0; i < titles.length; i++) {
          if (String(titles[i][0]).trim() === String(d.oldTitle).trim()) {
            targetRow = i + 2;
            break;
          }
        }
      }
      if (targetRow < 0) return jsonResponse({ ok: false, error: "Challenge step not found" });

      const setIfCol = (key, val) => {
        if (map[key] !== undefined) sheet.getRange(targetRow, map[key] + 1).setValue(val);
      };
      if (d.title !== undefined) setIfCol("name", d.title);
      if (d.stepType !== undefined) setIfCol("step_type", d.stepType);
      if (d.goal !== undefined) setIfCol("goal", d.goal);
      if (d.start !== undefined) setIfCol("start", d.start);
      if (d.end !== undefined) setIfCol("end", d.end);
      setIfCol("target_weight_kg", d.targetWeight !== null && d.targetWeight !== undefined && d.targetWeight !== "" ? Number(d.targetWeight) : "");
      setIfCol("target_waist_cm", d.targetWaist !== null && d.targetWaist !== undefined && d.targetWaist !== "" ? Number(d.targetWaist) : "");
      return jsonResponse({ ok: true, action: action });
    }

    if (action === "renameChallenge") {
      const sheet = ss.getSheetByName("Challenges");
      if (!sheet) return jsonResponse({ ok: false, error: "Challenges tab not found" });
      const lastRow = sheet.getLastRow();
      const oldName = String(d.oldName || "").trim();
      const newName = String(d.newName || "").trim();
      if (!oldName || !newName) return jsonResponse({ ok: false, error: "Missing oldName or newName" });
      if (lastRow < 2) return jsonResponse({ ok: true, action: action, updated: 0 });

      const { map } = getHeaderMap(sheet);
      const campCol = map["campaign"] !== undefined ? map["campaign"] + 1 : 2;
      const oldKey = oldName.toLowerCase();
      const vals = sheet.getRange(2, campCol, lastRow - 1, 1).getValues();
      let updated = 0;
      for (let i = 0; i < vals.length; i++) {
        const cellCampaign = String(vals[i][0] || "").trim().toLowerCase();
        if (cellCampaign === oldKey || (oldKey === "general" && cellCampaign === "")) {
          sheet.getRange(i + 2, campCol).setValue(newName);
          updated++;
        }
      }
      return jsonResponse({ ok: true, action: action, updated: updated });
    }

    if (action === "deleteChallengeStep") {
      const sheet = ss.getSheetByName("Challenges");
      if (!sheet) return jsonResponse({ ok: false, error: "Challenges tab not found" });
      const lastRow = sheet.getLastRow();
      const deletedStepIds = [];

      if (lastRow >= 2) {
        const { map } = getHeaderMap(sheet);
        const idCol = map["step_id"] !== undefined ? map["step_id"] + 1 : -1;
        const titleCol = map["name"] !== undefined ? map["name"] + 1
          : (map["nombre"] !== undefined ? map["nombre"] + 1 : 2);

        if (d.stepId && idCol > 0) {
          const ids = sheet.getRange(2, idCol, lastRow - 1, 1).getValues();
          for (let i = ids.length - 1; i >= 0; i--) {
            if (String(ids[i][0]).trim() === String(d.stepId).trim()) {
              deletedStepIds.push(String(ids[i][0]).trim());
              sheet.deleteRow(i + 2);
            }
          }
        } else if (d.title) {
          const titles = sheet.getRange(2, titleCol, lastRow - 1, 1).getValues();
          const ids = idCol > 0 ? sheet.getRange(2, idCol, lastRow - 1, 1).getValues() : null;
          for (let i = titles.length - 1; i >= 0; i--) {
            if (String(titles[i][0]).trim() === String(d.title).trim()) {
              if (ids && ids[i][0]) deletedStepIds.push(String(ids[i][0]).trim());
              sheet.deleteRow(i + 2);
            }
          }
        }
      }

      if (d.stepId && deletedStepIds.indexOf(String(d.stepId).trim()) === -1) {
        deletedStepIds.push(String(d.stepId).trim());
      }
      deleteRowsByStepIds(ss, deletedStepIds);
      return jsonResponse({ ok: true, action: action, deletedStepIds: deletedStepIds });
    }

    if (action === "deleteChallenge") {
      const sheet = ss.getSheetByName("Challenges");
      if (!sheet) return jsonResponse({ ok: false, error: "Challenges tab not found" });
      const lastRow = sheet.getLastRow();
      if (lastRow < 2 || !d.campaign) return jsonResponse({ ok: true, action: action, deletedStepIds: [] });

      const { map } = getHeaderMap(sheet);
      const campCol = map["campaign"] !== undefined ? map["campaign"] + 1 : 2;
      const idCol = map["step_id"] !== undefined ? map["step_id"] + 1 : -1;
      const target = String(d.campaign).trim().toLowerCase();
      const vals = sheet.getRange(2, campCol, lastRow - 1, 1).getValues();
      const ids = idCol > 0 ? sheet.getRange(2, idCol, lastRow - 1, 1).getValues() : null;
      const deletedStepIds = [];

      for (let i = vals.length - 1; i >= 0; i--) {
        const cellCampaign = String(vals[i][0] || "").trim().toLowerCase();
        if (cellCampaign === target || (target === "general" && cellCampaign === "")) {
          if (ids && ids[i][0]) deletedStepIds.push(String(ids[i][0]).trim());
          sheet.deleteRow(i + 2);
        }
      }
      if (Array.isArray(d.stepIds)) {
        d.stepIds.forEach(sid => {
          const clean = String(sid || "").trim();
          if (clean && deletedStepIds.indexOf(clean) === -1) deletedStepIds.push(clean);
        });
      }
      deleteRowsByStepIds(ss, deletedStepIds);
      return jsonResponse({ ok: true, action: action, deletedStepIds: deletedStepIds });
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
