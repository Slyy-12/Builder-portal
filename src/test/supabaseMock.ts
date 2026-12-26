// A tiny stand-in for the Supabase client: reads return fixture rows; writes are recorded.
export const mock = {
  tables: {} as Record<string, unknown[]>,
  calls: [] as { op: string; table?: string; name?: string; args: unknown }[],
  uploadError: null as unknown,
  insertErrors: {} as Record<string, unknown>,
  reset() {
    this.tables = {}
    this.calls = []
    this.uploadError = null
    this.insertErrors = {}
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
        const result = { error: (mock.insertErrors[table] ?? null) as unknown, data: null as unknown }
        const done = Promise.resolve(result)
        return Object.assign(done, {
          select: () => ({ single: () => Promise.resolve({ data: { id: `new-${table}` }, error: null }) }),
        })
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
    storage: {
      from: (bucket: string) => ({
        upload: (path: string, _blob: unknown, opts: unknown) => {
          mock.calls.push({ op: 'upload', name: bucket, args: { path, opts } })
          return Promise.resolve({ error: mock.uploadError })
        },
        remove: (paths: string[]) => {
          mock.calls.push({ op: 'remove', name: bucket, args: paths })
          return Promise.resolve({ error: null })
        },
        createSignedUrls: (paths: string[]) => Promise.resolve({ data: paths.map((path) => ({ path, signedUrl: `https://signed.example/${path}` })), error: null }),
      }),
    },
    rpc: (name: string, args: unknown) => {
      mock.calls.push({ op: 'rpc', name, args })
      return Promise.resolve({ data: null, error: null })
    },
  },
}
