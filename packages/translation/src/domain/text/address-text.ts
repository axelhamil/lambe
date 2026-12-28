const URL_PATTERN = /^(?:[a-z][a-z0-9+.-]*:\/\/|www\.)\S+$/i;

const ANCHORED_PATH_PATTERN = /^(?:\/|\.{1,2}\/|~\/)\S*$/;

const DOTTED_PATH_PATTERN = /^[\w@-]+(?:\.[\w@-]+)*(?:\/[\w.@-]+)+\/?$/;

const hasDottedSegment = (text: string): boolean =>
  text.split("/").some((segment) => /\w\.\w/.test(segment));

export const isUrl = (text: string): boolean => URL_PATTERN.test(text);

export const isAnchoredPath = (text: string): boolean => ANCHORED_PATH_PATTERN.test(text);

export const isDottedPath = (text: string): boolean =>
  DOTTED_PATH_PATTERN.test(text) && hasDottedSegment(text);
