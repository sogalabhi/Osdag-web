/**
 * The check of a custom material's strengths, the same as the desktop's Custom Material dialog
 * (`MaterialValidator.is_valid_custom` in the desktop's `Common.py`, shown by `ui_template.py`):
 *
 * - each of the four strengths is a whole number of MPa from 165 to 1500, otherwise the desktop says
 *   "Please select <name> in valid range!" (name is Fy_20, Fy_20_40, Fy_40 or Fu);
 * - a strength left empty is not checked while typing, and adding the material with one missing says
 *   "Please fill all missing parameters!".
 *
 * The desktop also has a stricter check of fu and fy per steel grade (290 to 639 MPa and a range for each grade,
 * "Select correct values for fu and fy!") in `UI_DESIGN_PREFERENCE.py`; its call is commented out in the desktop's
 * `ui_template.py`, so the desktop never runs it and it is not ported.
 */
export const CUSTOM_MATERIAL_MIN = 165;
export const CUSTOM_MATERIAL_MAX = 1500;

/** The four strengths of the dialog and the names the desktop uses for them in its messages. */
export const CUSTOM_MATERIAL_FIELDS = [
  { key: "fy_20", notation: "Fy_20" },
  { key: "fy_20_40", notation: "Fy_20_40" },
  { key: "fy_40", notation: "Fy_40" },
  { key: "fu", notation: "Fu" },
];

export const MISSING_PARAMETERS_MESSAGE = "Please fill all missing parameters!";
export const outOfRangeMessage = (notation) => `Please select ${notation} in valid range!`;

/**
 * @param {{fy_20?: string, fy_20_40?: string, fy_40?: string, fu?: string}} values - the text of the four fields
 * @returns {{ errors: Record<string, string>, complete: boolean }} a message for each filled field that is not a
 *   whole number from 165 to 1500, and whether all four fields are filled
 */
export function validateCustomMaterial(values) {
  /** @type {Record<string, string>} */
  const errors = {};
  let complete = true;
  for (const { key, notation } of CUSTOM_MATERIAL_FIELDS) {
    const text = String(values?.[key] ?? "").trim();
    if (text === "") {
      complete = false;
      continue;
    }
    const value = /^\d+$/.test(text) ? Number(text) : NaN;
    if (!(value >= CUSTOM_MATERIAL_MIN && value <= CUSTOM_MATERIAL_MAX)) {
      errors[key] = outOfRangeMessage(notation);
    }
  }
  return { errors, complete };
}
