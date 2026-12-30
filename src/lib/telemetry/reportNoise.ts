/**
 * What the browser reports as an error and tells nobody anything about the App: kept out of the error
 * log and never sent as an Error Report. On the first day of 6.0.0 it was two of every five reports.
 *
 * - "ResizeObserver loop completed with undelivered notifications" (older browsers' "loop limit
 *   exceeded"): the browser tells an observer of a size one frame later, and goes on. It names no
 *   element.
 * - "The browsing context is going away": Safari ends what a page was waiting for, as the page is
 *   closed or loaded again.
 * - "Script error.": all a browser says of an error in a script of another site. The App's own scripts
 *   are its own site's, whose errors come whole.
 * - An error whose every frame is in a browser extension.
 *
 * And apart from those, `lostWhileHidden`: the network's failures while nobody looks at the page,
 * most of them a person leaving as it loads. They stay in the error log and are only not sent; the
 * same failure with the page in view is, which is what shows a deploy or a service gone wrong.
 */
import { NOT_FETCHED } from '$lib/pageNotLoaded';

const RESIZE_NOTICE = /^(?:Uncaught Error: )?ResizeObserver loop /;
const GOING_AWAY = 'the browsing context is going away';
const SCRIPT_ERROR = /^Script error\.?$/;
const ADDRESS = /[a-z][a-z-]*:\/\/[^\s)]+/g;
const EXTENSION = /^(?:chrome|moz|safari-web|safari|ms-browser|edge)-extension:/;

/** What each browser says when a request got no answer: Chromium, Safari, Firefox. */
const NO_ANSWER = [
  'Failed to fetch',
  'Load failed',
  'NetworkError when attempting to fetch resource',
];

function textOf(failure: unknown, key: 'message' | 'stack'): string {
  if (typeof failure === 'string') return key === 'message' ? failure : '';
  if (typeof failure !== 'object' || failure === null) return '';
  const text: unknown = Reflect.get(failure, key);
  return typeof text === 'string' ? text : '';
}

export function isNoise(failure: unknown): boolean {
  const message = textOf(failure, 'message');
  if (RESIZE_NOTICE.test(message) || message.includes(GOING_AWAY)) return true;
  const stack = textOf(failure, 'stack');
  if (SCRIPT_ERROR.test(message) && stack === '') return true;
  const addresses = stack.match(ADDRESS) ?? [];
  return addresses.length > 0 && addresses.every((address) => EXTENSION.test(address));
}

export function lostWhileHidden(failure: unknown): boolean {
  if (typeof document === 'undefined' || document.visibilityState !== 'hidden') return false;
  const message = textOf(failure, 'message');
  return [...NO_ANSWER, ...NOT_FETCHED].some((words) => message.startsWith(words));
}

/**
 * Keeps noise from the window's other listeners. Started before the error log's own, which it can
 * only be ahead of that way; the browser's console still shows it. Gives back what stops it.
 */
export function hushNoise(target: Window): () => void {
  const onError = (event: ErrorEvent) => {
    if (isNoise(event.error ?? event.message)) event.stopImmediatePropagation();
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    if (isNoise(event.reason)) event.stopImmediatePropagation();
  };
  target.addEventListener('error', onError, { capture: true });
  target.addEventListener('unhandledrejection', onRejection, { capture: true });
  return () => {
    target.removeEventListener('error', onError, { capture: true });
    target.removeEventListener('unhandledrejection', onRejection, { capture: true });
  };
}
