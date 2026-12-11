/**
 * What belongs to the signed-in user: the account sync, the saved projects, and the
 * .osi files a design is saved to and opened from.
 */
import { apiClient } from "../utils/apiClient";
import { AUTH, OSI, PROJECTS } from "./endpoints";

// ----------------------
// Account
// ----------------------

/**
 * Sync the signed-in provider identity to the Django backend using its token.
 *
 * The endpoint path is the historical `firebase-login`, kept for compatibility;
 * the request and response are provider-neutral.
 */
export async function syncUserWithToken(idToken) {
  const res = await apiClient(AUTH.firebaseLogin, {
    method: "POST",
    body: JSON.stringify({ token: idToken }),
  });
  return res.json();
}

// ----------------------
// Projects
// ----------------------

/**
 * List recent projects for the current authenticated user.
 */
export async function listProjects() {
  const res = await apiClient(PROJECTS.list, { method: "GET" });
  return res.json();
}

/**
 * Create a new project.
 * Accepts a payload compatible with the backend ProjectAPI.
 */
export async function createProject(payload) {
  const res = await apiClient(PROJECTS.create, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.json();
}

/**
 * Get a single project by ID.
 */
export async function getProjectById(projectId) {
  const res = await apiClient(PROJECTS.detail(projectId), { method: "GET" });
  return res.json();
}

/**
 * Search projects by query string.
 * @param {string} query - Search term
 * @returns {Promise<{ success: boolean, projects?: Array }>}
 */
export async function searchProjects(query) {
  const res = await apiClient(`${PROJECTS.list}?q=${encodeURIComponent(query)}`, { method: "GET" });
  return res.json();
}

/**
 * Delete a project by ID.
 */
export async function deleteProject(projectId) {
  await apiClient(PROJECTS.detail(projectId), { method: "DELETE" });
  return { success: true };
}

// ----------------------
// .osi files
// ----------------------

/**
 * Save OSI file from inputs.
 */
export async function saveOsiFromInputs({ name, moduleId, inputs, inline = false }) {
  const res = await apiClient(OSI.saveFromInputs, {
    method: "POST",
    body: JSON.stringify({
      name,
      module_id: moduleId,
      inputs,
      inline,
    }),
  });
  // A failed request has already been thrown by apiClient with the backend's message.
  const data = await res.json();
  return {
    success: true,
    content_base64: data.content_base64,
    filename: data.filename,
    is_guest: data.is_guest,
  };
}

/**
 * Open an uploaded OSI file and return parsed inputs.
 */
export async function openOsiFile(formData) {
  const res = await apiClient(OSI.openUpload, {
    method: "POST",
    body: formData,
  });
  return res.json();
}
