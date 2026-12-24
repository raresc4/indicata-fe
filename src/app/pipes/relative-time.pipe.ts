import { Pipe, PipeTransform } from '@angular/core';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const MONTH = 30 * DAY;
const YEAR = 365 * DAY;

const FORMATTER = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

@Pipe({ name: 'relativeTime' })
export class RelativeTimePipe implements PipeTransform {
  transform(value: string | null | undefined, now: number = Date.now()): string {
    if (value === null || value === undefined) {
      return '';
    }
    const time = Date.parse(value);
    if (Number.isNaN(time)) {
      return '';
    }
    const seconds = Math.max(0, Math.round((now - time) / 1000));
    if (seconds < MINUTE) {
      return 'just now';
    }
    if (seconds < HOUR) {
      return FORMATTER.format(-Math.floor(seconds / MINUTE), 'minute');
    }
    if (seconds < DAY) {
      return FORMATTER.format(-Math.floor(seconds / HOUR), 'hour');
    }
    if (seconds < WEEK) {
      return FORMATTER.format(-Math.floor(seconds / DAY), 'day');
    }
    if (seconds < MONTH) {
      return FORMATTER.format(-Math.floor(seconds / WEEK), 'week');
    }
    if (seconds < YEAR) {
      return FORMATTER.format(-Math.floor(seconds / MONTH), 'month');
    }
    return FORMATTER.format(-Math.floor(seconds / YEAR), 'year');
  }
}
