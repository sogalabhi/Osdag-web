import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Design after a load (a project, an .osi file or a prefill).
 *
 * `runAutoDesign(token)` only queues the request; `token` identifies the load, so repeated
 * renders and StrictMode effects cannot queue the same load twice. `submit` runs two renders
 * later, with the loaded values in the form: first the option lists have to be there and the
 * effects that follow a load (defaults of dependent fields, "All" lists) have to be done.
 * Submitting in the render that loads the values would use the previous form, and its field
 * errors would be cleared at once as if the user had edited those fields.
 */
export const useAutoDesign = () => {
  const [request, setRequest] = useState(null);
  const handledTokenRef = useRef(null);

  const runAutoDesign = useCallback((token) => {
    if (!token || handledTokenRef.current === token) return;
    handledTokenRef.current = token;
    setRequest({ token, settled: false });
  }, []);

  return { request, setRequest, runAutoDesign };
};

/** Runs the queued request. Call it where `submit`, the Design button's handler, is defined. */
export const useAutoDesignRunner = ({ request, setRequest, loadingOptions, submit }) => {
  useEffect(() => {
    if (!request || loadingOptions) return;
    if (!request.settled) {
      setRequest({ ...request, settled: true });
      return;
    }
    setRequest(null);
    submit();
  }, [request, setRequest, loadingOptions, submit]);
};
