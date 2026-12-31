/**
 * What the request builders of the four shear connections share. They send their values as the form
 * holds them, and take the two members from the pair of section fields the connectivity shows.
 */
import { CONN_CFBW, CONN_CWBW, KEY_SUPTDSEC, KEY_SUPTNGSEC } from "../../../constants/generated/coreKeys";
import { RAW_VALUES } from "./buildPayload";

export const SHEAR_BUILDER = {
  ...RAW_VALUES,
  // The section fields are written by withShearSections; the other two are not shear inputs.
  skip: ["beam_section", "secondary_beam", "column_section", "primary_beam", "detailing_packing_plate", "design_for"],
};

export const isBeamToColumn = (connectivity) => connectivity === CONN_CFBW || connectivity === CONN_CWBW;

/** `params` with the supported and supporting sections of a beam-to-beam or a beam-to-column connection. */
export const withShearSections = (params, inputs, beamToBeam) => ({
  ...params,
  [KEY_SUPTDSEC]: beamToBeam ? inputs.secondary_beam : inputs.beam_section,
  [KEY_SUPTNGSEC]: beamToBeam ? inputs.primary_beam : inputs.column_section,
});
