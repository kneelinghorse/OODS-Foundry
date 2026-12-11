// Auto-generated from traits/mark-graph.parameters.schema.json. Do not edit manually.

/**
 * A read-only chart that code generation draws with viz_render. With source edge-array, it draws a network from a declared array of links (dataField): distinct node IDs in sorted order and one directed link per ordered pair. It includes the reverse pair for bidirectional rows. Links carry no values or groups. Each seed record gets its own static SVG, which an app can replace through the typed svg prop. A generated object takes one distinct chart declaration; identical declarations share one SVG.
 */
export type MarkGraphChartDeclaration = {
  chartType: 'force_graph';
  source: 'edge-array';
  /**
   * Declared objectSchema neighborhood array containing edge records.
   */
  dataField: string;
  edges: {
    source: string;
    target: string;
    /**
     * When declared, every row must contain this boolean; true also emits the reverse directed link.
     */
    bidirectionalField?: string;
  };
  /**
   * Authored, explicitly labelled synthetic neighborhood examples copied to the declared object field.
   *
   * @minItems 1
   */
  sampleRows: [
    {
      [k: string]: unknown;
    },
    ...{
      [k: string]: unknown;
    }[]
  ];
  brand?: string;
};

export interface MarkGraphTraitParameters {
  /**
   * Static SVG returned by public viz_render.
   */
  previewSvg?: string;
  chart?: MarkGraphChartDeclaration;
  /**
   * Title for the chart and its accessible figure.
   */
  title?: string;
  /**
   * Accessible description including the provenance of example edges.
   */
  description?: string;
}
