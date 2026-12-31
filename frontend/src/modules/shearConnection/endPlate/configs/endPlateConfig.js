
import { validateRequiredFields } from '../../../shared/utils/validation';
import { MATERIAL_CORE_KEYS, PREF_CORE_KEYS } from '../../../shared/config/prefCoreKeys';
import { connectivityImage } from '../../../shared/config/connectionImages';
import {
  CONN_CFBW,
  CONN_CWBW,
  KEY_AXIAL,
  KEY_CONN,
  KEY_CONNECTOR_MATERIAL,
  KEY_D,
  KEY_DISP_HEADERPLATE,
  KEY_GRD,
  KEY_MATERIAL,
  KEY_MODULE,
  KEY_PLATETHK,
  KEY_SHEAR,
  KEY_SUPTDSEC,
  KEY_SUPTNGSEC,
  KEY_TYP,
} from "../../../../constants/generated/coreKeys";
import { makePayloadBuilder } from "../../../shared/utils/buildPayload";
import { SHEAR_BUILDER, shearSections } from "../../../shared/utils/shearPayload";
import { applyFieldLists } from "../../../shared/utils/fieldLists";
export const endPlateConfig = {
  designType: KEY_DISP_HEADERPLATE,
  cameraKey: KEY_DISP_HEADERPLATE,
  cadOptions: ["Model", "Beam", "Column", "Plate"],

  // IMPROVEMENT: Removed hardcoded defaults for API-driven lists (e.g., beam_section).
  // Defaults should be set dynamically after fetching data to prevent mismatches.
  defaultInputs: {
    connectivity: CONN_CFBW,
    column_section: "", // Set to empty string, to be populated from list
    beam_section: "",   // Set to empty string, to be populated from list
    primary_beam: "",   // Set to empty string, to be populated from list
    secondary_beam: "", // Set to empty string, to be populated from list
    bolt_type: "Bearing Bolt", // Default to a clean value from the new list

    // Default selections for customizable fields
    bolt_diameter: [],
    bolt_grade: [],
    plate_thickness: [],

    // Static defaults
    load_shear: "20",
    load_axial: "10",
    material: "E 250 (Fe 410 W)A",
    
    module: KEY_DISP_HEADERPLATE,
  },

  // Every form field and the core key(s) it feeds; null for a field that feeds none.
  // The test in src/test/coreKeyMap.test.js checks this against what buildSubmissionParams sends.
  coreKeys: /** @type {const} */ ({
    ...PREF_CORE_KEYS,
    ...MATERIAL_CORE_KEYS,
    connectivity: KEY_CONN,
    module: KEY_MODULE,
    bolt_diameter: KEY_D,
    bolt_grade: KEY_GRD,
    bolt_type: KEY_TYP,
    plate_thickness: KEY_PLATETHK,
    load_shear: KEY_SHEAR,
    load_axial: KEY_AXIAL,
    // One section field per connectivity: the beam-to-column pair and the beam-to-beam pair.
    beam_section: KEY_SUPTDSEC,
    secondary_beam: KEY_SUPTDSEC,
    column_section: KEY_SUPTNGSEC,
    primary_beam: KEY_SUPTNGSEC,
    // The dock material is Material; connector_material is the Connector tab of Additional Inputs.
    material: KEY_MATERIAL,
    connector_material: KEY_CONNECTOR_MATERIAL,
  }),

  validateInputs: (inputs, extraState, _lists, selectionStates) => {
    const requiredCheck = validateRequiredFields(endPlateConfig.inputSections, inputs, extraState, selectionStates);
    if (!requiredCheck.isValid) return requiredCheck;

    const connectivity = inputs.connectivity;
    // IMPROVEMENT: Simplified validation logic for conciseness.
    if (connectivity === CONN_CFBW || connectivity === CONN_CWBW) {
      if (!inputs.beam_section || !inputs.column_section) {
        return { isValid: false, message: "Please select all required sections." };
      }
    } else if (connectivity === "Beam-Beam") {
      if (!inputs.primary_beam || !inputs.secondary_beam) {
        return { isValid: false, message: "Please select both primary and secondary beam sections." };
      }
    }
    return { isValid: true };
  },

  inputSections: [
    {
      title: "Connecting Members",
      fields: [
        { key: "connectivity", label: "Connectivity", type: "connectivitySelect", options: "connectivityList", imageSource: connectivityImage },
        { key: "primary_beam", label: "Primary Beam", type: "select", options: "beamList", conditionalDisplay: (extraState, inputs) => inputs?.connectivity === "Beam-Beam" },
        { key: "secondary_beam", label: "Secondary Beam", type: "select", options: "beamList", conditionalDisplay: (extraState, inputs) => inputs?.connectivity === "Beam-Beam" },
        { key: "column_section", label: "Column Section", type: "select", options: "columnList", conditionalDisplay: (extraState, inputs) => [CONN_CFBW, CONN_CWBW].includes(inputs?.connectivity) },
        { key: "beam_section", label: "Beam Section", type: "select", options: "beamList", conditionalDisplay: (extraState, inputs) => [CONN_CFBW, CONN_CWBW].includes(inputs?.connectivity) },
        {
          key: "material", customMaterial: "connector", label: "Material", type: "select", options: "materialList",
        },
      ],
    },
    {
      title: "Factored Loads",
      fields: [
        { key: "load_shear", label: "Shear Force (kN)", type: "number", required: true },
        { key: "load_axial", label: "Axial Force (kN)", type: "number", required: false },
      ],
    },
    {
      title: "Bolt",
      fields: [
        { key: "bolt_diameter", label: "Diameter (mm)", type: "customizable", selectionKey: "boltDiameterSelect", modalKey: "boltDiameter", dataSource: "boltDiameterList" },
        {
          // Use API data for bolt types
          key: "bolt_type",
          label: "Type",
          type: "select",
          options: "boltTypeList",
        },
        { key: "bolt_grade", label: "Property Class", type: "customizable", selectionKey: "propertyClassSelect", modalKey: "propertyClass", dataSource: "propertyClassList" },
      ],
    },
    {
      title: "Plate",
      fields: [
        { key: "plate_thickness", label: "Thickness (mm)", type: "customizable", selectionKey: "thicknessSelect", modalKey: "plateThickness", dataSource: "thicknessList" },
      ],
    },
  ],
};

endPlateConfig.buildSubmissionParams = makePayloadBuilder(KEY_DISP_HEADERPLATE, {
  ...SHEAR_BUILDER,
  hook: (params, { inputs }) => ({
    ...params,
    ...shearSections(inputs, inputs.connectivity === "Beam-Beam"),
    [KEY_AXIAL]: inputs.load_axial || "0",
    [KEY_SHEAR]: inputs.load_shear || "",
    // The core takes the plate thicknesses as text.
    [KEY_PLATETHK]: Array.isArray(params[KEY_PLATETHK]) ? params[KEY_PLATETHK].map((value) => `${value}`) : [],
  }),
})(endPlateConfig);

applyFieldLists(endPlateConfig);