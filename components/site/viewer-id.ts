/** The id of a resource's viewer: FullscreenButton finds the viewer by it. */
export function viewerId(resourceId: string) {
  return `viewer-${resourceId}`;
}
