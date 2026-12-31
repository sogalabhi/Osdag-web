
import { validateRequiredFields } from '../../shared/utils/validation';
import { MATERIAL_CORE_KEYS, PREF_CORE_KEYS } from '../../shared/config/prefCoreKeys';
import { endPlateTypeImage } from '../../shared/config/connectionImages';
import {
  KEY_AXIAL,
  KEY_CONN,
  KEY_D,
  KEY_DISP_BB_EP_SPLICE,
  KEY_DISP_CONN,
  KEY_ENDPLATE_TYPE,
  KEY_GRD,
  KEY_MODULE,
  KEY_MOMENT,
  KEY_PLATETHK,
  KEY_SHEAR,
  KEY_SUPTDSEC,
  KEY_TYP,
  KEY_WELD_TYPE,
} from "../../../constants/generated/coreKeys";
import { RAW_VALUES, makePayloadBuilder } from "../../shared/utils/buildPayload";
import { applyFieldLists } from "../../shared/utils/fieldLists";
// An end plate type outside this list goes out as the first one.
const END_PLATE_TYPES = [
  "Flushed - Reversible Moment",
  "Extended One Way - Irreversible Moment",
  "Extended Both Ways - Reversible Moment",
];

export const beamBeamEndPlateConfig = {
  defaultProjectName: "Beam Beam End Plate Connection",
  designType: KEY_DISP_BB_EP_SPLICE,
  cameraKey: KEY_DISP_BB_EP_SPLICE,
  cadOptions: ["Model", "Beam", "Connector"],
  
  defaultInputs: {
    bolt_diameter: [],
    bolt_grade: [],
    bolt_type: "Bearing Bolt",
    connectivity: "Coplanar Tension-Compression Flange",
    plate_thickness: [],
    load_axial: "100",
    load_moment: "100",
    load_shear: "100",
    material: "E 250 (Fe 410 W)A",
    supported_designation: "WPB 900 X 300 X 291.46",
    module: KEY_DISP_BB_EP_SPLICE,
    weld_type: "Groove Weld",
  },

  // Every form field and the core key(s) it feeds; null for a field that feeds none.
  // The test in src/test/coreKeyMap.test.js checks this against what buildSubmissionParams sends.
  coreKeys: /** @type {const} */ ({
    ...PREF_CORE_KEYS,
    ...MATERIAL_CORE_KEYS,
    module: KEY_MODULE,
    // Sent twice: as Connectivity and under the display label "Connectivity *".
    connectivity: [KEY_CONN, KEY_DISP_CONN],
    bolt_diameter: KEY_D,
    bolt_grade: KEY_GRD,
    bolt_type: KEY_TYP,
    plate_thickness: KEY_PLATETHK,
    load_axial: KEY_AXIAL,
    load_moment: KEY_MOMENT,
    load_shear: KEY_SHEAR,
    weld_type: KEY_WELD_TYPE,
    endPlateType: KEY_ENDPLATE_TYPE,
    supported_designation: KEY_SUPTDSEC,
    // The dock material is Material. The Beam Section tab of Additional Inputs (supported_material) is the
    // supported section's material and the Connector tab (connector_material) is Connector.Material; both are
    // the spread's one-to-one rows, which default to the dock material.
  }),

  validateInputs: (inputs, extraState, _lists, selectionStates) => {
    const requiredCheck = validateRequiredFields(beamBeamEndPlateConfig.inputSections, inputs, extraState, selectionStates);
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
            { value: "Coplanar Tension-Compression Flange", label: "Coplanar Tension-Compression Flange" },
            { value: "Coplanar Tension Flange", label: "Coplanar Tension Flange" },
            { value: "Coplanar Compression Flange", label: "Coplanar Compression Flange" }
          ]
        },
        {
          key: "endPlateType",
          label: "End Plate Type",
          type: "endPlateSelect",
          imageSource: endPlateTypeImage,
          options: END_PLATE_TYPES
        },
        {
          key: "supported_designation",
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
    },
    {
      title: "Weld",
      fields: [
        {
          key: "weld_type",
          label: "Type",
          type: "select",
          options: [
            { value: "Groove Weld", label: "Groove Weld" }
          ]
        }
      ]
    }
  ]
};

beamBeamEndPlateConfig.buildSubmissionParams = makePayloadBuilder(KEY_DISP_BB_EP_SPLICE, {
  ...RAW_VALUES,
  skip: ["supporting_material", "detailing_packing_plate", "design_for"],
  hook: (params, { inputs }) => ({
    ...params,
    [KEY_DISP_CONN]: inputs.connectivity,
    [KEY_CONN]: inputs.connectivity,
    [KEY_ENDPLATE_TYPE]: END_PLATE_TYPES.includes(inputs.endPlateType) ? inputs.endPlateType : END_PLATE_TYPES[0],
    [KEY_TYP]: inputs.bolt_type.replaceAll("_", " "),
    [KEY_AXIAL]: inputs.load_axial || "0",
    [KEY_MOMENT]: inputs.load_moment || "",
    [KEY_SHEAR]: inputs.load_shear || "",
  }),
})(beamBeamEndPlateConfig);

applyFieldLists(beamBeamEndPlateConfig);