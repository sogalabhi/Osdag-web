/**
 * The design request of a module, built from its `coreKeys` and its input fields.
 *
 * `makePayloadBuilder(moduleId, options)(config)` returns the module's `buildSubmissionParams`. For every
 * form field of `config.coreKeys` that feeds one core key it writes
 * - a customizable field (one with a `selectionKey`): the whole option list of the field when its
 *   "All" is selected, else the picked values. The option list is the field's `dataSource` list of
 *   the module data, or the one its `getDynamicDataSource` returns;
 * - an Additional Inputs field (`PREF_CORE_KEYS` and the three Additional Inputs materials): the
 *   saved value as text, left out when the form holds none;
 * - any other field: its value as text.
 *
 * `Module` is the module id. A module with exceptions passes `options`:
 * - `skip`: form fields the builder leaves alone: those the module does not send, and those the hook
 *   writes (fields that share a core key, or that a condition decides);
 * - `prefFields`: the module's own Additional Inputs fields, written like the shared ones;
 * - `plain` and `pref`: how a value of the other fields / of the Additional Inputs fields is written
 *   (`String` and `prefText` by default);
 * - `lists`: how a customizable field is written, `(all, fullList, picked, { field, inputs }) => list`;
 * - `hook(params, context)`: gets the request built so far and `{ inputs, allSelected, lists,
 *   extraState }`, and returns the request to send.
 *
 * `npm run typecheck` checks each call against the request model of `moduleId` (`requestTypes.d.ts`): a
 * required key that neither `coreKeys` nor the hook supplies, and a key the module does not have, are type
 * errors that name the keys. The config's `coreKeys` is marked `const` for this, and the hook returns its
 * keys in an object literal (a key added by assignment is not seen).
 */
import { KEY_MODULE } from "../../../constants/generated/coreKeys";
import { PREF_CORE_KEYS } from "../config/prefCoreKeys";
import { prefText } from "./prefValue";

const PREF_FIELDS = new Set([
  ...Object.keys(PREF_CORE_KEYS),
  "connector_material",
  "supported_material",
  "supporting_material",
]);

const withoutAll = (list) => list.filter((item) => item !== "All");

/** The picked values, or the whole list, as an array that leaves out an "All" entry. */
export const listValue = (all, fullList, picked) => {
  if (all) return withoutAll(fullList || []);
  return withoutAll(Array.isArray(picked) ? picked : [picked]);
};

/** The picked values, or the whole list, as they are. */
export const rawListValue = (all, fullList, picked) => (all ? fullList : picked);

const fieldsOf = (config) =>
  Object.fromEntries(
    (config.inputSections || []).flatMap((section) => section.fields || []).map((field) => [field.key, field]),
  );

/** A value as the form holds it. */
export const asIs = (value) => value;

/** The options of a module that sends its values and lists as the form holds them. */
export const RAW_VALUES = { plain: asIs, pref: asIs, lists: rawListValue };

/** The whole option list of a customizable field. */
export const fullListOf = (field, inputs, lists) => {
  if (typeof field.getDynamicDataSource === "function") return field.getDynamicDataSource(inputs, lists) || [];
  return lists?.[field.dataSource];
};

/** @type {import("./requestTypes").MakePayloadBuilder} */
export function makePayloadBuilder(moduleId, options = {}) {
  const { skip = [], prefFields = [], plain = String, pref = prefText, lists: listWriter = listValue, hook } = options;
  /** @type {Set<string>} */
  const skipped = new Set(skip);
  const prefs = new Set([...PREF_FIELDS, ...prefFields]);

  return (config) => {
    const fields = fieldsOf(config);
    return (inputs, allSelected = {}, lists = {}, extraState = {}) => {
      /** @type {Record<string, unknown>} */
      const params = {};
      for (const [formKey, coreKey] of Object.entries(config.coreKeys)) {
        if (typeof coreKey !== "string" || skipped.has(formKey)) continue;
        const field = fields[formKey];
        if (field?.selectionKey) {
          const context = { field: formKey, inputs };
          params[coreKey] = listWriter(allSelected[formKey], fullListOf(field, inputs, lists), inputs[formKey], context);
        } else if (prefs.has(formKey)) {
          params[coreKey] = pref(inputs[formKey]);
        } else {
          params[coreKey] = plain(inputs[formKey]);
        }
      }
      params[KEY_MODULE] = moduleId;
      return hook ? hook(params, { inputs, allSelected, lists, extraState }) : params;
    };
  };
}
