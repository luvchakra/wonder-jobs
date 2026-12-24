/**
 * Where something that stays in view as a course's page scrolls stops: under the app's top bar, and its module row where
 * there is one; both slide away on a phone. On a desktop there is no bar.
 */
export const UNDER_BAR = "top-[calc(var(--wj-top-h,4rem)+var(--row,0px)-var(--wj-top-hidden,0px))] lg:top-0 [[data-module-row]_&]:[--row:3.25rem]";

/** The same, under a series' tabs too. `--tabs` is their height, set by the page of a course that is one of a series. */
export const UNDER_TABS = "top-[calc(var(--wj-top-h,4rem)+var(--row,0px)-var(--wj-top-hidden,0px)+var(--tabs,0px))] lg:top-[var(--tabs,0px)] [[data-module-row]_&]:[--row:3.25rem]";

/** On the page of a course that is one of a series: how tall its tabs are. None on a phone on its side, where they scroll away. */
export const WITH_TABS = "[--tabs:3.125rem] [@media(max-height:520px)]:[--tabs:0px]";
