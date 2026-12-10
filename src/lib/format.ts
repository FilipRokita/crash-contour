export const format = new Intl.NumberFormat("en-GB");
export const decimal = new Intl.NumberFormat("en-GB", {
  maximumFractionDigits: 1,
});

export function coverageLabel(years: number[]) {
  if (years.length < 2) return years.join("");
  const minimum = years[0];
  const maximum = years.at(-1)!;
  return maximum - minimum + 1 === years.length
    ? [minimum, maximum].join("–")
    : years.join(", ");
}
