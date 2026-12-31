// @vitest-environment jsdom
/**
 * Messages that used to be browser alerts are toasts: nothing calls window.alert, and the
 * message reaches the toast with the right level.
 */
import { fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("react-toastify", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "test", emailVerified: true }, loading: false, isGuest: false }) }));

import { toast } from "react-toastify";

import CustomMaterialModal from "../modules/shared/components/CustomMaterialModal";
import { useDesignReport } from "../modules/shared/hooks/useDesignReport";
import { ModuleContext } from "../context/ModuleState";

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("design report", () => {
  it("warns with a toast, not an alert, when the design was not submitted", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    const { result } = renderHook(() => useDesignReport({}, {}, null, [], {}, {}, {}, {}));
    await act(async () => {
      await result.current.submit([]);
    });
    expect(toast.warning).toHaveBeenCalledWith("Please submit the design first.");
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it("shows the failure of the report request as an error toast", async () => {
    const service = { generateInitialReport: vi.fn(async () => ({ success: false, error: "no template" })) };
    const { result } = renderHook(() => useDesignReport(service, { designType: "Fin Plate Connection", buildSubmissionParams: () => ({}) }, { a: 1 }, [], {}, {}, {}, {}));
    await act(async () => {
      await result.current.submit([]);
    });
    expect(toast.error).toHaveBeenCalledWith("Failed to generate design report: no template");
  });
});

describe("custom material dialog", () => {
  const open = (context = {}) =>
    render(
      <ModuleContext.Provider value={{ manageCustomMaterials: vi.fn(), manageDesignPreferences: vi.fn(), ...context }}>
        <CustomMaterialModal showModal setShowModal={vi.fn()} setInputValues={vi.fn()} inputValues={{}} materialList={[]} />
      </ModuleContext.Provider>,
    );

  it("shows the desktop's message under a strength outside 165 to 1500 and blocks Save while it is there", async () => {
    open();
    const dialog = (await screen.findByText("Custom Material")).closest(".ant-modal");
    const [, fy20, fy2040, fy40, fu] = within(dialog).getAllByRole("textbox");
    for (const [field, value] of [[fy20, "300"], [fy2040, "290"], [fy40, "280"], [fu, "450"]]) {
      fireEvent.change(field, { target: { value } });
    }
    const save = within(dialog).getByRole("button", { name: "Save to database" });
    expect(save.disabled).toBe(false);
    fireEvent.change(fu, { target: { value: "2000" } });
    expect(within(dialog).getByRole("alert").textContent).toBe("Please select Fu in valid range!");
    expect(save.disabled).toBe(true);
    fireEvent.change(fu, { target: { value: "450" } });
    expect(within(dialog).queryByRole("alert")).toBeNull();
    expect(save.disabled).toBe(false);
  });

  it("asks for the missing strengths with a warning toast", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    open();
    const dialog = (await screen.findByText("Custom Material")).closest(".ant-modal");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save to database" }));
    expect(toast.warning).toHaveBeenCalledWith("Please fill all missing parameters!");
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it("reports a refused save as an error toast", async () => {
    open({ manageCustomMaterials: vi.fn(async () => ({ success: false, error: "Grade exists" })) });
    const dialog = (await screen.findByText("Custom Material")).closest(".ant-modal");
    const [, fy20, fy2040, fy40, fu] = within(dialog).getAllByRole("textbox");
    for (const [field, value] of [[fy20, "300"], [fy2040, "290"], [fy40, "280"], [fu, "450"]]) {
      fireEvent.change(field, { target: { value } });
    }
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Save to database" }));
    });
    expect(toast.error).toHaveBeenCalledWith("Grade exists");
  });
});
