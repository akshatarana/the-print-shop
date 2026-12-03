/** All money is stored as integer minor units (paise/cents/fils) to avoid float errors. */
export const toMinor = (major: number) => Math.round(major * 100);
export const toMajor = (minor: number) => Math.round(minor) / 100;
