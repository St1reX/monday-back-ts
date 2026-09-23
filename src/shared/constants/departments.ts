export const departments = {
    progi: 'progi',
    opaski: 'opaski',
    blotniki: 'blotniki',
    ss: 'ss',
} as const;

export type DepartmentSlug = (typeof departments)[keyof typeof departments];
