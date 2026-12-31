/**
 * The checks `npm run typecheck` makes on a module's design request (see `buildPayload.js`): every key the
 * request model requires is written by the `coreKeys` table or by the module's own code, unless the backend
 * fills it, and no key slips in that the module does not have.
 */
import type { KEY_AXIAL, KEY_MODULE, KEY_OPTIMIZATION_PARA, KEY_SUPPORT, KEY_SUPTDSEC } from "../../../constants/generated/coreKeys";
import type {
  WEB_BOTTOMFLANGE_WIDTH_INC,
  WEB_BOTTOMFLANGE_WIDTH_LB,
  WEB_BOTTOMFLANGE_WIDTH_UB,
  WEB_DESIGN_INTERMEDIATESTIFFENER_THICKNESS_VALUES,
  WEB_DESIGN_LONGITUDNALSTIFFENER_THICKNESS_VALUES,
  WEB_TOPFLANGE_WIDTH_INC,
  WEB_TOPFLANGE_WIDTH_LB,
  WEB_TOPFLANGE_WIDTH_UB,
  WEB_TOTAL_DEPTH_INC,
  WEB_TOTAL_DEPTH_LB,
  WEB_TOTAL_DEPTH_UB,
} from "../../../constants/generated/webKeys";
import type { DockKeys, FilledKeys, InputKeys, ModuleId, RequiredKeys } from "../../../constants/generated/inputSchemas";
import type { MATERIAL_CORE_KEYS, PREF_CORE_KEYS } from "../config/prefCoreKeys";

/** Keys a request carries that neither its request model nor the core's tables name. */
interface ExtraKeys {
  "Beam-to-Beam Cover Plate Welded Connection": "out_titles_status";
  "Column-to-Column Cover Plate Welded Connection": "out_titles_status" | "flangespace" | "type";
  "Column-to-Column End Plate Connection": typeof KEY_SUPTDSEC;
  "Columns with known support conditions": typeof KEY_OPTIMIZATION_PARA;
  "Flexural Members - Simply Supported": typeof KEY_SUPPORT;
  "Seated Angle Connection": typeof KEY_AXIAL;
  "PLATE GIRDER":
    | "Symmetry"
    | typeof WEB_BOTTOMFLANGE_WIDTH_INC
    | typeof WEB_BOTTOMFLANGE_WIDTH_LB
    | typeof WEB_BOTTOMFLANGE_WIDTH_UB
    | typeof WEB_DESIGN_INTERMEDIATESTIFFENER_THICKNESS_VALUES
    | typeof WEB_DESIGN_LONGITUDNALSTIFFENER_THICKNESS_VALUES
    | typeof WEB_TOPFLANGE_WIDTH_INC
    | typeof WEB_TOPFLANGE_WIDTH_LB
    | typeof WEB_TOPFLANGE_WIDTH_UB
    | typeof WEB_TOTAL_DEPTH_INC
    | typeof WEB_TOTAL_DEPTH_LB
    | typeof WEB_TOTAL_DEPTH_UB;
}

/** The keys of the shared field tables, which a module spreads whole, rows it does not have included. */
type SharedKeys =
  | (typeof PREF_CORE_KEYS)[keyof typeof PREF_CORE_KEYS]
  | (typeof MATERIAL_CORE_KEYS)[keyof typeof MATERIAL_CORE_KEYS];

/**
 * Every key the request or the `coreKeys` table of module `M` may name. A factory's `M` is the union of the
 * modules it builds, so a key one of them has is known.
 */
export type KnownKeys<M extends ModuleId> = M extends ModuleId
  ? InputKeys<M> | DockKeys<M> | FilledKeys<M> | SharedKeys | (M extends keyof ExtraKeys ? ExtraKeys[M] : never)
  : never;

/** The required keys of module `M` that `Written` does not supply and the backend does not fill. */
type MissingKeys<M extends ModuleId, Written> = M extends ModuleId ? Exclude<RequiredKeys<M>, Written | FilledKeys<M>> : never;

// Without strictNullChecks a `null` entry of a `coreKeys` table is typed `any`, which would swallow the union.
type CoreKeysOf<V> = 0 extends 1 & V ? never : V extends readonly (infer K)[] ? K : Extract<V, string>;
type SingleKeyOf<V> = 0 extends 1 & V ? never : Extract<V, string>;

/** The core keys the `coreKeys` table `T` names, single or in a list. */
type DeclaredKeys<T> = { [F in keyof T]: CoreKeysOf<T[F]> }[keyof T];

/** The keys the builder writes from the table: the single keys of the fields it does not skip. */
type WrittenKeys<T, Skip> = { [F in keyof T]: F extends Skip ? never : SingleKeyOf<T[F]> }[keyof T];

/**
 * Nothing when the request is complete and names only known keys; else a property no caller has, so that the
 * type error names the missing or unknown keys.
 */
type RequestCheck<M extends ModuleId, Written, Named> = [MissingKeys<M, Written>] extends [never]
  ? [Exclude<Named, KnownKeys<M>>] extends [never]
    ? unknown
    : { unknownKeys: Exclude<Named, KnownKeys<M>> }
  : { missingKeys: MissingKeys<M, Written> };

export interface HookContext {
  inputs: Record<string, any>;
  allSelected: Record<string, boolean>;
  lists: Record<string, any>;
  extraState: Record<string, any>;
}

/**
 * The options of `makePayloadBuilder`, described in `buildPayload.js`. `Skip` is the union of the fields the
 * builder leaves alone, and `Hooked` what the hook returns.
 */
export interface BuilderOptions<Skip extends string, Hooked> {
  skip?: readonly Skip[];
  prefFields?: readonly string[];
  plain?: (value: any) => unknown;
  pref?: (value: any) => unknown;
  lists?: (all: any, fullList: any, picked: any, context: { field: string; inputs: any }) => unknown;
  hook?: (params: {}, context: HookContext) => Hooked;
}

/**
 * `makePayloadBuilder(moduleId, options)(config)`. The config is a second call of its own because TypeScript
 * reads what the hook returns only once the first call is complete; a check among the first call's parameters
 * would see no hook keys.
 */
export type MakePayloadBuilder = <M extends ModuleId, const Skip extends string = never, Hooked extends object = {}>(
  moduleId: M,
  options?: BuilderOptions<Skip, Hooked>,
) => <Config extends { coreKeys: object; inputSections?: readonly any[] }>(
  config: Config &
    RequestCheck<
      M,
      WrittenKeys<Config["coreKeys"], Skip> | keyof Hooked | typeof KEY_MODULE,
      DeclaredKeys<Config["coreKeys"]> | keyof Hooked
    >,
) => (
  inputs: Record<string, any>,
  allSelected?: Record<string, boolean>,
  lists?: Record<string, any>,
  extraState?: Record<string, any>,
) => Record<string, any>;

/** The request a hand-written builder returns: every required key, and no unknown one (used with `@satisfies`). */
export type RequestOf<M extends ModuleId> = Record<MissingKeys<M, never>, unknown> & Partial<Record<KnownKeys<M>, unknown>>;
