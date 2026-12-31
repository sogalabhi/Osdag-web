import { UI_STRINGS } from '../../../../constants/UIStrings';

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
  KEY_DISP_FINPLATE,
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
import { SHEAR_BUILDER, isBeamToColumn, shearSections } from "../../../shared/utils/shearPayload";
import { applyFieldLists } from "../../../shared/utils/fieldLists";
export const finPlateConfig = {
  designType: KEY_DISP_FINPLATE,
  cameraKey: KEY_DISP_FINPLATE,
  cadOptions: ["Model", "Beam", "Column", "Plate"],

  defaultInputs: {
   connectivity: CONN_CFBW,
    bolt_diameter: [],
    bolt_grade: [],
    bolt_type: "Bearing_Bolt",
    material: "E 165 (Fe 290)",
    load_shear: "70",
    load_axial: "30",
    module: KEY_DISP_FINPLATE,
    plate_thickness: [],
    beam_section: "MB 300",
    column_section: "HB 150",
    primary_beam: "JB 200",
    secondary_beam: "JB 150",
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

  validateInputs: (inputs, extraState, lists, selectionStates) => {
    const requiredCheck = validateRequiredFields(finPlateConfig.inputSections, inputs, extraState, selectionStates);
    if (!requiredCheck.isValid) return requiredCheck;
    const connectivity = inputs.connectivity || lists?.connectivityList?.[0];

    // Basic numeric loads must not be empty
    if (inputs.load_shear === "") {
      return { isValid: false, message: UI_STRINGS.PLEASE_INPUT_ALL_FIELDS };
    }

    if (connectivity === CONN_CFBW || connectivity === CONN_CWBW) {
      if (!inputs.beam_section || !inputs.column_section ||
        inputs.beam_section === "Select Section" ||
        inputs.column_section === "Select Section") {
        return { isValid: false, message: UI_STRINGS.PLEASE_INPUT_ALL_FIELDS };
      }
    } else if (connectivity === "Beam-Beam") {
      if (!inputs.primary_beam || !inputs.secondary_beam) {
        return { isValid: false, message: UI_STRINGS.PLEASE_INPUT_ALL_FIELDS };
      }
    }

    return { isValid: true };
  },

  inputSections: [
    {
      title: UI_STRINGS.CONNECTING_MEMBERS,
      fields: [
        {
          key: "connectivity",
          label: UI_STRINGS.CONNECTIVITY,
          type: "connectivitySelect",
          imageSource: connectivityImage
        },
        {
          key: "column_section",
          label: UI_STRINGS.COLUMN_SECTION,
          type: "select",
          options: "columnList",
          conditionalDisplay: (extraState, inputs) => {
            const connectivity = inputs?.connectivity;
            return connectivity === CONN_CFBW || connectivity === CONN_CWBW;
          }
        },
        {
          key: "beam_section",
          label: UI_STRINGS.BEAM_SECTION,
          type: "select",
          options: "beamList",
          conditionalDisplay: (extraState, inputs) => {
            const connectivity = inputs?.connectivity;
            return connectivity === CONN_CFBW || connectivity === CONN_CWBW;
          }
        },
        {
          key: "primary_beam",
          label: "Primary Beam Section",
          type: "select",
          options: "beamList",
          conditionalDisplay: (extraState, inputs) => inputs?.connectivity === "Beam-Beam"
        },
        {
          key: "secondary_beam",
          label: "Secondary Beam Section",
          type: "select",
          options: "beamList",
          conditionalDisplay: (extraState, inputs) => inputs?.connectivity === "Beam-Beam"
        },
        {
          key: "material", customMaterial: "connector",
          label: UI_STRINGS.MATERIAL,
          type: "select",
          options: "materialList",
        }
      ]
    },
    {
      title: UI_STRINGS.FACTORED_LOADS,
      fields: [
        { key: "load_shear", label: UI_STRINGS.SHEAR_FORCE, type: "number", required: true },
        { key: "load_axial", label: UI_STRINGS.AXIAL_FORCE, type: "number", required: false }
      ]
    },
    {
      title: UI_STRINGS.BOLT,
      fields: [
        {
          key: "bolt_diameter",
          label: UI_STRINGS.DIAMETER,
          type: "customizable",
          selectionKey: "boltDiameterSelect",
          modalKey: "boltDiameter",
          dataSource: "boltDiameterList"
        },
        {
          key: "bolt_type",
          label: UI_STRINGS.TYPE,
          type: "select",
          options: [
            { value: "Bearing_Bolt", label: "Bearing Bolt" },
            { value: "Friction_Grip_Bolt", label: "Friction Grip Bolt" }
          ]
        },
        {
          key: "bolt_grade",
          label: UI_STRINGS.PROPERTY_CLASS,
          type: "customizable",
          selectionKey: "propertyClassSelect",
          modalKey: "propertyClass",
          dataSource: "propertyClassList"
        }
      ]
    },
    {
      title: UI_STRINGS.PLATE,
      fields: [
        {
          key: "plate_thickness",
          label: UI_STRINGS.THICKNESS,
          type: "customizable",
          selectionKey: "thicknessSelect",
          modalKey: "plateThickness",
          dataSource: "thicknessList"
        }
      ]
    }
  ]
};

finPlateConfig.buildSubmissionParams = makePayloadBuilder(KEY_DISP_FINPLATE, {
  ...SHEAR_BUILDER,
  hook: (params, { inputs, lists }) => {
    // The first choice of the list is what the connectivity dropdown shows before one is picked.
    const connectivity = inputs.connectivity || lists?.connectivityList?.[0];
    return {
      ...params,
      ...shearSections(inputs, !isBeamToColumn(connectivity)),
      [KEY_CONN]: connectivity,
      [KEY_TYP]: inputs.bolt_type.replaceAll("_", " "),
      [KEY_AXIAL]: inputs.load_axial || "0",
      [KEY_SHEAR]: inputs.load_shear || "",
    };
  },
})(finPlateConfig);

applyFieldLists(finPlateConfig);