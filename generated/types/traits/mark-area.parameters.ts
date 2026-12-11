// Auto-generated from traits/mark-area.parameters.schema.json. Do not edit manually.

/**
 * A read-only chart that code generation draws with viz_render. With source payment-events, it draws each entry of the record's payment_history by its at and amount, whatever dateFields and amountField name, and its description calls them the subscription's payments. With source record-array, it draws the rows of a declared object array (dataField), and generated sample records take those rows from sampleRows. Each seed record gets its own static SVG, which an app can replace through the typed svg prop. A generated object takes one distinct chart declaration; identical declarations share one SVG.
 */
export type MarkAreaChartDeclaration =
  | {
      chartType: 'area';
      source: 'payment-events';
      /**
       * @minItems 2
       */
      dateFields: [string, string, ...string[]];
      amountField: string;
      minorUnits: number;
      currencyField: string;
      brand?: string;
    }
  | {
      chartType: 'area';
      source: 'record-array';
      /**
       * Declared objectSchema array field containing the chart rows.
       */
      dataField: string;
      /**
       * Channel -> field bindings. Required, with at least x and y, when chartType is supplied (explicit mode).
       */
      encodings: {
        x: MarkAreaChartEncodingBinding;
        y: MarkAreaChartEncodingBinding;
        color?: MarkAreaChartColorEncodingBinding;
        size?: MarkAreaChartEncodingBinding;
        shape?: MarkAreaChartEncodingBinding;
        detail?: MarkAreaChartEncodingBinding;
      };
      /**
       * Authored sample rows, including explicitly labelled synthetic examples, copied into the declared array field of generated sample records. These exact records supply public viz_render; no separate synthetic chart series is invented.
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
      /**
       * Money, declared with currencyField: the y encoding's field holds amounts in minor units. Generation divides each row's value by minorUnits, as the payment-events source does, and formats the y axis in the record's currency ("$,f": $12,000 for USD, £12,000 for GBP).
       */
      minorUnits?: number;
      /**
       * Money, declared with minorUnits: the charted record's field holding its ISO 4217 currency code (Invoice's currency). Its symbol prints on the y axis and the code in the chart's accessible description.
       */
      currencyField?: string;
      brand?: string;
    };
/**
 * An encoding binding: either a bare field-name string, or an object with the field plus optional aggregate/scale/timeUnit/sort/title.
 */
export type MarkAreaChartEncodingBinding =
  | string
  | {
      field: string;
      aggregate?: 'sum' | 'count' | 'average' | 'median' | 'min' | 'max' | 'distinct';
      scale?: 'linear' | 'temporal' | 'log' | 'sqrt' | 'band' | 'point' | 'diverging';
      /**
       * Force the Vega-Lite/ECharts field type, overriding the engine's data-aware inference (sprint-125 m02 manual escape hatch). Wins over the m01 profile-derived type.
       */
      type?: 'quantitative' | 'temporal' | 'ordinal' | 'nominal';
      timeUnit?: 'year' | 'quarter' | 'month' | 'week' | 'day' | 'hour' | 'minute' | 'second';
      sort?:
        | ('none' | 'ascending' | 'descending')
        | {
            field: string;
            order: 'ascending' | 'descending';
          };
      title?: string;
      /**
       * Label format of this channel's axis (x, y) or legend: a d3-format specifier such as "$,f" or ",.0f" (d3-time-format for a temporal field). "$" prints the currency symbol: the currency's, else $. Without a precision, labels take the precision of the tick step, so neighbouring ticks never print the same text. Carried in the normalized spec, so artifact.certify replays it.
       */
      format?: string;
      /**
       * ISO 4217 code of the amounts this channel encodes, for example EUR. The labels print its en-US symbol where the format has "$" (EUR €, GBP £); without a format they read "$,f" ($12,000). One currency per chart. A record-array declaration's money (minorUnits and currencyField) sets it from each record.
       */
      currency?: string;
      /**
       * Declared charts only: a field of the charted record whose text titles this axis, so each record's chart names its own unit (Usage's y axis reads the record's unit_label, "API calls"). Generation resolves it into title before viz_render; a record without that text takes title, and a chart with neither fails.
       */
      titleField?: string;
    };
/**
 * A color-channel encoding binding: like encodingBinding, plus an optional explicit `range` (hex colors) that overrides the baked OODS categorical palette on a nominal/ordinal color scale (sprint-147 F5). `range` is only valid on the color channel.
 */
export type MarkAreaChartColorEncodingBinding =
  | string
  | {
      field: string;
      aggregate?: 'sum' | 'count' | 'average' | 'median' | 'min' | 'max' | 'distinct';
      scale?: 'linear' | 'temporal' | 'log' | 'sqrt' | 'band' | 'point' | 'diverging';
      /**
       * Force the Vega-Lite/ECharts field type, overriding the engine's data-aware inference (sprint-125 m02 manual escape hatch). Wins over the m01 profile-derived type.
       */
      type?: 'quantitative' | 'temporal' | 'ordinal' | 'nominal';
      timeUnit?: 'year' | 'quarter' | 'month' | 'week' | 'day' | 'hour' | 'minute' | 'second';
      sort?:
        | ('none' | 'ascending' | 'descending')
        | {
            field: string;
            order: 'ascending' | 'descending';
          };
      title?: string;
      /**
       * Explicit hex colors for a nominal/ordinal color scale (sprint-147 F5). Overrides the baked OODS categorical palette so an agent can supply its own scale (e.g. a 2-color presence scale). Applied in array order to the distinct series; a shorter range recycles (Vega domain[i]->range[i] mod len). Cartesian color only.
       *
       * @minItems 2
       */
      range?: [string, string, ...string[]];
    };

export interface MarkAreaTraitParameters {
  /**
   * Curve interpolation strategy applied between samples.
   */
  curve?: 'linear' | 'monotone' | 'step';
  /**
   * Fill opacity used for the area band.
   */
  opacity?: number;
  /**
   * Baseline reference for filling the region (zero or min).
   */
  baseline?: 'zero' | 'min';
  /**
   * Default for each record's viz_area_tension field, from 0 to 1. Charts OODS Foundry draws do not use it: tension shapes only cardinal and bundle curves, and this trait's curves are linear, monotone and step.
   */
  tension?: number;
  chart?: MarkAreaChartDeclaration;
  /**
   * Static SVG returned by viz_render for the authored sample.
   */
  previewSvg?: string;
  /**
   * JSON-encoded Cartesian viz_render input fragment for the governed authoring recipes. Data rows remain a consumer operand.
   */
  renderIntent?: string;
  /**
   * Title for the bound chart and its accessible figure.
   */
  title?: string;
  /**
   * Description of the bound chart measurements and units.
   */
  description?: string;
}
