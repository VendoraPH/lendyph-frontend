/**
 * The hidden menu list (finish run round 6): which side-menu modules this
 * deployment hides. Vendora CRM sets it (Vendora Settings Link); the site only
 * reads it.
 */

/** `GET /menu-visibility/hidden`: the hidden keys, a hidden parent's children included. */
export interface MenuVisibilityHidden {
  hidden: string[];
}
