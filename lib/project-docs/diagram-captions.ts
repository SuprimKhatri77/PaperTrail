import type { Diagram } from "./model";

/*
 * Which diagram a figure's caption names: an empty picture figure captioned
 * "Data Flow Diagram" is offered as one in the figure editor, and the agent's
 * prompt asks for its contents.
 */
export const diagramCaptions: Record<Diagram["kind"], RegExp> = {
  useCase: /use[\s-]*case/i,
  dataFlow: /data[\s-]*flow|\bdfd\b/i,
  class: /\bclass[\s-]*diagram/i,
  entityRelationship: /entity[\s-]*relationship|\be[\s-]?r\b|\berd\b/i,
  sequence: /\bsequence[\s-]*diagram/i,
  activity: /\bactivity[\s-]*diagram/i,
  state: /\bstate[\s-]*(machine[\s-]*|chart[\s-]*|transition[\s-]*)?diagram|\bstatechart/i,
  component: /\bcomponent[\s-]*diagram/i,
  deployment: /\bdeployment[\s-]*diagram/i,
  architecture: /\barchitectur(e|al)\b/i,
};
