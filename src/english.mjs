export const englishVoice = 'en-IN';

export const hasNonLatinLetters = text => /(?=\p{Letter})(?!\p{Script=Latin})\p{Letter}/u.test(text);
