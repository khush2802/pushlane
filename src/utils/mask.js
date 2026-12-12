export function mask(value) {
  if (!value) return "(not set)";
  if (value.length <= 8) return "********";
  return value.slice(0, 4) + "********";
}
