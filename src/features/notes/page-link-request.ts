/**
 * Asks the open editor of `parentId`, if any, to add a Page line for `childId`
 * at the end of its content, or to remove its Page lines (D50). True when an
 * open editor took it; then the change is saved by that editor's Auto Save
 * instead of a direct write, so the open note does not see its own change as a
 * conflict (D32). Adding when a line is already there changes nothing.
 */
export type PageLinkRequest = {
  parentId: string;
  childId: string;
  action: "add" | "remove";
  handled: boolean;
};

export const PAGE_LINK_EVENT = "minotely:add-page-link";

export function requestPageLink(
  parentId: string,
  childId: string,
  action: PageLinkRequest["action"] = "add",
): boolean {
  const detail: PageLinkRequest = { parentId, childId, action, handled: false };
  window.dispatchEvent(new CustomEvent(PAGE_LINK_EVENT, { detail }));
  return detail.handled;
}
