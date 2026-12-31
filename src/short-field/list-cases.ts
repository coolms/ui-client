/**
 * For tests. What Enter does in a list of the short field, case by case: one table for every field built on its rules,
 * on the web and on a phone, so that each proves the same. A line is written as it is seen: a bullet or a number with its
 * space before an item, nothing before a plain line, and "|" where the cursor stands. Only the lines and the cursor are
 * told; how a field holds them is its own matter.
 */
export interface ListCase {
    readonly name: string;
    readonly before: readonly string[];
    readonly after: readonly string[];
}

export const LIST_ENTER_CASES: readonly ListCase[] = [
    { name: 'at the end of an item the next one begins', before: ['\u2022 one|'], after: ['\u2022 one', '\u2022 |'] },
    { name: 'in the middle of an item the rest goes to the next one', before: ['\u2022 one| two'], after: ['\u2022 one', '\u2022 | two'] },
    { name: 'at the beginning of an item an empty one comes before it', before: ['\u2022 |one'], after: ['\u2022 ', '\u2022 |one'] },
    { name: 'between two items a new one', before: ['\u2022 one|', '\u2022 two'], after: ['\u2022 one', '\u2022 |', '\u2022 two'] },
    { name: 'an empty last item ends the list', before: ['\u2022 one', '\u2022 |'], after: ['\u2022 one', '|'] },
    { name: 'the only item, empty, ends the list', before: ['\u2022 |'], after: ['|'] },
    { name: 'an empty item between two parts the list', before: ['\u2022 one', '\u2022 |', '\u2022 two'], after: ['\u2022 one', '|', '\u2022 two'] },
    { name: 'the next number', before: ['1. one|'], after: ['1. one', '2. |'] },
    { name: 'the numbers after a new item count on', before: ['1. one|', '2. two', '3. three'], after: ['1. one', '2. |', '3. two', '4. three'] },
    { name: 'a numbered item parted in the middle', before: ['1. one| two', '2. three'], after: ['1. one', '2. | two', '3. three'] },
    { name: 'at the beginning of a numbered item an empty one comes before it', before: ['1. |one', '2. two'], after: ['1. ', '2. |one', '3. two'] },
    { name: 'past nine', before: ['1. a', '2. b', '3. c', '4. d', '5. e', '6. f', '7. g', '8. h', '9. i|'], after: ['1. a', '2. b', '3. c', '4. d', '5. e', '6. f', '7. g', '8. h', '9. i', '10. |'] },
    { name: 'an empty last number ends the list', before: ['1. one', '2. |'], after: ['1. one', '|'] },
    { name: 'an empty number between two: what follows is a list of its own', before: ['1. one', '2. |', '3. two', '4. three'], after: ['1. one', '|', '1. two', '2. three'] },
];
