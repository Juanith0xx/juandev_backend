// Integer pesos or hundredths of a UF. Allocate rounding to the final payment.
export const labels = ["Complejidad", "Contingencia", "Urgencia", "Descuento"];
export function calculate(base, percentages = [0,0,0,0], payments = []) {
  const portion = (amount, percent) => Math.round(amount * Math.round(percent * 100) / 10000);
  let total = base;
  const adjustments = percentages.map((percent, i) => {
    const amount = i === 3 ? -portion(total, percent) : portion(base, percent);
    total += amount;
    return {label:labels[i], percent, amount};
  });
  let allocated = 0;
  const milestones = payments.map(({name, percent}, i) => {
    const next = i === payments.length - 1 ? total : Math.min(total, allocated + portion(total, percent));
    const amount = next - allocated;
    allocated = next;
    return {name, percent, amount};
  });
  return {total, adjustments, milestones};
}
