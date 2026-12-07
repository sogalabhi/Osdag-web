// @vitest-environment jsdom
/**
 * One design per load. The queue takes a load token; the runner submits once the option lists are
 * there and the loaded values are in the form, so what it submits is what the Design button would.
 */
import { act, renderHook } from "@testing-library/react";
import { useEffect, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { useAutoDesign, useAutoDesignRunner } from "../modules/shared/hooks/useAutoDesign";

/** A form with one value, plus a dependent value an effect fills in after it changes. */
const setup = ({ loadingOptions = false } = {}) => {
  const submitted = vi.fn();
  const view = renderHook(
    (props) => {
      const [value, setValue] = useState("default");
      const [dependent, setDependent] = useState("");
      useEffect(() => setDependent(`of ${value}`), [value]);
      const { request, setRequest, runAutoDesign } = useAutoDesign();
      useAutoDesignRunner({
        request,
        setRequest,
        loadingOptions: props.loadingOptions,
        submit: () => submitted(value, dependent),
      });
      return { runAutoDesign, setValue };
    },
    { initialProps: { loadingOptions } },
  );
  const load = (token, value = "loaded") =>
    act(() => {
      view.result.current.setValue(value);
      view.result.current.runAutoDesign(token);
    });
  return { ...view, load, submitted };
};

describe("auto design", () => {
  it("submits once, with the loaded value and what depends on it", () => {
    const { load, submitted } = setup();
    load("project:5");
    expect(submitted.mock.calls).toEqual([["loaded", "of loaded"]]);
  });

  it("ignores a repeated load token and accepts a different one", () => {
    const { load, submitted } = setup();
    load("osi:1");
    load("osi:1");
    load("osi:2", "second");
    expect(submitted.mock.calls).toEqual([["loaded", "of loaded"], ["second", "of second"]]);
  });

  it("does nothing without a token", () => {
    const { load, submitted } = setup();
    load(undefined);
    expect(submitted).not.toHaveBeenCalled();
  });

  it("waits for the option lists instead of submitting too early", () => {
    const { load, rerender, submitted } = setup({ loadingOptions: true });
    load("project:5");
    expect(submitted).not.toHaveBeenCalled();

    rerender({ loadingOptions: false });
    expect(submitted.mock.calls).toEqual([["loaded", "of loaded"]]);
  });
});
