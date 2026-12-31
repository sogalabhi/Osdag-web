
import { validateRequiredFields } from '../../shared/utils/validation';
import { MATERIAL_CORE_KEYS, PREF_CORE_KEYS } from '../../shared/config/prefCoreKeys';
import { beamColumnEndPlateImage } from '../../shared/config/connectionImages';
import {
  CONN_CFBW,
  CONN_CWBW,
  KEY_AXIAL,
  KEY_CONN,
  KEY_D,
  KEY_DISP_BCENDPLATE,
  KEY_ENDPLATE_TYPE,
  KEY_GRD,
  KEY_MODULE,
  KEY_MOMENT,
  KEY_PLATETHK,
  KEY_SHEAR,
  KEY_SUPTDSEC,
  KEY_SUPTNGSEC,
  KEY_TYP,
  KEY_WELD_TYPE,
} from "../../../constants/generated/coreKeys";
import { RAW_VALUES, makePayloadBuilder } from "../../shared/utils/buildPayload";
import { applyFieldLists } from "../../shared/utils/fieldLists";
export const beamToColumnEndPlateConfig = {
  defaultProjectName: "Beam to Column End Plate Connection",
  designType: KEY_DISP_BCENDPLATE,
  cameraKey: KEY_DISP_BCENDPLATE,
  cadOptions: ["Model", "Beam", "Column", "Connector"],
  
  defaultInputs: {
    bolt_diameter: [],
    bolt_grade: [],
    bolt_type: "Bearing Bolt",
    connectivity: CONN_CFBW,
    plate_thickness: [],
    load_axial: "0",
    load_moment: "2",
    load_shear: "2",
    material: "E 165 (Fe 290)",
    beam_section: "JB 150",
    column_section: "HB 150",
    module: KEY_DISP_BCENDPLATE,
    weld_type: "Groove Weld",
  },

  // Every form field and the core key(s) it feeds; null for a field that feeds none.
  // The test in src/test/coreKeyMap.test.js checks this against what buildSubmissionParams sends.
  coreKeys: /** @type {const} */ ({
    ...PREF_CORE_KEYS,
    ...MATERIAL_CORE_KEYS,
    module: KEY_MODULE,
    connectivity: KEY_CONN,
    bolt_diameter: KEY_D,
    bolt_grade: KEY_GRD,
    bolt_type: KEY_TYP,
    plate_thickness: KEY_PLATETHK,
    load_axial: KEY_AXIAL,
    load_moment: KEY_MOMENT,
    load_shear: KEY_SHEAR,
    weld_type: KEY_WELD_TYPE,
    endPlateType: KEY_ENDPLATE_TYPE,
    beam_section: KEY_SUPTDSEC,
    column_section: KEY_SUPTNGSEC,
  }),

  validateInputs: (inputs, extraState, _lists, selectionStates) => {
    const requiredCheck = validateRequiredFields(beamToColumnEndPlateConfig.inputSections, inputs, extraState, selectionStates);
    if (!requiredCheck.isValid) return requiredCheck;

    if (!inputs.beam_section || 
        inputs.beam_section === "Select Section" || 
        inputs.load_shear === "") {
      return { isValid: false, message: "Please input all the fields" };
    }
    return { isValid: true };
  },
  inputSections: [
    {
      title: "Connecting Members",
      fields: [
        {
          key: "connectivity",
          label: "Connectivity",
          type: "select",
          options: [
            { value: CONN_CFBW, label: CONN_CFBW },
            { value: CONN_CWBW, label: CONN_CWBW }
          ]
        },
        {
          key: "endPlateType",
          label: "End Plate Type",
          type: "endPlateSelect",
          imageSource: beamColumnEndPlateImage,
          options: [
            "Flushed - Reversible Moment",
            "Extended One Way - Irreversible Moment",
            "Extended Both Ways - Reversible Moment",
          ]
        },
        {
          key: "column_section",
          label: "Column Section",
          type: "select",
          options: "columnList",
          required: true
        },
        {
          key: "beam_section",
          label: "Beam Section",
          type: "select",
          options: "beamList",
          required: true
        },
        {
          key: "material", customMaterial: "connector",
          label: "Material",
          type: "select",
          options: "materialList",
        }
      ]
    },
    {
      title: "Factored Loads",
      fields: [
        { key: "load_shear", label: "Shear Force(kN)", type: "number", required: true },
        { key: "load_moment", label: "Bending Moment (kNm)", type: "number", required: true },
        { key: "load_axial", label: "Axial Force(kN)", type: "number", required: false }
      ]
    },
    {
      title: "Bolt",
      fields: [
        {
          key: "bolt_diameter",
          label: "Diameter(mm)",
          type: "customizable",
          selectionKey: "boltDiameterSelect",
          modalKey: "boltDiameter",
          dataSource: "boltDiameterList"
        },
        {
          key: "bolt_type",
          label: "Type",
          type: "select",
          options: [
            { value: "Bearing_Bolt", label: "Bearing Bolt" },
            { value: "Friction_Grip_Bolt", label: "Friction Grip Bolt" }
          ]
        },
        {
          key: "bolt_grade",
          label: "Property Class",
          type: "customizable",
          selectionKey: "propertyClassSelect",
          modalKey: "propertyClass",
          dataSource: "propertyClassList"
        }
      ]
    },
    {
      title: "End Plate",
      fields: [
        {
          key: "plate_thickness",
          label: "Thickness(mm)",
          type: "customizable",
          selectionKey: "thicknessSelect",
          modalKey: "plateThickness",
          dataSource: "thicknessList"
        }
      ]
    },
    {
      title: "Weld",
      fields: [
        {
          key: "weld_type",
          label: "Type",
          type: "select",
          options: [
            { value: "Groove Weld", label: "Groove Weld" },
            { value: "Fillet Weld", label: "Fillet Weld" }
          ]
        }
      ]
    }
  ]
};

beamToColumnEndPlateConfig.buildSubmissionParams = makePayloadBuilder(KEY_DISP_BCENDPLATE, {
  ...RAW_VALUES,
  skip: ["detailing_packing_plate", "design_for"],
  hook: (params, { inputs }) => ({
    ...params,
    [KEY_ENDPLATE_TYPE]: inputs.endPlateType || "Flushed - Reversible Moment",
    [KEY_TYP]: inputs.bolt_type.replaceAll("_", " "),
    [KEY_AXIAL]: inputs.load_axial || "0",
    [KEY_MOMENT]: inputs.load_moment || "",
    [KEY_SHEAR]: inputs.load_shear || "",
  }),
})(beamToColumnEndPlateConfig);

applyFieldLists(beamToColumnEndPlateConfig);
