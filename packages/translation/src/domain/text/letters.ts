const LETTER = /\p{L}/u;

export const hasLetters = (text: string): boolean => LETTER.test(text);
