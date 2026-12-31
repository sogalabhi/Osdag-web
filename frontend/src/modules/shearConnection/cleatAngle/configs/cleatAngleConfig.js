import { UI_STRINGS } from '../../../../constants/UIStrings';

import { validateRequiredFields } from '../../../shared/utils/validation';
import { MATERIAL_CORE_KEYS, PREF_CORE_KEYS } from '../../../shared/config/prefCoreKeys';
import { connectivityImage } from '../../../shared/config/connectionImages';
import {
  CONN_CFBW,
  CONN_CWBW,
  KEY_ANGLE_LIST,
  KEY_CONN,
  KEY_CONNECTOR_MATERIAL,
  KEY_D,
  KEY_DISP_CLEATANGLE,
  KEY_GRD,
  KEY_MATERIAL,
  KEY_MODULE,
  KEY_SHEAR,
  KEY_SUPTDSEC,
  KEY_SUPTNGSEC,
  KEY_TYP,
} from "../../../../constants/generated/coreKeys";
import { makePayloadBuilder } from "../../../shared/utils/buildPayload";
import { SHEAR_BUILDER, shearSections } from "../../../shared/utils/shearPayload";
import { applyFieldLists } from "../../../shared/utils/fieldLists";
export const cleatAngleConfig = {
  designType: KEY_DISP_CLEATANGLE,
  cameraKey: "CleatAngle",
  cadOptions: ["Model", "Beam", "Column", "CleatAngle"],

  defaultInputs: {
    // See finPlateConfig.js's identical comment on why this stays hardcoded
    // (required-field validation checks raw inputs.connectivity) alongside
    // the array[0]-derived fallback in buildSubmissionParams below.
    connectivity: CONN_CFBW,
    bolt_diameter: [],
    bolt_grade: [],
    bolt_type: "Bearing Bolt",
    material: "E 250 (Fe 410 W)A",
    load_shear: "20",
    beam_section: "MB 300",
    column_section: "HB 150", 
    primary_beam: "MB 300",
    secondary_beam: "MB 300",
    cleat_section: [],
    module: KEY_DISP_CLEATANGLE,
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
    load_shear: KEY_SHEAR,
    // The cleat angle list goes out as the angle list.
    cleat_section: KEY_ANGLE_LIST,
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
    const requiredCheck = validateRequiredFields(cleatAngleConfig.inputSections, inputs, extraState, selectionStates);
    if (!requiredCheck.isValid) return requiredCheck;

    const allSelected = selectionStates?.cleatSectionSelect === 'All';
    const optionsList = lists?.angleList || [];
    const selectedList = Array.isArray(inputs.cleat_section) ? inputs.cleat_section : [];

    // Accept 'All' if the full options list is present and non-empty. Accept Customized if at least one chosen item.
    if (
      (allSelected && optionsList.length === 0) ||
      (!allSelected && selectedList.length === 0)
    ) {
      return { isValid: false, message: "Please select at least one section from the cleat section list" };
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
          imageSource: connectivityImage,
          onChange: (value, { inputs, setInputs }) => {
            setInputs({ ...inputs, connectivity: value });
          }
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
          label: UI_STRINGS.PRIMARY_BEAM,
          type: "select", 
          options: "beamList",
          conditionalDisplay: (extraState, inputs) => {
            const connectivity = inputs?.connectivity;
            return connectivity === "Beam-Beam";
          }
        },
        {
          key: "secondary_beam",
          label: UI_STRINGS.SECONDARY_BEAM,
          type: "select",
          options: "beamList", 
          conditionalDisplay: (extraState, inputs) => {
            const connectivity = inputs?.connectivity;
            return connectivity === "Beam-Beam";
          }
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
        { key: "load_shear", label: UI_STRINGS.SHEAR_FORCE, type: "number", required: true }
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
      title: "Cleat Angle",
      fields: [
        {
          key: "cleat_section",
          label: "Cleat Section",
          type: "customizable",
          selectionKey: "cleatSectionSelect",
          modalKey: "cleatSection",
          dataSource: "angleList" // Use the same as previous angle_list
        }
      ]
    }
  ]
};

cleatAngleConfig.buildSubmissionParams = makePayloadBuilder(KEY_DISP_CLEATANGLE, {
  ...SHEAR_BUILDER,
  hook: (params, { inputs, lists }) => {
    // The first choice of the list is what the connectivity dropdown shows before one is picked.
    const connectivity = inputs.connectivity || lists?.connectivityList?.[0];
    return {
      ...params,
      ...shearSections(inputs, connectivity === "Beam-Beam"),
      [KEY_CONN]: connectivity,
      [KEY_TYP]: inputs.bolt_type.replaceAll("_", " "),
      [KEY_SHEAR]: inputs.load_shear || "",
    };
  },
})(cleatAngleConfig);

applyFieldLists(cleatAngleConfig);
