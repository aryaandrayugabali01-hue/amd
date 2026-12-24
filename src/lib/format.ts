export function formatIDR(value: number | string | bigint): string {
  try {
    let amount: bigint;
    if (typeof value === "bigint") {
      amount = value;
    } else if (typeof value === "number") {
      if (!Number.isSafeInteger(value)) return "Belum tersedia";
      amount = BigInt(value);
    } else {
      const normalized = value.trim();
      if (!/^-?\\d+$/.test(normalized)) return "Belum tersedia";
      amount = BigInt(normalized);
    }

    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return "Belum tersedia";
  }
}

export function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Belum tersedia";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
