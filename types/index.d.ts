export type Choice = { model: string; effort: string }

declare module 'claude-code' {
  interface PluginState {
    'model-grid': { current: Shaped<Choice> }
  }
}
