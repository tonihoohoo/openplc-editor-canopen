// SPDX-License-Identifier: Apache-2.0
export const decimalInput = (text: string) =>
  /^-?[0-9]+$/.test(text.trim()) && Number.isSafeInteger(Number(text)) ? Number(text) : null
