export interface GreetingLines {
  line1: string;
  line2: string;
}

/**
 * Extracts and cleanly capitalizes the first word of a display name.
 * Returns null if no usable name is present.
 */
export function extractFirstName(displayName?: string | null): string | null {
  if (!displayName) return null;
  const trimmed = displayName.trim();
  if (!trimmed) return null;
  const firstToken = trimmed.split(/\s+/)[0];
  if (!firstToken) return null;

  const isAllLower = firstToken === firstToken.toLocaleLowerCase();
  const isAllUpper =
    firstToken.length > 1 && firstToken === firstToken.toLocaleUpperCase();

  if (isAllLower || isAllUpper) {
    return (
      firstToken.charAt(0).toLocaleUpperCase() +
      firstToken.slice(1).toLocaleLowerCase()
    );
  }
  return firstToken.charAt(0).toLocaleUpperCase() + firstToken.slice(1);
}

/**
 * Returns the two-line time-of-day greeting for the user's local browser time.
 * Ranges:
 * - 05:00 to 11:59 -> "Morning," / <FirstName>   | fallback: "Good" / "Morning"
 * - 12:00 to 16:59 -> "Afternoon," / <FirstName> | fallback: "Good" / "Afternoon"
 * - 17:00 to 22:59 -> "Evening," / <FirstName>   | fallback: "Good" / "Evening"
 * - 23:00 to 04:59 -> "Still up," / <FirstName>  | fallback: "Still" / "Up"
 */
export function getGreetingLines(
  date: Date,
  displayName?: string | null
): GreetingLines {
  const hour = date.getHours();
  const firstName = extractFirstName(displayName);

  if (hour >= 5 && hour < 12) {
    return firstName
      ? { line1: 'Morning,', line2: firstName }
      : { line1: 'Good', line2: 'Morning' };
  }
  if (hour >= 12 && hour < 17) {
    return firstName
      ? { line1: 'Afternoon,', line2: firstName }
      : { line1: 'Good', line2: 'Afternoon' };
  }
  if (hour >= 17 && hour < 23) {
    return firstName
      ? { line1: 'Evening,', line2: firstName }
      : { line1: 'Good', line2: 'Evening' };
  }
  return firstName
    ? { line1: 'Still up,', line2: firstName }
    : { line1: 'Still', line2: 'Up' };
}
