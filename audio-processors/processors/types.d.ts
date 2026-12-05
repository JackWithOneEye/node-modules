export type ParameterName<T extends { parameterDescriptors: readonly { name: string }[] }> = T['parameterDescriptors'][number]['name'];

export type WasmModule = {
  free(): void;
  reset?(): void;
};

export type ParamDescriptor<N extends string = string> = {
  readonly name: N;
  readonly defaultValue?: number;
  readonly minValue?: number;
  readonly maxValue?: number;
  readonly automationRate?: 'a-rate' | 'k-rate';
};

export type ParamValues<D extends readonly ParamDescriptor[]> = Record<D[number]['name'], Float32Array>;
