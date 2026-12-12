// The tests run in Node: the package draws nothing itself, so no browser is needed. Its globals (describe, it, expect,
// vi) are on, as the admin's Vitest suite has them, so the cores' tests read the same in both places.
export default {
    test: {
        environment: 'node',
        globals: true,
        include: ['src/**/*.test.ts'],
    },
};
