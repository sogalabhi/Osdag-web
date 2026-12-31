import ANGLES from "../../../assets/CompressionMember/bA.png";
import BACK_TO_BACK_ANGLES from "../../../assets/CompressionMember/bBBA.png";
import STAR_ANGLES from "../../../assets/CompressionMember/bSA.png";
import CHANNELS from "../../../assets/CompressionMember/bC.png";
import BACK_TO_BACK_CHANNELS from "../../../assets/CompressionMember/bBBC.png";
import ErrorImg from "../../../assets/notSelected.png";
import FIXED_FIXED from "../../../assets/CompressionMember/RRRRstrut.png";
import FIXED_HINGED from "../../../assets/CompressionMember/RFRFstrut.png";
import HINGED_FIXED from "../../../assets/CompressionMember/RRRFstrut.png";

import { validateRequiredFields } from '../../shared/utils/validation';
import { MATERIAL_CORE_KEYS, PREF_CORE_KEYS } from "../../shared/config/prefCoreKeys";
import {
  KEY_AXIAL,
  KEY_D,
  KEY_DISP_STRUT_BOLTED_END_GUSSET,
  KEY_END1,
  KEY_END2,
  KEY_GRD,
  KEY_LENGTH,
  KEY_LOCATION,
  KEY_MATERIAL,
  KEY_MODULE,
  KEY_PLATETHK,
  KEY_SECSIZE,
  KEY_SEC_MATERIAL,
  KEY_SEC_PROFILE,
  KEY_TYP,
} from "../../../constants/generated/coreKeys";
import { WEB_IS_LEG_LOADED } from "../../../constants/generated/webKeys";
import { asIs, makePayloadBuilder } from "../../shared/utils/buildPayload";
import { strutList } from "./strutLists";
import { applyFieldLists } from "../../shared/utils/fieldLists";
export const strutsBoltedConfig = {
  designType: KEY_DISP_STRUT_BOLTED_END_GUSSET,
  cameraKey: "CompressionMember",
  cadOptions: ["Model", "Member", "Plate"],

  defaultInputs: {
    bolt_diameter: [],
    bolt_grade: [],
    bolt_type: "Bearing Bolt",
    section_profile: "Angles",
    location: "Long Leg",
    is_leg_loaded: "Yes",
    length: "3000",
    axial_force: "100",
    module: KEY_DISP_STRUT_BOLTED_END_GUSSET,
    plate_thickness: [],
    section_designation: [],
    material: "E 250 (Fe 410 W)A",
    member_designation: "All",
    end_condition_1: "Hinged",
    end_condition_2: "Hinged",
  },

  // Every form field and the core key(s) it feeds; null for a field that feeds none.
  // The test in src/test/coreKeyMap.test.js checks this against what buildSubmissionParams sends.
  coreKeys: /** @type {const} */ ({
    ...PREF_CORE_KEYS,
    ...MATERIAL_CORE_KEYS,
    module: KEY_MODULE,
    bolt_diameter: KEY_D,
    bolt_grade: KEY_GRD,
    bolt_type: KEY_TYP,
    plate_thickness: KEY_PLATETHK,
    // The .osi loader also maps "Section.Profile" and "Section Profile" (the latter is the constant
    // with the odd Plate Girder name) onto this field, so it declares them although the builder sends Member.Profile.
    section_profile: KEY_SEC_PROFILE,
    location: KEY_LOCATION,
    section_designation: KEY_SECSIZE,
    length: KEY_LENGTH,
    axial_force: KEY_AXIAL,
    end_condition_1: KEY_END1,
    end_condition_2: KEY_END2,
    // The dock material is Material; supported_material is the section tab of Additional Inputs, sent as the member material.
    material: KEY_MATERIAL,
    supported_material: KEY_SEC_MATERIAL,
    // Sent under the bare name "is_leg_loaded", which the core reads by literal name: a web key.
    is_leg_loaded: WEB_IS_LEG_LOADED,
    // member_designation is a leftover default; the images are only pictures.
    member_designation: null,
    profile_image: null,
    end_condition_image: null,
  }),

  // Helper function to get section image based on profile
  getSectionImage: (profile) => {
    switch (profile) {
      case "Angles":
        return ANGLES;
      case "Back to Back Angles":
        return BACK_TO_BACK_ANGLES;
      case "Star Angles":
        return STAR_ANGLES;
      case "Channels":
        return CHANNELS;
      case "Back to Back Channels":
        return BACK_TO_BACK_CHANNELS;
      default:
        return ErrorImg;
    }
  },

  // Helper function to get end condition image based on end1 and end2
  getEndConditionImage: (end1, end2) => {
    if (end1 === "Fixed" && end2 === "Fixed") {
      return FIXED_FIXED;
    } else if (end1 === "Fixed" && end2 === "Hinged") {
      return FIXED_HINGED;
    } else if (end1 === "Hinged" && end2 === "Fixed") {
      return HINGED_FIXED;
    } else if (end1 === "Hinged" && end2 === "Hinged") {
      return FIXED_HINGED;
    } else if (end1 === "Fixed" && end2 === "Free") {
      return FIXED_FIXED;
    }
    // Default: Fixed-Fixed
    return FIXED_FIXED;
  },

  validateInputs: (inputs, extraState, _lists, selectionStates) => {
    const requiredCheck = validateRequiredFields(strutsBoltedConfig.inputSections, inputs, extraState, selectionStates);
    if (!requiredCheck.isValid) return requiredCheck;

    if (!inputs.section_profile) {
      return { isValid: false, message: "Please select a Section Profile." };
    }
    if (!inputs.length ) {
      return { isValid: false, message: "Please enter valid Length and Axial Force." };
    }
    return { isValid: true };
  },

  // Helper function to get location options based on profile
  getLocationOptions: (profile) => {
    if (profile && profile.includes("Angle")) {
      return [
        { value: "Long Leg", label: "Long Leg" },
        { value: "Short Leg", label: "Short Leg" }
      ];
    }
    return [{ value: "Web", label: "Web" }];
  },

  // Helper function to get section list based on profile
  getDynamicSectionList: (profile, angleList, channelList) => {
    if (profile && profile.includes("Angle")) {
      return angleList || [];
    }
    if (profile && profile.includes("Channel")) {
      return channelList || [];
    }
    return [];
  },



  inputSections: [
    {
      title: "Section Data",
      fields: [
        {
          key: "section_profile",
          label: "Section Profile",
          type: "sectionProfileList",
          resets: ["section_designation"],
          onChange: (value, { setInputs, setExtraState }) => {
            const imageSource = strutsBoltedConfig.getSectionImage(value);
            setExtraState((extState) => ({
              ...extState,
              selectedProfile: value,
              imageSource: imageSource
            }));
            setInputs((inps) => ({
              ...inps,
              section_profile: value,
              section_designation: [],
              location: strutsBoltedConfig.getLocationOptions(value)[0]?.value || "Long Leg"
            }));
          }
        },
        {
          key: "profile_image",
          label: "",
          type: "image",
          conditionalDisplay: () => true,
          imageSource: (extraState) => extraState?.imageSource || ANGLES,
          height: "100px",
          width: "100px"
        },
        {
          key: "location",
          label: "Conn_Location",
          type: "dynamicSelect",
          getOptions: (inputs) => {
            return strutsBoltedConfig.getLocationOptions(inputs.section_profile);
          }
        },
        {
          key: "is_leg_loaded",
          label: "Loaded through one leg",
          type: "select",
          options: [
            { value: "Yes", label: "Yes" },
            { value: "No", label: "No" }
          ]
        },
        {
          key: "section_designation",
          label: "Section Designation",
          type: "customizable",
          selectionKey: "sectionDesignationSelect",
          modalKey: "sectionDesignation",
          getDynamicDataSource: (inputs, contextData) => {
            return strutsBoltedConfig.getDynamicSectionList(
              inputs.section_profile,
              contextData.angleList,
              contextData.channelList
            );
          }
        },
        {
          key: "material", customMaterial: "connector",
          label: "Material",
          type: "select",
          options: "materialList",
        },
        {
          key: "length",
          label: "Length (mm)",
          type: "number"
        }
      ]
    },
    {
      title: "End Conditions",
      fields: [
        {
          key: "end_condition_1",
          label: "End 1 Condition",
          type: "select",
          options: [
            { value: "Fixed", label: "Fixed" },
            { value: "Hinged", label: "Hinged" }
          ],
        },
        {
          key: "end_condition_2",
          label: "End 2 Condition",
          type: "select",
          options: [
            { value: "Fixed", label: "Fixed" },
            { value: "Hinged", label: "Hinged" }
          ],
        },
        {
          key: "end_condition_image",
          label: "",
          type: "image",
          conditionalDisplay: () => true,
          imageSource: (extraState, inputs) => {
            const end1 = inputs?.end_condition_1 || "Hinged";
            const end2 = inputs?.end_condition_2 || "Hinged";
            return strutsBoltedConfig.getEndConditionImage(end1, end2);
          },
          height: "120px",
          width: "180px"
        }
      ]
    },
    {
      title: "Factored Loads",
      fields: [
        { key: "axial_force", label: "Axial Force (kN)", type: "number" }
      ]
    },
    {
      title: "Bolt",
      fields: [
        {
          key: "bolt_diameter",
          label: "Diameter (mm)",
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
      title: "Plate",
      fields: [
        {
          key: "plate_thickness",
          label: "Thickness (mm)",
          type: "customizable",
          selectionKey: "thicknessSelect",
          modalKey: "plateThickness",
          dataSource: "thicknessList"
        }
      ]
    }
  ]
};

strutsBoltedConfig.buildSubmissionParams = makePayloadBuilder(KEY_DISP_STRUT_BOLTED_END_GUSSET, {
  plain: asIs,
  lists: strutList,
  skip: ["weld_fab", "weld_material_grade", "detailing_packing_plate", "design_for", "supporting_material"],
  hook: (params, { inputs }) => ({
    ...params,
    [KEY_LENGTH]: String(inputs.length),
    [KEY_AXIAL]: String(inputs.axial_force),
  }),
})(strutsBoltedConfig);

applyFieldLists(strutsBoltedConfig);
