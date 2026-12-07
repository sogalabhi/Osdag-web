// @vitest-environment jsdom
/**
 * What the datasources hand back for a request that succeeded, and that a failed request reaches the
 * caller as the error the api client threw (with the backend's message), not as a result body.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../utils/apiClient", () => ({ apiClient: vi.fn(), subscribeToTask: vi.fn() }));

import { fetchDesignPrefDefaults, fetchDesignPrefSync } from "../datasources/modulesDataSource";
import { deleteProject, openOsiFile, saveOsiFromInputs } from "../datasources/userDataSource";
import { apiClient } from "../utils/apiClient";

const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const apiError = (message, status = 400) => Object.assign(new Error(message), { status });

beforeEach(() => apiClient.mockReset());

describe("userDataSource results", () => {
  it("saveOsiFromInputs returns the file the backend built", async () => {
    apiClient.mockResolvedValue(ok({ success: true, content_base64: "YQ==", filename: "a.osi", is_guest: true }));
    await expect(saveOsiFromInputs({ name: "a", moduleId: "m", inputs: {}, inline: true })).resolves.toEqual({
      success: true,
      content_base64: "YQ==",
      filename: "a.osi",
      is_guest: true,
    });
  });

  it("saveOsiFromInputs lets the api client's error reach the caller", async () => {
    apiClient.mockImplementationOnce(async () => {
      throw apiError("Not a valid design");
    });
    await expect(saveOsiFromInputs({ name: "a", moduleId: "m", inputs: {} })).rejects.toThrow("Not a valid design");
  });

  it("openOsiFile returns the parsed body as it is", async () => {
    apiClient.mockResolvedValue(ok({ success: true, inputs: { a: 1 } }));
    await expect(openOsiFile(new FormData())).resolves.toEqual({ success: true, inputs: { a: 1 } });
  });

  it("deleteProject resolves once the request went through and rejects when it failed", async () => {
    apiClient.mockResolvedValueOnce(ok({ success: true, message: "Project deleted successfully" }));
    await expect(deleteProject(3)).resolves.toEqual({ success: true });
    apiClient.mockImplementationOnce(async () => {
      throw apiError("Project not found or access denied", 404);
    });
    await expect(deleteProject(3)).rejects.toThrow("Project not found or access denied");
  });
});

describe("modulesDataSource preference results", () => {
  const config = { designType: "Fin Plate Connection", coreKeys: {} };

  it("report the backend's message of a failed sync and a failed defaults request", async () => {
    const fail = async () => {
      throw apiError("Design preference sync failed", 500);
    };
    apiClient.mockImplementationOnce(fail).mockImplementationOnce(fail);
    await expect(fetchDesignPrefSync(config, { state: {}, operation: "open" })).resolves.toMatchObject({
      success: false,
      error: "Design preference sync failed",
    });
    await expect(fetchDesignPrefDefaults(config, { state: {} })).resolves.toMatchObject({
      success: false,
      error: "Design preference sync failed",
    });
  });
});
