// shortcut: fixed list, update it when the app offers new models (see CONTRIBUTING.md).
export const MODELS = [
  { id: 'claude-fable-5-2', label: 'Fable 5.2' },
  { id: 'claude-opus-5-6', label: 'Opus 5.6' },
  { id: 'claude-sonnet-5-6', label: 'Sonnet 5.6' },
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5' },
]

export const EFFORTS = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'xhigh', label: 'Extra' },
  { id: 'max', label: 'Max' },
]

// An id the lists do not have is shown as it is.
export const labelOf = (list: { id: string; label: string }[], id: string) =>
  list.find(x => x.id === id)?.label ?? id
