/**
 * A person's initials, for the avatar with no picture: one rule for every interface, so the same person has the same
 * letters everywhere.
 */

/** A text that is one email address and nothing else. */
const ADDRESS = /^[^\s@<>]+@[^\s@<>]+$/;

/** The first letter or digit of a word: a name in quotes ("'Anna Kowalska'") gives its letters, not its signs. */
const firstOf = (word: string | undefined): string => /[\p{L}\p{N}]/u.exec(word ?? '')?.[0] ?? '';

/** The first letters of the first and the last of the words that have one. */
function firstAndLast(words: readonly string[]): string {
    const letters = words.map(firstOf).filter((letter) => letter !== '');
    return (letters.length > 1 ? letters[0]! + letters[letters.length - 1]! : letters[0] ?? '').toUpperCase();
}

/** From an address: the words before its @, parted by dots, dashes and underscores, without a "+tag". */
const ofAddress = (address: string): string =>
    firstAndLast(address.slice(0, address.lastIndexOf('@')).replace(/(?!^)\+.*$/, '').split(/[._-]+/));

/**
 * Up to two initials: from the name ("Ada Lovelace" -> "AL", "ada" -> "A"), else from the address ("ada.lovelace@" ->
 * "AL", "ada@" -> "A"). An address given as the name, as a host writes a person it has no name of, is read as one. A
 * sender named for the service that sent on their behalf keeps their own: "Ada Lovelace via Partners" -> "AL". Empty
 * when neither has a letter or a digit: the host draws its plain person then.
 */
export function initialsOf(name: string, address: string | null = null): string {
    const given = name.trim();
    if (ADDRESS.test(given)) return ofAddress(given);
    // Only a lowercase "via", as relays write it: a name with "Via" in it ("Maria Via Rossi") keeps every part.
    const fromName = firstAndLast(given.replace(/\s+via\s+\S.*$/, '').split(/\s+/));
    const other = address?.trim() ?? '';
    return fromName !== '' || !ADDRESS.test(other) ? fromName : ofAddress(other);
}
