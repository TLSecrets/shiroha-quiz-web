export function hashString(input: string): string {
  let h = 5381
  for (let i = 0; i < input.length; i++) h = ((h << 5) + h + input.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

export function uid(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8)
  return prefix + '_' + Date.now().toString(36) + rand
}

export function questionId(type: string, stem: string, options: string[]): string {
  return 'q' + hashString(type + '|' + stem + '|' + options.join('|'))
}
