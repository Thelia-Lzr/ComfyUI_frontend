<template>
  <p v-if="phase !== 'idle'" class="text-sm" role="status">
    {{ t('colab.phase.' + phase) }}
  </p>
  <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
  <div
    v-if="progress"
    class="flex flex-col gap-2 rounded-md bg-secondary p-3"
    data-testid="colab-job-progress"
  >
    <span class="truncate text-sm font-medium" :title="progress.name">{{
      label
    }}</span>
    <progress
      :aria-label="label"
      :max="progress.total ?? 1"
      :value="determinateValue"
      class="h-2 w-full rounded-full accent-primary"
    />
    <span class="text-right text-xs text-muted-foreground">{{ detail }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatSize } from '@/utils/formatUtil'

import type { ColabProgress } from './colabStore'

const { progress, phase, error } = defineProps<{
  progress: ColabProgress | null
  phase: string
  error: string
}>()
const { t } = useI18n()
const label = computed(() => {
  if (!progress) return ''
  return t(
    progress.kind === 'node' ? 'colab.currentNode' : 'colab.currentModel',
    {
      name: progress.name
    }
  )
})
const determinateValue = computed(() =>
  progress?.total ? (progress.completed ?? undefined) : undefined
)
const detail = computed(() => {
  if (!progress) return ''
  const { completed, total, kind } = progress
  if (completed === null) return t('colab.progressPending')
  if (kind === 'node')
    return t('colab.nodeSteps', { completed, total: total ?? '—' })
  const size = formatSize(completed)
  if (total === null) return t('colab.bytesDownloaded', { size })
  return t('colab.modelBytes', { size, total: formatSize(total) })
})
</script>
