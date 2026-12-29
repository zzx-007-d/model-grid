export type Model = { id: string; label: string }

// shortcut: fixed list, update it when the app offers new models (see CONTRIBUTING.md).
// Until then a newer model takes its family's row once it has been used: see withNewer.
export const MODELS: Model[] = [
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

// An id such as claude-opus-5-6, claude-opus-6 or either with a date at the end.
const ID = /^claude-([a-z]+)-(\d{1,2})(?:-(\d{1,2}))?(?:-\d{8})?$/

function parse(id: string) {
  const [, family = '', major = '', minor = ''] = ID.exec(id) ?? []

  return {
    family,
    version: Number(major) * 100 + Number(minor),
    label: `${family.charAt(0).toUpperCase()}${family.slice(1)} ${major}${minor && '.' + minor}`,
  }
}

// The rows with this model in its family's one, if it is newer than the model there.
export function withNewer(models: Model[], id: string): Model[] {
  const { family, version, label } = parse(id)
  const row = models.map(m => parse(m.id)).findIndex(m => family !== '' && m.family === family && m.version < version)

  return row < 0 ? models : models.map((m, i) => (i === row ? { id, label } : m))
}
