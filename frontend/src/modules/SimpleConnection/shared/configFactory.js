import {
    KEY_MODULE, KEY_AXIAL, KEY_AXIAL_FORCE, KEY_PLATE1_THICKNESS,
    KEY_PLATE2_THICKNESS, KEY_PLATE_WIDTH, KEY_WELD_SIZE, KEY_COVER_PLATE,
    KEY_DISP_COVER_PLT, KEY_DISP_PLATE1_THICKNESS, KEY_DISP_PLATE_WIDTH, KEY_DISP_PLATE2_THICKNESS,
    KEY_D, KEY_TYP, KEY_GRD, KEY_DESIGN_FOR,
    KEY_DISP_WELD_SIZE, KEY_DP_WELD_TYPE, KEY_DP_WELD_FAB,
} from "../../../constants/generated/coreKeys";
import { validateSimpleConnectionInputs } from "./validation";
import { validateRequiredFields } from "../../shared/utils/validation";
import { MATERIAL_CORE_KEYS, PREF_CORE_KEYS } from "../../shared/config/prefCoreKeys";
import { prefText } from "../../shared/utils/prefValue";
import { listValue, makePayloadBuilder } from "../../shared/utils/buildPayload";
import { applyFieldLists } from "../../shared/utils/fieldLists";

// "All" before the list has loaded sends the values picked so far, when they are a list.
function listOrPicked(all, fullList, picked) {
    const notLoaded = all && !fullList?.length;
    if (notLoaded && !Array.isArray(picked)) return [];
    return listValue(all && !notLoaded, fullList, picked);
}

/** @typedef {typeof import("../../../constants/generated/coreKeys")} CoreKeys */

// Shared shape for the 4 SimpleConnection bolted configs (butt/lap joint bolted).
// Butt joint adds a "Cover Plate" splice the lap joint doesn't have (a real
// structural difference, not just a label) — captured with hasCoverPlate
// rather than unified away.
/**
 * The module ids are what `npm run typecheck` checks the request against.
 *
 * @param {{
 *   designType: CoreKeys["KEY_DISP_BUTTJOINTBOLTED"] | CoreKeys["KEY_DISP_LAPJOINTBOLTED"],
 *   [option: string]: any,
 * }} options
 */
export function makeSimpleConnectionBoltedConfig({ defaultProjectName, designType, hasCoverPlate }) {
    const config = {
        defaultProjectName,
        designType,
        cameraKey: "Connection",
        cadOptions: hasCoverPlate
            ? ["Model", "Plate 1", "Plate 2", "Cover Plate", "Bolts"]
            : ["Model", "Plate 1", "Plate 2", "Bolts"],

        defaultInputs: {
            axial_force: "60",
            module: designType,
            plate1_thickness: [],
            plate2_thickness: [],
            bolt_diameter: [],
            bolt_grade: [],
            bolt_type: "Bearing Bolt",
            plate_width: "200",
            material: "E 250 (Fe 410 W)A",
            ...(hasCoverPlate ? { cover_plate: "Single-Cover" } : {}),
            design_for: "Tension",
        },

        // Every form field and the core key(s) it feeds; null for a field that feeds none.
        // The test in src/test/coreKeyMap.test.js checks this against buildSubmissionParams.
        coreKeys: /** @type {const} */ ({
            ...PREF_CORE_KEYS,
            ...MATERIAL_CORE_KEYS,
            module: KEY_MODULE,
            // The builder sends the axial load as Load.Axial; the desktop .osi writes Load.Axial.Force.
            axial_force: [KEY_AXIAL, KEY_AXIAL_FORCE],
            plate1_thickness: KEY_PLATE1_THICKNESS,
            plate2_thickness: KEY_PLATE2_THICKNESS,
            plate_width: KEY_PLATE_WIDTH,
            bolt_diameter: KEY_D,
            bolt_grade: KEY_GRD,
            bolt_type: KEY_TYP,
            // Set next to material when the dock material changes, but the builder never sends it.
            connector_material: null,
            ...(hasCoverPlate ? /** @type {const} */ ({ cover_plate: KEY_COVER_PLATE }) : {}),
        }),

        inputSections: [
            {
                title: "Connecting Members",
                fields: [
                    {
                        key: "material", customMaterial: "connector",
                        label: "Material",
                        type: "select",
                        options: "materialList",
                    },
                    {
                        key: "plate1_thickness",
                        label: KEY_DISP_PLATE1_THICKNESS,
                        type: "select",
                        options: "thicknessList",
                    },
                    {
                        key: "plate2_thickness",
                        label: KEY_DISP_PLATE2_THICKNESS,
                        type: "select",
                        options: "thicknessList",
                    },
                    { key: "plate_width", label: KEY_DISP_PLATE_WIDTH, type: "number" },
                    ...(hasCoverPlate ? [{
                        key: "cover_plate",
                        label: KEY_DISP_COVER_PLT,
                        type: "select",
                        options: 'coverPlateList',
                    }] : []),
                ]
            },
            {
                title: "Factored Loads",
                fields: [{ key: "axial_force", label: "Axial Force (kN)", type: "number", required: false }]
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
        ],
    };

    config.buildSubmissionParams = makePayloadBuilder(designType, {
        lists: listOrPicked,
        skip: [
            "weld_fab",
            "weld_material_grade",
            "detailing_gap",
            "detailing_corr_status",
            "design_method",
            "design_for",
            "supported_material",
            "supporting_material",
            ...(hasCoverPlate ? [] : [/** @type {const} */ ("detailing_packing_plate")]),
        ],
        hook: (params, { inputs }) => ({
            ...params,
            [KEY_AXIAL]: String(inputs.axial_force || "0"),
            [KEY_DESIGN_FOR]: String(inputs.design_for),
        }),
    })(config);

    config.validateInputs = (inputs, extraState, _lists, selectionStates) => {
        const requiredCheck = validateRequiredFields(config.inputSections, inputs, extraState, selectionStates);
        if (!requiredCheck.isValid) return requiredCheck;
        return validateSimpleConnectionInputs(inputs, { moduleType: 'bolted' });
    };

    return applyFieldLists(config);
}

// Shared shape for the 4 SimpleConnection welded configs (butt/lap joint welded).
// Same hasCoverPlate axis as the bolted pair: butt-welded has a cover plate and
// sends the packing plate choice when the user saved one.
/**
 * The module ids are what `npm run typecheck` checks the request against.
 *
 * @param {{
 *   designType: CoreKeys["KEY_DISP_BUTTJOINTWELDED"] | CoreKeys["KEY_DISP_LAPJOINTWELDED"],
 *   [option: string]: any,
 * }} options
 */
export function makeSimpleConnectionWeldedConfig({ defaultProjectName, designType, hasCoverPlate }) {
    const config = {
        defaultProjectName,
        designType,
        cameraKey: "Connection",
        cadOptions: hasCoverPlate
            ? ["Model", "Plate 1", "Plate 2", "Cover Plate", "Welds"]
            : ["Model", "Plate 1", "Plate 2", "Welds"],

        defaultInputs: {
            axial_force: "40",
            module: designType,
            plate1_thickness: [],
            plate2_thickness: [],
            weld_size: [],
            plate_width: "200",
            material: "E 250 (Fe 410 W)A",
            ...(hasCoverPlate ? { cover_plate: "Single-Cover" } : {}),
            design_for: "Tension",
        },

        // Every form field and the core key(s) it feeds; null for a field that feeds none.
        // The test in src/test/coreKeyMap.test.js checks this against buildSubmissionParams.
        coreKeys: /** @type {const} */ ({
            ...PREF_CORE_KEYS,
            ...MATERIAL_CORE_KEYS,
            module: KEY_MODULE,
            // The builder sends the axial load as Load.Axial; the desktop .osi writes Load.Axial.Force.
            axial_force: [KEY_AXIAL, KEY_AXIAL_FORCE],
            plate1_thickness: KEY_PLATE1_THICKNESS,
            plate2_thickness: KEY_PLATE2_THICKNESS,
            plate_width: KEY_PLATE_WIDTH,
            weld_size: KEY_WELD_SIZE,
            // The builder sends the shop/field weld choice as Weld.Type; the desktop .osi calls it Weld.Fab.
            weld_fab: [KEY_DP_WELD_TYPE, KEY_DP_WELD_FAB],
            // Set next to material when the dock material changes, but the builder never sends it.
            connector_material: null,
            ...(hasCoverPlate ? /** @type {const} */ ({ cover_plate: KEY_COVER_PLATE }) : {}),
        }),

        inputSections: [
            {
                title: "Connecting Members",
                fields: [
                    {
                        key: "plate1_thickness",
                        label: KEY_DISP_PLATE1_THICKNESS,
                        type: "select",
                        options: "thicknessList",
                    },
                    {
                        key: "plate2_thickness",
                        label: KEY_DISP_PLATE2_THICKNESS,
                        type: "select",
                        options: "thicknessList",
                    },
                    { key: "plate_width", label: KEY_DISP_PLATE_WIDTH, type: "number" },
                    {
                        key: "material", customMaterial: "connector",
                        label: "Material",
                        type: "select",
                        options: "materialList",
                    },
                    ...(hasCoverPlate ? [{
                        key: "cover_plate",
                        label: KEY_DISP_COVER_PLT,
                        type: "select",
                        options: 'coverPlateList',
                    }] : []),
                ]
            },
            {
                title: "Factored Loads",
                fields: [{ key: "axial_force", label: "Axial Force (kN)", type: "number", required: false }]
            },
            {
                title: "Weld",
                fields: [
                    {
                        key: "weld_size",
                        label: KEY_DISP_WELD_SIZE,
                        type: "customizable",
                        selectionKey: "weldSizeSelect",
                        modalKey: "weldSelect",
                        dataSource: "weldSizeList"
                    }
                ]
            }
        ],
    };

    config.buildSubmissionParams = makePayloadBuilder(designType, {
        lists: listOrPicked,
        skip: [
            "bolt_tension_type",
            "bolt_hole_type",
            "bolt_slip_factor",
            "detailing_gap",
            "detailing_corr_status",
            "design_method",
            "design_for",
            "supported_material",
            "supporting_material",
            ...(hasCoverPlate ? [] : [/** @type {const} */ ("detailing_packing_plate")]),
        ],
        hook: (params, { inputs }) => ({
            ...params,
            [KEY_AXIAL]: String(inputs.axial_force || "0"),
            [KEY_DESIGN_FOR]: String(inputs.design_for),
            [KEY_DP_WELD_TYPE]: prefText(inputs.weld_fab),
        }),
    })(config);

    config.validateInputs = (inputs, extraState, _lists, selectionStates) => {
        const requiredCheck = validateRequiredFields(config.inputSections, inputs, extraState, selectionStates);
        if (!requiredCheck.isValid) return requiredCheck;
        return validateSimpleConnectionInputs(inputs, { moduleType: 'welded' });
    };

    return applyFieldLists(config);
}
