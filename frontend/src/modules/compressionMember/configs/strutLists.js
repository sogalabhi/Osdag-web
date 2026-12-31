/**
 * How the two strut requests write their customizable lists: as text, with a section list item
 * that is an object written by its designation.
 */

const sectionName = (item) => {
  if (item == null) return "";
  if (typeof item === "string") return item.trim();
  return String(item.designation ?? item.Designation ?? item.value ?? item.Grade ?? item).trim();
};

const sectionNames = (list) => (Array.isArray(list) ? list.map(sectionName).filter((name) => name !== "") : []);

const itemText = (item) => String(item.value || item.Grade || item);

/** The `lists` writer of a strut request. */
export const strutList = (all, fullList, picked, { field }) => {
  if (field === "section_designation") {
    const single = picked ? [picked] : [];
    return sectionNames(all ? fullList : Array.isArray(picked) ? picked : single);
  }
  if (all) return fullList?.map(itemText) || [];
  if (Array.isArray(picked)) return picked.map(String);
  return picked ? [String(picked)] : [];
};
