/** Next hands back a string or a repeated-value array for any search param. */
export function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
