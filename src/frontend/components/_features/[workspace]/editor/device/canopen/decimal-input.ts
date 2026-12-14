// SPDX-License-Identifier: GPL-3.0-only
export const decimalInput = (text: string) =>
  /^-?[0-9]+$/.test(text.trim()) && Number.isSafeInteger(Number(text)) ? Number(text) : null
