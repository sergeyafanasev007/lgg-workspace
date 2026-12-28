// Canonical, reserved marker colours. The legacy teal link colour deliberately has no priority.
export const priorityLevels = [
  { id: 'first', label: 'В первую очередь', color: '#238451' },
  { id: 'second', label: 'Во вторую очередь', color: '#d4a017' },
  { id: 'reserve', label: 'Резерв', color: '#d97706' },
] as const
export const unassignedColor = '#87909a'
export type Priority = typeof priorityLevels[number]['id'] | 'none'
export const levelForColor = (color?: string | null) => priorityLevels.find(v=>v.color===color?.toLowerCase())
export const colorForLevel = (id: Priority) => priorityLevels.find(v=>v.id===id)?.color || unassignedColor
