// A tiny stand-in for the Supabase client: reads return fixture rows; writes are recorded.
export const mock = {
  tables: {} as Record<string, unknown[]>,
  calls: [] as { op: string; table?: string; name?: string; args: unknown }[],
  reset() {
    this.tables = {}
    this.calls = []
  },
}

function reader(table: string) {
  const q: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'gte', 'lt', 'in', 'order', 'limit']) q[m] = () => q
  q.maybeSingle = () => Promise.resolve({ data: (mock.tables[table] ?? [])[0] ?? null, error: null })
  q.then = (resolve: (v: unknown) => void) => resolve({ data: mock.tables[table] ?? [], error: null })
  return q
}

export const mockModule = {
  supabaseConfigured: true,
  supabase: {
    from: (table: string) => ({
      ...reader(table),
      insert: (args: unknown) => {
        mock.calls.push({ op: 'insert', table, args })
        return Promise.resolve({ error: null })
      },
      update: (args: unknown) => ({
        eq: (col: string, val: unknown) => {
          mock.calls.push({ op: 'update', table, args: { ...(args as object), where: { [col]: val } } })
          return Promise.resolve({ error: null })
        },
      }),
      delete: () => ({
        eq: (col: string, val: unknown) => {
          mock.calls.push({ op: 'delete', table, args: { [col]: val } })
          return Promise.resolve({ error: null })
        },
      }),
    }),
    rpc: (name: string, args: unknown) => {
      mock.calls.push({ op: 'rpc', name, args })
      return Promise.resolve({ data: null, error: null })
    },
  },
}
