import { describe, expect, it } from "vitest";

import {
  CUSTOM_MATERIAL_MAX,
  CUSTOM_MATERIAL_MIN,
  MISSING_PARAMETERS_MESSAGE,
  validateCustomMaterial,
} from "../modules/shared/utils/customMaterialValidation";

const filled = { fy_20: "300", fy_20_40: "290", fy_40: "280", fu: "450" };

describe("the strengths of a custom material (the desktop's MaterialValidator.is_valid_custom)", () => {
  it("accepts whole numbers from 165 to 1500 MPa, the limits included", () => {
    expect(validateCustomMaterial(filled)).toEqual({ errors: {}, complete: true });
    expect(validateCustomMaterial({ fy_20: "165", fy_20_40: "1500", fy_40: "165", fu: "1500" })).toEqual({
      errors: {},
      complete: true,
    });
    expect([CUSTOM_MATERIAL_MIN, CUSTOM_MATERIAL_MAX]).toEqual([165, 1500]);
  });

  it("names the field outside the range with the desktop's message", () => {
    expect(validateCustomMaterial({ ...filled, fy_20: "164" }).errors).toEqual({
      fy_20: "Please select Fy_20 in valid range!",
    });
    expect(validateCustomMaterial({ ...filled, fy_20_40: "1501" }).errors).toEqual({
      fy_20_40: "Please select Fy_20_40 in valid range!",
    });
    expect(validateCustomMaterial({ ...filled, fy_40: "0" }).errors).toEqual({
      fy_40: "Please select Fy_40 in valid range!",
    });
    expect(validateCustomMaterial({ ...filled, fu: "9999" }).errors).toEqual({ fu: "Please select Fu in valid range!" });
  });

  it("rejects what is not a whole number", () => {
    for (const text of ["abc", "300.5", "-300", "3e2", "30 0"]) {
      expect(Object.keys(validateCustomMaterial({ ...filled, fu: text }).errors), text).toEqual(["fu"]);
    }
  });

  it("does not check a field left empty while typing, but the material is not complete", () => {
    expect(validateCustomMaterial({ ...filled, fu: "" })).toEqual({ errors: {}, complete: false });
    expect(validateCustomMaterial({})).toEqual({ errors: {}, complete: false });
    expect(MISSING_PARAMETERS_MESSAGE).toBe("Please fill all missing parameters!");
  });
});
