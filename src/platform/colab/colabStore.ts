import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import { z } from 'zod'

import { isCloud } from '@/platform/distribution/types'
import { api } from '@/scripts/api'

export const colabGpus = ['T4', 'L4', 'G4', 'A100', 'H100'] as const
const statusSchema = z.object({
  supported: z.boolean(),
  installed: z.boolean(),
  gpu: z.enum(colabGpus).nullable(),
  phase: z.enum([
    'idle',
    'installing',
    'connecting',
    'uploading',
    'preparing',
    'models',
    'starting',
    'running',
    'downloading',
    'stopping'
  ]),
  busy: z.boolean(),
  error: z.string().nullable(),
  authUrl: z.string().nullable(),
  hasResult: z.boolean()
})

const sourceFileSchema = z.object({ file: z.string() })
const modelSourceSchema = sourceFileSchema.extend({
  source: z.string(),
  name: z.string(),
  directory: z.string(),
  verified: z.boolean().optional()
})

export type ModelSource = z.infer<typeof modelSourceSchema>
export type ModelSourceTarget = Pick<ModelSource, 'directory' | 'name'> & {
  existing?: boolean
}

export const modelSourceKey = (directory: string, name: string) =>
  directory + '/' + name.replaceAll('\\', '/')

async function colabRequest<T>(
  action: string,
  schema: z.ZodType<T>,
  data?: object
): Promise<{ ok: true; data: T } | { ok: false; error?: string }> {
  try {
    const response = await api.fetchApi(
      '/colab/' + action,
      data
        ? {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Comfy-Colab': '1'
            },
            body: JSON.stringify(data),
            skipStatusRetry: true,
            timeoutMs: action === 'save-model' ? null : 30_000
          }
        : { skipStatusRetry: true }
    )
    const payload: unknown = await response.json()
    if (response.ok) return { ok: true, data: schema.parse(payload) }
    const error = z.object({ error: z.string() }).safeParse(payload)
    return { ok: false, error: error.success ? error.data.error : undefined }
  } catch {
    return { ok: false }
  }
}

export const useColabStore = defineStore('colab', () => {
  const status = shallowRef<z.infer<typeof statusSchema>>()
  const gpu = ref<(typeof colabGpus)[number]>('T4')
  const open = ref(false)
  const pending = ref(false)
  const error = ref<string>()
  const unreachable = ref(false)
  const sources = shallowRef<ModelSource[]>([])
  const directories = shallowRef<string[]>([])
  let refreshRequest: Promise<void> | undefined

  function refresh() {
    if (isCloud) return
    refreshRequest ??= colabRequest('status', statusSchema)
      .then((result) => {
        unreachable.value = !result.ok
        if (result.ok) status.value = result.data
      })
      .finally(() => {
        refreshRequest = undefined
      })
    return refreshRequest
  }

  async function operate(
    action: 'install' | 'connect' | 'stop' | 'run' | 'authorize',
    data?: object
  ) {
    if (pending.value) return
    pending.value = true
    error.value = undefined
    const result = await colabRequest(action, statusSchema, {
      gpu: gpu.value,
      ...data
    })
    if (result.ok) status.value = result.data
    else error.value = result.error
    unreachable.value = !result.ok && !result.error
    pending.value = false
  }

  async function refreshSources() {
    const result = await colabRequest(
      'models',
      z.object({
        sources: z.array(modelSourceSchema),
        directories: z.array(z.string())
      })
    )
    if (result.ok) {
      sources.value = result.data.sources
      directories.value = result.data.directories
    }
  }

  async function lookupSource(url: string) {
    return colabRequest(
      'lookup-model',
      z.object({
        source: z.string(),
        files: z.array(sourceFileSchema)
      }),
      { url }
    )
  }

  async function saveSource(
    data: ModelSourceTarget & { source: string; file: string }
  ) {
    const result = await colabRequest('save-model', modelSourceSchema, data)
    if (result.ok) await refreshSources()
    return result
  }

  return {
    status,
    gpu,
    open,
    pending,
    error,
    unreachable,
    sources,
    directories,
    refresh,
    operate,
    refreshSources,
    lookupSource,
    saveSource
  }
})
