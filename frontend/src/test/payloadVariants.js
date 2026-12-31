/**
 * Every payloadParity variant of every module, and the edge cases around them: the module, a label,
 * and the arguments of its `buildSubmissionParams`.
 */
import { MODULES } from "./cases";
import { LISTS, SHEAR_CONNECTIVITY, allSelectedFor, initialExtraState } from "./cases/shared";

/** JSON with the keys of every object in sorted order, the same text for the same payload. */
export const canonicalJson = (value) =>
  JSON.stringify(value, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]]))
      : v, 1);

const selectionKeys = (config) => (config.selectionConfig || []).map((s) => s.inputKey);

/** The form fields that are not customizable lists. */
const scalarFields = (config) => {
  const lists = new Set(selectionKeys(config));
  return [...new Set([...Object.keys(config.coreKeys), ...Object.keys(config.defaultInputs)])].filter(
    (field) => !lists.has(field) && field !== "connectivity",
  );
};

const mapFields = (fields, value) => Object.fromEntries(fields.map((field, index) => [field, value(field, index)]));

// The builders call a string method on these, so they never hold anything but text.
const TEXT_ONLY = new Set(["bolt_type", "section_profile"]);

const picked = (config, value) => mapFields(selectionKeys(config), value);

const emptyLists = Object.fromEntries(Object.keys(LISTS).map((name) => [name, []]));

const straySelection = (values) => ["All", "Select Section", ...values];

const listsWithStrays = Object.fromEntries(
  Object.entries(LISTS).map(([name, list]) => [
    name,
    typeof list[0] === "string" ? straySelection(list) : list,
  ]),
);

const objectItems = [
  { value: "v-item" },
  { Grade: "grade-item" },
  { designation: " designation-item " },
  { Designation: "Designation-item" },
  "  spaced item  ",
  "",
  7,
];

const objectLists = Object.fromEntries(Object.keys(LISTS).map((name) => [name, objectItems]));

/**
 * The edge cases every module is run on. Each is `{ label, selection, connectivity?, inputs?, lists? }`,
 * with `inputs` laid over the case's inputs.
 */
const edgeCases = (module) => {
  const { config, connectivities } = module;
  const scalars = scalarFields(config);
  const custom = module.custom || {};
  const writable = scalars.filter((field) => !TEXT_ONLY.has(field));
  return [
    ...(connectivities || []).slice(1).map((connectivity) => ({
      label: `customized / ${connectivity}`,
      selection: "customized",
      connectivity,
    })),
    { label: "nothing picked", selection: "customized", inputs: picked(config, () => []) },
    { label: "selection missing", selection: "customized", inputs: picked(config, () => undefined) },
    { label: "all, lists empty", selection: "all", inputs: custom, lists: emptyLists },
    { label: "all, lists missing", selection: "all", inputs: custom, lists: {} },
    { label: "all, lists holding All", selection: "all", lists: listsWithStrays },
    { label: "All among the picked", selection: "customized", inputs: picked(config, (key) => straySelection(custom[key] || ["1"])) },
    { label: "single values picked", selection: "customized", inputs: picked(config, (key) => (custom[key] || ["1"])[0]) },
    { label: "object items, all", selection: "all", lists: objectLists },
    { label: "object items, picked", selection: "customized", inputs: picked(config, () => objectItems) },
    ...(connectivities || [null]).map((connectivity) => ({
      label: `every field filled${connectivity ? ` / ${connectivity}` : ""}`,
      selection: "customized",
      connectivity,
      inputs: mapFields(scalars, (field) => `v_${field}_x y`),
    })),
    { label: "blank fields", selection: "customized", inputs: mapFields(scalars, () => "") },
    { label: "null fields", selection: "customized", inputs: mapFields(writable, () => null) },
    { label: "missing fields", selection: "customized", inputs: mapFields(writable, () => undefined) },
    { label: "number fields", selection: "customized", inputs: mapFields(writable, (_field, index) => index + 1) },
    { label: "zero fields", selection: "customized", inputs: mapFields(writable, () => 0) },
    ...(connectivities
      ? [
          { label: "no connectivity", selection: "all", inputs: { connectivity: "" }, lists: { ...LISTS, connectivityList: SHEAR_CONNECTIVITY } },
          { label: "no connectivity, lists empty", selection: "all", inputs: { connectivity: "" }, lists: emptyLists },
        ]
      : []),
  ];
};

const forProfiles = (profiles, extra = {}) =>
  profiles.flatMap((profile) => [
    { label: `${profile}: all`, selection: "all", inputs: { section_profile: profile, ...extra } },
    { label: `${profile}: nothing picked`, selection: "customized", inputs: { section_profile: profile, section_designation: [], ...extra } },
  ]);

const MEMBER_PROFILES = ["Angles", "Back to Back Angles", "Star Angles", "Channels", "Back to Back Channels"];
const BEAM_PROFILES = ["Beams", "Columns", "Beams and Columns"];
const COLUMN_PROFILES = ["Beams and Columns", "RHS and SHS", "CHS", "Angles", "Back to Back Angles", "Channels", "Back to Back Channels"];

const THICKNESS_FIELDS = ["web_thickness", "top_flange_thickness", "bottom_flange_thickness"];
const thicknesses = (value) => Object.fromEntries(THICKNESS_FIELDS.map((field) => [field, value]));
const BOUNDS = Object.fromEntries(
  ["total_depth", "top_flange_width", "bottom_flange_width"].flatMap((field) => [
    [`${field}_lb`, "100"],
    [`${field}_ub`, "900"],
    [`${field}_inc`, "25"],
  ]),
);

/** The cases only one kind of module has. */
const MODULE_CASES = {
  "base plate": [
    { label: "only outside anchors picked", selection: "customized", inputs: { anchor_diameter_icf: [], anchor_grade_icf: [] } },
    { label: "only inside anchors picked", selection: "customized", inputs: { anchor_diameter_ocf: [], anchor_grade_ocf: [] } },
    { label: "footing grade not chosen", selection: "all", inputs: { footing_grade: "Select Grade" } },
  ],
  "tension bolted": forProfiles(MEMBER_PROFILES),
  "tension welded": forProfiles(MEMBER_PROFILES),
  "struts bolted": forProfiles(MEMBER_PROFILES),
  "struts welded": forProfiles(MEMBER_PROFILES),
  "axially loaded column": forProfiles(COLUMN_PROFILES),
  "simply supported beam": forProfiles(BEAM_PROFILES),
  "on cantilever": forProfiles(BEAM_PROFILES),
  "plate girder": ["Customized", "Optimized"].flatMap((design_type) => [
    { label: `${design_type}: all`, selection: "all", inputs: { design_type } },
    { label: `${design_type}: typed thickness`, selection: "customized", inputs: { design_type, ...thicknesses("16") } },
    { label: `${design_type}: nothing picked`, selection: "customized", inputs: { design_type, ...thicknesses([]) } },
    { label: `${design_type}: nothing typed`, selection: "customized", inputs: { design_type, ...thicknesses("") } },
    { label: `${design_type}: All among the picked`, selection: "customized", inputs: { design_type, ...thicknesses(["All", "Select Section", "12"]) } },
    { label: `${design_type}: all, lists missing`, selection: "all", inputs: { design_type }, lists: {} },
    {
      label: `${design_type}: bounds and stiffener values`,
      selection: "customized",
      inputs: {
        design_type,
        ...BOUNDS,
        intermediate_stiffener_thickness: "Customized",
        intermediate_stiffener_thickness_val: ["8", "10"],
        longitudinal_stiffener_thickness: "Customized",
        longitudinal_stiffener_thickness_val: ["12"],
      },
    },
  ]),
};

export const variantsOf = (module) => {
  const connectivities = module.connectivities || [null];
  return [
    ...connectivities.map((connectivity) => ({
      label: `all${connectivity ? ` / ${connectivity}` : ""}`,
      selection: "all",
      connectivity,
    })),
    {
      label: `customized${connectivities[0] ? ` / ${connectivities[0]}` : ""}`,
      selection: "customized",
    },
    ...edgeCases(module),
    ...(MODULE_CASES[module.name] || []),
  ].map(({ label, selection, connectivity = connectivities[0], inputs: over = {}, lists = LISTS }) => {
    const { config } = module;
    const allSelected = allSelectedFor(config, selection === "all");
    let inputs = { ...config.defaultInputs, ...(module.fill || {}) };
    if (connectivity) inputs[module.connectivityKey || "connectivity"] = connectivity;
    if (selection === "customized") inputs = { ...inputs, ...(module.custom || {}) };
    inputs = { ...inputs, ...over };
    return { label, args: [inputs, allSelected, lists, initialExtraState(config)] };
  });
};

export const payloadsOf = (module) =>
  Object.fromEntries(
    variantsOf(module).map(({ label, args }) => [label, canonicalJson(module.config.buildSubmissionParams(...args))]),
  );

export { MODULES };
