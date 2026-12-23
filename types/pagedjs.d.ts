// pagedjs 0.4 ships no types; only what components/project-docs uses.
declare module "pagedjs" {
  /** Base for layout hooks: a method named after a hook (e.g. onOverflow) is called by it. */
  export class Handler {
    constructor(chunker: unknown, polisher: unknown, caller: unknown);
  }
  export function registerHandlers(...handlers: (typeof Handler)[]): void;
  export class Previewer {
    polisher: { destroy(): void };
    /** Its loadFonts runs before each layout: it loads every font on the page that isn't loaded yet. */
    chunker: { loadFonts(): Promise<unknown> };
    preview(
      content: DocumentFragment | string,
      stylesheets: (string | Record<string, string>)[],
      renderTo: HTMLElement,
    ): Promise<{ total: number }>;
  }
}
