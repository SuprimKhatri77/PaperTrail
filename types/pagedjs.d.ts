// pagedjs 0.4 ships no types; only what components/project-docs/paged-preview.tsx uses.
declare module "pagedjs" {
  export class Previewer {
    polisher: { destroy(): void };
    preview(
      content: DocumentFragment | string,
      stylesheets: (string | Record<string, string>)[],
      renderTo: HTMLElement,
    ): Promise<{ total: number }>;
  }
}
