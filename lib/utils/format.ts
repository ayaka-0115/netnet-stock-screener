// 表示用フォーマットユーティリティ

// ネットネット指数（小数点4桁）
export function formatIndex(val: number): string {
  return val.toFixed(4)
}

// 金額を億円表示（千円単位の入力を前提）
export function formatBillion(val: number): string {
  const oku = val / 100_000 // 千円 → 億円
  if (Math.abs(oku) >= 100) return `${Math.round(oku).toLocaleString()}億`
  if (Math.abs(oku) >= 1) return `${oku.toFixed(1)}億`
  const man = val / 100 // 千円 → 万円
  return `${Math.round(man).toLocaleString()}万`
}

// 億円表示（負の値も対応）
export function formatAmount(val: number | null): string {
  if (val === null) return '—'
  return formatBillion(val)
}

// パーセント表示
export function formatPercent(val: number | null, digits = 1): string {
  if (val === null) return '—'
  return `${(val * 100).toFixed(digits)}%`
}

// 日付表示（YYYY-MM-DD → YYYY/MM/DD）
export function formatDate(date: string | null): string {
  if (!date) return '—'
  return date.replace(/-/g, '/')
}
