import { validateRequiredFields } from '../../shared/utils/validation';
import { MATERIAL_CORE_KEYS, PREF_CORE_KEYS } from '../../shared/config/prefCoreKeys';
import {
  KEY_AXIAL,
  KEY_CONN,
  KEY_D,
  KEY_DISP_COLUMNENDPLATE,
  KEY_GRD,
  KEY_MODULE,
  KEY_MOMENT,
  KEY_PLATETHK,
  KEY_SECSIZE,
  KEY_SEC_MATERIAL,
  KEY_SHEAR,
  KEY_SUPTDSEC,
  KEY_TYP,
  KEY_WELD_TYPE,
} from "../../../constants/generated/coreKeys";
import { RAW_VALUES, makePayloadBuilder } from "../../shared/utils/buildPayload";
import { applyFieldLists } from "../../shared/utils/fieldLists";

export const columnColumnEndPlateConfig = {
  defaultProjectName: "Column Column End Plate Connection",
  designType: KEY_DISP_COLUMNENDPLATE,
  cameraKey: "ColumnColumnEndPlate",
  cadOptions: ["Model", "Column", "Connector"],
  
  defaultInputs: {
    bolt_diameter: [],
    bolt_grade: [],
    bolt_type: "Bearing Bolt",
    connectivity: "Flush End Plate",
    plate_thickness: [],
    load_axial: "100",
    load_moment: "100",
    load_shear: "100",
    material: "E 250 (Fe 410 W)A",
    supported_designation: "UC 305 x 305 x 118",
    module: KEY_DISP_COLUMNENDPLATE,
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
    // One column section is sent as both the section size and the supported section.
    supported_designation: [KEY_SECSIZE, KEY_SUPTDSEC],
    // The dock material is Material. The Column Section tab of Additional Inputs (supporting_material) is the
    // column's material, Member.Material; the Connector tab (connector_material) is Connector.Material.
    supporting_material: KEY_SEC_MATERIAL,
  }),

  validateInputs: (inputs, extraState, _lists, selectionStates) => {
    const requiredCheck = validateRequiredFields(columnColumnEndPlateConfig.inputSections, inputs, extraState, selectionStates);
    if (!requiredCheck.isValid) return requiredCheck;

    if (!inputs.supported_designation || 
        inputs.supported_designation === "Select Section" || 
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
            { value: "Flush End Plate", label: "Flush End Plate" },
            { value: "Extended Both Ways", label: "Extended Both Ways" }
          ]
        },
        {
          key: "supported_designation",
          label: "Column Section",
          type: "select",
          options: "columnList",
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
            { value: "Bearing Bolt", label: "Bearing Bolt" },
            { value: "Friction Grip Bolt", label: "Friction Grip Bolt" }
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
    }
  ]
};

columnColumnEndPlateConfig.buildSubmissionParams = makePayloadBuilder(KEY_DISP_COLUMNENDPLATE, {
  ...RAW_VALUES,
  skip: ["supported_material", "detailing_packing_plate", "design_for"],
  hook: (params, { inputs }) => ({
    ...params,
    [KEY_SECSIZE]: inputs.supported_designation,
    [KEY_SUPTDSEC]: inputs.supported_designation,
    [KEY_TYP]: inputs.bolt_type.replaceAll("_", " "),
    [KEY_AXIAL]: inputs.load_axial || "0",
    [KEY_MOMENT]: inputs.load_moment || "",
    [KEY_SHEAR]: inputs.load_shear || "",
  }),
})(columnColumnEndPlateConfig);

applyFieldLists(columnColumnEndPlateConfig);