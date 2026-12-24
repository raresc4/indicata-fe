export type IndicatorStatus = 'empty' | 'generating' | 'ready' | 'failed';

export type IndicatorTreeStatus = 'empty' | 'draft' | 'failed';

export interface Indicator {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly position: number;
  readonly status: IndicatorStatus;
}
